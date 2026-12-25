import hashlib
import hmac
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

import requests
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models.billing import PaymentOrder
from app.models.user import User
from app.services.billing_service import (
    INTERVIEW_CREDITS_PER_PURCHASE,
    PRICE_INR,
    PRICE_PAISE,
    RESUME_CREDITS_PER_PURCHASE,
    get_or_create_billing_account,
    serialize_usage,
)

router = APIRouter()
logger = logging.getLogger(__name__)
RAZORPAY_API_URL = "https://api.razorpay.com/v1"


class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


def _require_razorpay_config() -> tuple[str, str]:
    if settings.RAZORPAY_MOCK_MODE:
        return "mock_key_id", "mock_key_secret"
    key_id = settings.RAZORPAY_KEY_ID.strip()
    key_secret = settings.RAZORPAY_KEY_SECRET.strip()
    if not key_id or not key_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Razorpay checkout is not configured on the server.",
        )
    return key_id, key_secret


def _provider_request(method: str, url: str, key_id: str, key_secret: str, **kwargs):
    if settings.RAZORPAY_MOCK_MODE:
        if method == "POST" and url.endswith("/orders"):
            return {
                "id": f"order_mock_{uuid.uuid4().hex[:12]}",
                "amount": kwargs.get("json", {}).get("amount", PRICE_PAISE),
                "currency": kwargs.get("json", {}).get("currency", "INR"),
                "status": "created",
            }
        if method == "GET" and "/payments/" in url:
            payment_id = url.rsplit("/", 1)[-1]
            return {
                "id": payment_id,
                "order_id": kwargs.get("order_id", ""),
                "amount": kwargs.get("amount", PRICE_PAISE),
                "currency": kwargs.get("currency", "INR"),
                "status": "captured",
            }
        if method == "POST" and "/capture" in url:
            payment_id = url.rsplit("/", 2)[-2]
            return {
                "id": payment_id,
                "status": "captured",
                "amount": kwargs.get("json", {}).get("amount", PRICE_PAISE),
                "currency": kwargs.get("json", {}).get("currency", "INR"),
            }
        return {}

    try:
        response = requests.request(
            method,
            url,
            auth=(key_id, key_secret),
            timeout=(5, 20),
            **kwargs,
        )
        response.raise_for_status()
        data = response.json()
        if not isinstance(data, dict):
            raise ValueError("Razorpay returned a non-object response.")
        return data
    except (requests.RequestException, ValueError) as exc:
        logger.exception("Razorpay API request failed.")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not confirm the payment with Razorpay. Please try again.",
        ) from exc


def _grant_order_credits(
    db: Session,
    order: PaymentOrder,
    payment_id: str,
) -> None:
    if order.status == "paid":
        if order.razorpay_payment_id != payment_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This order was already completed with a different payment.",
            )
        return

    account = get_or_create_billing_account(db, order.user_id)
    account.interview_credits += INTERVIEW_CREDITS_PER_PURCHASE
    account.resume_credits += RESUME_CREDITS_PER_PURCHASE
    order.razorpay_payment_id = payment_id
    order.status = "paid"
    order.paid_at = datetime.now(timezone.utc)


@router.get("/usage")
def get_usage(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    account = get_or_create_billing_account(db, current_user.id)
    db.commit()
    return serialize_usage(
        account,
        checkout_enabled=bool(
            settings.RAZORPAY_KEY_ID.strip()
            and settings.RAZORPAY_KEY_SECRET.strip()
        ),
    )


@router.post("/webhook")
async def handle_razorpay_webhook(
    request: Request,
    signature: Optional[str] = Header(default=None, alias="X-Razorpay-Signature"),
    db: Session = Depends(get_db),
):
    webhook_secret = settings.RAZORPAY_WEBHOOK_SECRET.strip()
    if not webhook_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Razorpay webhooks are not configured on the server.",
        )

    raw_body = await request.body()
    expected_signature = hmac.new(
        webhook_secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()
    if not signature or not hmac.compare_digest(expected_signature, signature):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Razorpay webhook signature.",
        )

    try:
        event = json.loads(raw_body)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Razorpay webhook payload.",
        ) from exc
    if not isinstance(event, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Razorpay webhook payload.",
        )

    if event.get("event") != "payment.captured":
        return {"status": "ignored"}

    payload_data = event.get("payload")
    payment_data = payload_data.get("payment") if isinstance(payload_data, dict) else None
    payment = payment_data.get("entity") if isinstance(payment_data, dict) else None
    if not isinstance(payment, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Razorpay payment event.",
        )
    order_id = payment.get("order_id")
    payment_id = payment.get("id")
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.razorpay_order_id == order_id)
        .with_for_update()
        .first()
    )
    if not order or not payment_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Payment order not found.",
        )
    if (
        payment.get("amount") != order.amount
        or payment.get("currency") != order.currency
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Webhook payment details do not match this order.",
        )

    _grant_order_credits(db, order, payment_id)
    db.commit()
    return {"status": "processed"}


