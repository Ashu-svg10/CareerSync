from dataclasses import dataclass
from typing import Literal

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.billing import BillingAccount
from app.models.user import User

FREE_USES = 2
INTERVIEW_CREDITS_PER_PURCHASE = 10
RESUME_CREDITS_PER_PURCHASE = 5
PRICE_INR = 40
PRICE_PAISE = PRICE_INR * 100

Feature = Literal["interview", "resume"]


@dataclass(frozen=True)
class UsageReservation:
    feature: Feature
    source: Literal["free", "paid"]


def get_or_create_billing_account(db: Session, user_id: int) -> BillingAccount:
    db.query(User).filter(User.id == user_id).with_for_update().one()
    account = (
        db.query(BillingAccount)
        .filter(BillingAccount.user_id == user_id)
        .with_for_update()
        .first()
    )
    if account is None:
        account = BillingAccount(user_id=user_id)
        db.add(account)
        db.flush()
    return account


def serialize_usage(account: BillingAccount, checkout_enabled: bool) -> dict:
    return {
        "free_uses_remaining": max(0, FREE_USES - account.free_uses_used),
        "interview_credits": account.interview_credits,
        "resume_credits": account.resume_credits,
        "checkout_enabled": checkout_enabled,
        "price_inr": PRICE_INR,
        "bundle": {
            "interviews": INTERVIEW_CREDITS_PER_PURCHASE,
            "resume_analyses": RESUME_CREDITS_PER_PURCHASE,
        },
    }


def reserve_usage(db: Session, user_id: int, feature: Feature) -> UsageReservation:
    account = get_or_create_billing_account(db, user_id)
    if account.free_uses_used < FREE_USES:
        account.free_uses_used += 1
        reservation = UsageReservation(feature=feature, source="free")
    elif feature == "interview" and account.interview_credits > 0:
        account.interview_credits -= 1
        reservation = UsageReservation(feature=feature, source="paid")
    elif feature == "resume" and account.resume_credits > 0:
        account.resume_credits -= 1
        reservation = UsageReservation(feature=feature, source="paid")
    else:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                "Your 2 free uses are exhausted. Purchase the ₹40 package "
                "for 10 interviews and 5 resume analyses to continue."
            ),
        )
    db.commit()
    return reservation


def refund_usage(db: Session, user_id: int, reservation: UsageReservation) -> None:
    db.rollback()
    account = get_or_create_billing_account(db, user_id)
    if reservation.source == "free":
        account.free_uses_used = max(0, account.free_uses_used - 1)
    elif reservation.feature == "interview":
        account.interview_credits += 1
    else:
        account.resume_credits += 1
    db.commit()
