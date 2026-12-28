from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import AccountType, User, UserRole
from app.models.company import Company
from app.schemas.user import (
    UserCreate,
    UserRead,
    Token,
    LoginRequest,
    GoogleLoginRequest,
    VerifyLoginCodeRequest,
    VerifyRegistrationCodeRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
)
from app.core.security import hash_password, verify_password, create_access_token
from app.core.config import settings
from app.dependencies import get_current_user, is_user_account_available
from app.notifications import notify_webhook
from app.notifications import send_login_code_email
from app.notifications import send_registration_code_email
from app.notifications import send_password_reset_code_email
from secrets import token_urlsafe
import secrets
import httpx
import re
import time
from typing import Optional
from pydantic import BaseModel

# simple in-memory rate limiter for resend endpoint: email -> last_sent_timestamp
_resend_last_sent: dict[str, float] = {}
_RESEND_WINDOW_SECONDS = 60
_login_windows: dict[str, list[float]] = {}
_registration_windows: dict[str, list[float]] = {}
_reset_windows: dict[str, list[float]] = {}

TEMP_EMAIL_DOMAINS = {
    "10minutemail.com", "guerrillamail.com", "mailinator.com", "temp-mail.org",
    "tempmail.com", "throwaway.email", "yopmail.com", "getnada.com",
}


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",", 1)[0].strip()
    return request.client.host if request.client else "unknown"


def is_rate_limited(bucket: dict[str, list[float]], key: str, limit: int, window_seconds: int) -> bool:
    now = time.time()
    recent = [timestamp for timestamp in bucket.get(key, []) if now - timestamp < window_seconds]
    if len(recent) >= limit:
        bucket[key] = recent
        return True
    recent.append(now)
    bucket[key] = recent
    return False


def validate_password(password: str) -> None:
    if (
        len(password) < 12
        or not re.search(r"[a-z]", password)
        or not re.search(r"[A-Z]", password)
        or not re.search(r"[0-9]", password)
        or not re.search(r"[^A-Za-z0-9]", password)
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 12 characters and include uppercase, lowercase, number, and symbol",
        )


def validate_text(value: str, field_name: str, max_length: int) -> str:
    cleaned = " ".join(value.strip().split())
    if len(cleaned) < 2:
        raise HTTPException(status_code=400, detail=f"{field_name} is required")
    if len(cleaned) > max_length:
        raise HTTPException(status_code=400, detail=f"{field_name} is too long")
    if re.search(r"[<>`{}]|(?:--|/\\*|\\*/)", cleaned):
        raise HTTPException(status_code=400, detail=f"{field_name} contains invalid characters")
    return cleaned

router = APIRouter(prefix="/auth", tags=["auth"])


class VerifyEmailRequest(BaseModel):
    token: str


class ResendVerificationRequest(BaseModel):
    email: str


def normalize_email(email: str) -> str:
    return email.strip().lower()


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, request: Request, db: Session = Depends(get_db)):
    payload.email = normalize_email(str(payload.email))
    ip = client_ip(request)
    if is_rate_limited(_registration_windows, ip, 5, 3600):
        raise HTTPException(status_code=429, detail="Too many registration attempts. Try again later.")
    domain = payload.email.rsplit("@", 1)[-1] if "@" in payload.email else ""
    if domain in TEMP_EMAIL_DOMAINS:
        raise HTTPException(status_code=400, detail="Temporary or disposable email addresses are not allowed")
    payload.full_name = validate_text(payload.full_name, "Full name", 100)
    if payload.company_name:
        payload.company_name = validate_text(payload.company_name, "Company name", 150)
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )
    if payload.account_type == AccountType.company and not payload.company_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="company_name is required for company accounts",
        )
    company_name = payload.company_name.strip() if payload.company_name else None
    if payload.account_type == AccountType.company and not company_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="company_name is required for company accounts",
        )

    validate_password(payload.password)

    verification_code = f"{secrets.randbelow(900000) + 100000}"
    user = User(
        email=payload.email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        account_type=payload.account_type,
        company_name=company_name,
        is_active=False,
        email_verification_token=verification_code,
    )
    db.add(user)

    if payload.account_type == AccountType.company:
        try:
            db.flush()
            company = Company(name=company_name, owner_user_id=user.id)
            db.add(company)
            db.flush()
            user.company_id = company.id
            user.role = UserRole.owner
        except IntegrityError:
            db.rollback()
            existing = db.query(User).filter(User.email == payload.email).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Email already registered",
                )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Company name is already registered",
            )

    notification = {
        "type": "registration_code",
        "email": user.email,
        "full_name": user.full_name,
        "code": verification_code,
    }
    delivered = send_registration_code_email(user.email, user.full_name, verification_code)
    if not delivered:
        delivered = notify_webhook(notification)
    if not delivered:
        user.is_active = True
        user.email_verified = False
        user.email_verification_token = None

    try:
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        existing = db.query(User).filter(User.email == payload.email).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Email already registered",
            )
        raise

    return user


