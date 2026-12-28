"""Sign-in endpoints."""

from __future__ import annotations


from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from backend.app.core.security import (
    User,
    UserError,
    authenticate,
    create_token,
    current_user,
    get_current_user,
    user_store,
)
from backend.app.core.limits import (
    failed_sign_ins_per_account,
    failed_sign_ins_per_address,
    sign_up_allowed,
    sign_ups_per_address,
    wait_message,
)
from backend.app.services.data_service import audit_logger

router = APIRouter()


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=200)


class UserResponse(BaseModel):
    username: str
    name: str


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    name: str = Field(default="", max_length=80)
    password: str = Field(min_length=8, max_length=200)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: int
    user: UserResponse


def _address(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _too_many(seconds: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail=wait_message(seconds),
        headers={"Retry-After": str(seconds)},
    )


class SignInOptions(BaseModel):
    sign_up: bool


@router.get("/options", response_model=SignInOptions)
def sign_in_options():
    """What the sign-in page should offer (public)."""
    return SignInOptions(sign_up=sign_up_allowed())


@router.post("/login", response_model=LoginResponse)
def login(req: LoginRequest, request: Request):
    """Exchange a username and password for a bearer token.

    Repeated wrong passwords for one account, or from one address, are paused
    for a while so passwords cannot be guessed by trying many of them.
    """
    account_key = req.username.strip().lower()[:100]
    address_key = _address(request)
    wait = max(failed_sign_ins_per_account.retry_after(account_key), failed_sign_ins_per_address.retry_after(address_key))
    if wait:
        raise _too_many(wait)

    user = authenticate(req.username, req.password)
    if user is None:
        failed_sign_ins_per_account.hit(account_key)
        failed_sign_ins_per_address.hit(address_key)
        audit_logger.log_event(
            event_type="AUTH",
            action=f"Failed sign-in for '{req.username[:40]}'",
            details={"username": req.username[:100]},
            status="WARNING",
            actor="anonymous",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong username or password.")

    failed_sign_ins_per_account.reset(account_key)
    token, expires_at = create_token(user)
    current_user.set(user)
    audit_logger.log_event(
        event_type="AUTH",
        action=f"{user.name} signed in",
        details={"username": user.username},
    )
    return LoginResponse(access_token=token, expires_at=expires_at, user=UserResponse(**user.to_dict()))


@router.post("/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def register(req: RegisterRequest, request: Request):
    """Create your own account and sign in. Every account is the same.

    Turned off when ``DEMANDWISE_ALLOW_SIGNUP=false``; limited per address.
    """
    if not sign_up_allowed():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Creating new accounts is turned off. Ask the site owner for an account.",
        )
    address_key = _address(request)
    wait = sign_ups_per_address.retry_after(address_key)
    if wait:
        raise _too_many(wait)
    try:
        user = user_store().create(username=req.username, name=req.name, password=req.password)
    except UserError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))
    sign_ups_per_address.hit(address_key)

    token, expires_at = create_token(user)
    current_user.set(user)
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action=f"New account '{user.username}' created by sign-up",
        details={"username": user.username},
    )
    return LoginResponse(access_token=token, expires_at=expires_at, user=UserResponse(**user.to_dict()))


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    """The signed-in user."""
    return UserResponse(**user.to_dict())
