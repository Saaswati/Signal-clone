"""Mocked phone-number registration / login.

Flow (mirrors Signal's onboarding):
  1. POST /request-otp  {phone}        -> pretend an SMS was sent
  2. POST /verify-otp   {phone, code}  -> creates the account on first use,
                                          returns a bearer token
  3. New users then set a profile name via PATCH /api/users/me
"""
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..config import FIXED_OTP
from ..database import get_db
from ..models import AuthSession, User
from ..schemas import AuthResult, OtpRequest, OtpSent, OtpVerify
from ..services.security import create_session, hash_token, normalize_phone
from ..services.serializers import user_me

router = APIRouter(prefix="/api/auth", tags=["auth"])

AVATAR_COLORS = [f"A{n}" for n in range(100, 200, 10)]


@router.post("/request-otp", response_model=OtpSent)
def request_otp(body: OtpRequest, db: Session = Depends(get_db)):
    phone = normalize_phone(body.phone)
    user = db.scalar(select(User).where(User.phone == phone))
    return OtpSent(phone=phone, is_registered=bool(user and user.display_name), dev_code=FIXED_OTP)


@router.post("/verify-otp", response_model=AuthResult)
def verify_otp(body: OtpVerify, db: Session = Depends(get_db)):
    phone = normalize_phone(body.phone)
    if body.code != FIXED_OTP:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Incorrect code. Try again.")

    user = db.scalar(select(User).where(User.phone == phone))
    if user is None:
        digits = int(phone[1:])
        user = User(phone=phone, avatar_color=AVATAR_COLORS[digits % len(AVATAR_COLORS)])
        db.add(user)
        db.flush()

    token = create_session(db, user)
    db.commit()
    # "New" means the profile step hasn't been completed yet.
    return AuthResult(token=token, user=user_me(user), is_new_user=not user.display_name)


_bearer = HTTPBearer(auto_error=False)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(creds: HTTPAuthorizationCredentials | None = Depends(_bearer), db: Session = Depends(get_db)):
    if creds:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == hash_token(creds.credentials)))
        db.commit()