@router.post("/login", response_model=Token)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    email = normalize_email(str(payload.email))
    ip = client_ip(request)
    if is_rate_limited(_login_windows, f"ip:{ip}", 20, 900):
        raise HTTPException(status_code=429, detail="Too many login attempts. Try again later.")
    user = db.query(User).filter(User.email == email).first()
    if user and user.login_locked_until and int(time.time()) < int(user.login_locked_until):
        raise HTTPException(status_code=429, detail="Account temporarily locked. Try again later.")
    if not user or not verify_password(payload.password, user.hashed_password):
        if user:
            user.login_failed_attempts = int(user.login_failed_attempts or 0) + 1
            if user.login_failed_attempts >= 5:
                user.login_locked_until = int(time.time()) + 900
                user.login_failed_attempts = 0
            db.add(user)
            db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    if not is_user_account_available(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive, suspended, or expired.",
        )
    session_version = user.session_version
    user.login_failed_attempts = 0
    user.login_locked_until = None
    db.add(user)
    db.commit()
    token = create_access_token(subject=user.id, session_version=session_version)
    return {"access_token": token, "token_type": "bearer"}


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user



@router.api_route("/verify-email", methods=["GET", "POST"])
def verify_email(
    token: Optional[str] = None,
    payload: Optional[VerifyEmailRequest] = None,
    db: Session = Depends(get_db),
):
    verification_token = token or (payload.token if payload else None)
    if not verification_token:
        raise HTTPException(status_code=400, detail="token is required")

    user = db.query(User).filter(User.email_verification_token == verification_token).first()
    if not user:
        raise HTTPException(status_code=404, detail="Invalid verification token")
    if user.is_suspended:
        raise HTTPException(status_code=403, detail="Account is inactive")
    user.email_verified = True
    user.is_active = True
    user.email_verification_token = None
    db.add(user)
    db.commit()
    return {"status": "verified"}


@router.api_route("/resend-verification", methods=["POST", "GET"])
def resend_verification(
    email: Optional[str] = None,
    payload: Optional[ResendVerificationRequest] = None,
    request: Request = None,
    db: Session = Depends(get_db),
):
    target_email = email or (payload.email if payload else None)
    if not target_email:
        raise HTTPException(status_code=400, detail="email is required")
    target_email = normalize_email(target_email)
    if request and is_rate_limited(_reset_windows, f"verify:{client_ip(request)}", 10, 3600):
        raise HTTPException(status_code=429, detail="Too many verification requests. Try again later.")

    now = time.time()
    last = _resend_last_sent.get(target_email)
    if last and now - last < _RESEND_WINDOW_SECONDS:
        raise HTTPException(status_code=429, detail="Please wait before requesting another verification email")

    user = db.query(User).filter(User.email == target_email).first()
    if not user:
        # do not reveal if email exists
        return {"status": "ok"}

    if user.is_suspended or user.email_verified:
        return {"status": "already_verified"}

    # ensure verification code exists
    if not user.email_verification_token:
        user.email_verification_token = f"{secrets.randbelow(900000) + 100000}"
        db.add(user)
        db.commit()
        db.refresh(user)

    delivered = send_registration_code_email(user.email, user.full_name, user.email_verification_token)
    if not delivered:
        delivered = notify_webhook({
            "type": "registration_code",
            "email": user.email,
            "full_name": user.full_name,
            "code": user.email_verification_token,
        })
    if not delivered:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Verification code could not be sent. Contact the administrator to configure email delivery.",
        )

    _resend_last_sent[target_email] = now
    return {"status": "sent"}


