import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    hash_password,
    verify_google_id_token,
    verify_password,
)
from app.models.user import User

router = APIRouter()

_EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    full_name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class GoogleAuthRequest(BaseModel):
    credential: str


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name or user.email.split("@")[0],
        "avatar_url": user.avatar_url,
        "auth_provider": user.auth_provider,
    }


def _auth_response(user: User) -> dict:
    token = create_access_token(user_id=user.id, email=user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


def _normalize_email(raw_email: str) -> str:
    email = (raw_email or "").strip().lower()
    if not _EMAIL_REGEX.match(email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid email address.",
        )
    return email


@router.get("/config")
def get_auth_config():
    google_client_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    return {
        "google_enabled": bool(google_client_id),
        "google_client_id": google_client_id,
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = _normalize_email(payload.email)
    full_name = (payload.full_name or "").strip()
    if not full_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter your full name.",
        )
    if len(payload.password or "") < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 8 characters long.",
        )

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in.",
        )

    user = User(
        email=email,
        full_name=full_name,
        hashed_password=hash_password(payload.password),
        auth_provider="local",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _auth_response(user)


@router.post("/login")
def login_user(payload: LoginRequest, db: Session = Depends(get_db)):
    email = _normalize_email(payload.email)
    password = payload.password or ""

    user: Optional[User] = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.hashed_password:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This account uses Google Sign-In. Please continue with Google.",
        )

    if not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    return _auth_response(user)


@router.post("/google")
def google_login(payload: GoogleAuthRequest, db: Session = Depends(get_db)):
    credential = (payload.credential or "").strip()
    if not credential:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing Google authentication credential.",
        )

    if not (settings.GOOGLE_CLIENT_ID or "").strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Sign-In is not configured on the server. Set GOOGLE_CLIENT_ID in backend/.env.",
        )

    try:
        google_info = verify_google_id_token(credential)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google authentication token: {exc}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not verify Google authentication token. Please try again.",
        ) from exc

    user = db.query(User).filter(User.google_sub == google_info["sub"]).first()
    if not user:
        user = db.query(User).filter(User.email == google_info["email"]).first()

    if user:
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has been deactivated.",
            )
        updated = False
        if not user.google_sub:
            user.google_sub = google_info["sub"]
            updated = True
        if user.auth_provider == "local":
            user.auth_provider = "both"
            updated = True
        if not user.avatar_url and google_info["picture"]:
            user.avatar_url = google_info["picture"]
            updated = True
        if not user.full_name and google_info["name"]:
            user.full_name = google_info["name"]
            updated = True
        if updated:
            db.commit()
            db.refresh(user)
    else:
        user = User(
            email=google_info["email"],
            full_name=google_info["name"],
            google_sub=google_info["sub"],
            avatar_url=google_info["picture"],
            hashed_password=None,
            auth_provider="google",
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    return _auth_response(user)


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)