@router.post("/orders")
def create_order(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    key_id, key_secret = _require_razorpay_config()
    order_data = _provider_request(
        "POST",
        f"{RAZORPAY_API_URL}/orders",
        key_id,
        key_secret,
        json={
            "amount": PRICE_PAISE,
            "currency": "INR",
            "receipt": f"cv-{uuid.uuid4().hex}",
            "notes": {"user_id": str(current_user.id)},
        },
    )
    if (
        not order_data.get("id")
        or order_data.get("amount") != PRICE_PAISE
        or order_data.get("currency") != "INR"
    ):
        logger.error("Razorpay returned an invalid order response.")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Razorpay returned an invalid checkout order.",
        )

    order = PaymentOrder(
        user_id=current_user.id,
        razorpay_order_id=order_data["id"],
        amount=PRICE_PAISE,
        currency="INR",
        status="created",
    )
    db.add(order)
    db.commit()
    return {
        "key_id": key_id,
        "order_id": order.razorpay_order_id,
        "amount": order.amount,
        "currency": order.currency,
        "price_inr": PRICE_INR,
        "bundle": {
            "interviews": INTERVIEW_CREDITS_PER_PURCHASE,
            "resume_analyses": RESUME_CREDITS_PER_PURCHASE,
        },
    }


@router.post("/verify")
def verify_payment(
    payload: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    key_id, key_secret = _require_razorpay_config()
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.razorpay_order_id == payload.razorpay_order_id)
        .with_for_update()
        .first()
    )
    if order is None or order.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Payment order not found.",
        )

    if not settings.RAZORPAY_MOCK_MODE:
        expected_signature = hmac.new(
            key_secret.encode("utf-8"),
            f"{payload.razorpay_order_id}|{payload.razorpay_payment_id}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(expected_signature, payload.razorpay_signature):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment signature verification failed.",
            )

    if order.status == "paid":
        _grant_order_credits(db, order, payload.razorpay_payment_id)
        account = get_or_create_billing_account(db, current_user.id)
        db.commit()
        return {"status": "paid", "usage": serialize_usage(account, True)}

    if settings.RAZORPAY_MOCK_MODE:
        _grant_order_credits(db, order, payload.razorpay_payment_id)
        account = get_or_create_billing_account(db, current_user.id)
        db.commit()
        return {"status": "paid", "usage": serialize_usage(account, True)}

    payment = _provider_request(
        "GET",
        f"{RAZORPAY_API_URL}/payments/{payload.razorpay_payment_id}",
        key_id,
        key_secret,
    )
    if (
        payment.get("order_id") != order.razorpay_order_id
        or payment.get("amount") != order.amount
        or payment.get("currency") != order.currency
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment details do not match this order.",
        )

    if payment.get("status") == "authorized":
        payment = _provider_request(
            "POST",
            f"{RAZORPAY_API_URL}/payments/{payload.razorpay_payment_id}/capture",
            key_id,
            key_secret,
            json={"amount": order.amount, "currency": order.currency},
        )
    if payment.get("status") != "captured":
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Razorpay has not captured this payment.",
        )

    _grant_order_credits(db, order, payload.razorpay_payment_id)
    account = get_or_create_billing_account(db, current_user.id)
    db.commit()
    return {"status": "paid", "usage": serialize_usage(account, True)}