@router.post("/verify-registration-code")
def verify_registration_code(payload: VerifyRegistrationCodeRequest, db: Session = Depends(get_db)):
    email = normalize_email(str(payload.email))
    user = db.query(User).filter(User.email == email).first()
    if not user or not user.email_verification_token:
        raise HTTPException(status_code=400, detail="Invalid verification code")
    code = payload.code.strip()
    if len(code) != 6 or not code.isdigit():
        raise HTTPException(status_code=400, detail="Invalid verification code")
    if not secrets.compare_digest(user.email_verification_token, code):
        raise HTTPException(status_code=400, detail="Invalid verification code")
    if user.is_suspended:
        raise HTTPException(status_code=403, detail="Account is inactive")

    user.email_verified = True
    user.is_active = True
    user.email_verification_token = None
    db.add(user)
    db.commit()
    return {"status": "verified"}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    email = normalize_email(str(payload.email))
    ip = client_ip(request)
    if is_rate_limited(_reset_windows, f"forgot:{ip}", 5, 3600):
        raise HTTPException(status_code=429, detail="Too many password reset requests. Try again later.")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        return {"status": "ok"}

    code = f"{secrets.randbelow(900000) + 100000}"
    user.password_reset_code = code
    user.password_reset_expires = int(time.time()) + 900
    db.add(user)
    db.commit()

    sent = send_password_reset_code_email(user.email, user.full_name, code)
    if not sent:
        sent = notify_webhook({"type": "password_reset_code", "email": user.email, "code": code})
    if not sent:
        user.password_reset_code = None
        user.password_reset_expires = None
        db.add(user)
        db.commit()
        raise HTTPException(status_code=503, detail="Password reset email could not be delivered")
    return {"status": "ok"}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    email = normalize_email(str(payload.email))
    code = payload.code.strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not user.password_reset_code:
        raise HTTPException(status_code=400, detail="Invalid or expired reset code")
    if len(code) != 6 or not code.isdigit():
        raise HTTPException(status_code=400, detail="Invalid or expired reset code")
    if not secrets.compare_digest(user.password_reset_code, code):
        raise HTTPException(status_code=400, detail="Invalid or expired reset code")
    if not user.password_reset_expires or int(time.time()) > int(user.password_reset_expires):
        raise HTTPException(status_code=400, detail="Invalid or expired reset code")

    validate_password(payload.password)
    user.hashed_password = hash_password(payload.password)
    user.password_reset_code = None
    user.password_reset_expires = None
    user.login_failed_attempts = 0
    user.login_locked_until = None
    user.login_code = None
    user.login_code_expires = None
    db.add(user)
    db.commit()
    return {"status": "password_reset"}


@router.post("/google-login")
def google_login(payload: GoogleLoginRequest, request: Request, db: Session = Depends(get_db)):
    if is_rate_limited(_login_windows, f"google:{client_ip(request)}", 20, 900):
        raise HTTPException(status_code=429, detail="Too many sign-in attempts. Try again later.")
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google sign-in is not configured",
        )

    # Verify Google ID token via Google's tokeninfo endpoint
    token = payload.id_token
    try:
        resp = httpx.get(f"https://oauth2.googleapis.com/tokeninfo?id_token={token}", timeout=5.0)
        resp.raise_for_status()
        info = resp.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid Google ID token")

    email = normalize_email(info.get("email", ""))
    email_verified = info.get("email_verified") in ("true", True)
    sub = info.get("sub")

    if info.get("aud") != settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=400, detail="Google ID token audience mismatch")
    if not email or not sub or not email_verified:
        raise HTTPException(status_code=400, detail="Google account email is not verified")
    name = info.get("name") or email.split("@")[0]

    user = db.query(User).filter(User.email == email).first()
    created = False
    if not user:
        # create a local user placeholder for Google account
        user = User(
            email=email,
            full_name=name,
            hashed_password=hash_password(token_urlsafe(16)),
            account_type=AccountType.individual,
            is_active=True,
            email_verified=True,
            google_id=sub,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        created = True
    else:
        if not is_user_account_available(user):
            raise HTTPException(status_code=403, detail="Account is inactive, suspended, or expired")
        user.google_id = sub
        user.email_verified = True
        db.add(user)
        db.commit()

    # generate one-time code and send via email for stronger verification
    code = f"{secrets.randbelow(900000) + 100000}"
    user.login_code = code
    user.login_code_expires = int(time.time()) + 600
    db.add(user)
    db.commit()

    try:
        sent = send_login_code_email(user.email, user.full_name, code)
    except Exception:
        sent = False
    if not sent:
        sent = notify_webhook({"type": "login_code", "email": user.email, "code": code})
    if not sent:
        user.login_code = None
        user.login_code_expires = None
        db.add(user)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Sign-in code could not be delivered. Contact the administrator.",
        )

    return {"status": "code_sent", "created": created, "email": user.email}



@router.post("/verify-login-code", response_model=Token)
def verify_login_code(payload: VerifyLoginCodeRequest, db: Session = Depends(get_db)):
    email = normalize_email(str(payload.email))
    user = db.query(User).filter(User.email == email).first()
    if not user or not user.login_code:
        raise HTTPException(status_code=400, detail="Invalid code")
    code = payload.code.strip()
    if len(code) != 6 or not code.isdigit():
        raise HTTPException(status_code=400, detail="Invalid code")
    if not secrets.compare_digest(user.login_code, code):
        raise HTTPException(status_code=400, detail="Invalid code")
    if not user.login_code_expires or int(time.time()) > int(user.login_code_expires):
        raise HTTPException(status_code=400, detail="Code expired")
    if not is_user_account_available(user):
        raise HTTPException(status_code=403, detail="Account is inactive, suspended, or expired")

    token = create_access_token(subject=user.id, session_version=user.session_version)
    # clear code
    user.login_code = None
    user.login_code_expires = None
    db.add(user)
    db.commit()
    return {"access_token": token, "token_type": "bearer"}
