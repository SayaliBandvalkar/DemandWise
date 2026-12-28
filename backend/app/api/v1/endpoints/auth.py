"""Sign-in endpoints."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from backend.app.core.security import (
    MAINTENANCE_MESSAGE,
    User,
    UserError,
    authenticate,
    create_token,
    current_user,
    get_current_user,
    user_store,
)
from backend.app.services.data_service import audit_logger

router = APIRouter()


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=200)


class UserResponse(BaseModel):
    username: str
    name: str
    role: str
    role_label: str
    permissions: List[str]


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    name: str = Field(default="", max_length=80)
    password: str = Field(min_length=8, max_length=200)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: int
    user: UserResponse


class SiteInfo(BaseModel):
    allow_signup: bool
    maintenance: bool
    announcement: str


@router.get("/site", response_model=SiteInfo)
def site_info():
    """Public site switches: shown on the sign-in page and in the banner on every page."""
    s = user_store().settings()
    return SiteInfo(
        allow_signup=bool(s["allow_signup"]), maintenance=bool(s["maintenance"]), announcement=str(s["announcement"])
    )


@router.post("/login", response_model=LoginResponse)
def login(req: LoginRequest):
    """Exchange a username and password for a bearer token."""
    user = authenticate(req.username, req.password)
    if user is None:
        audit_logger.log_event(
            event_type="AUTH",
            action=f"Failed sign-in for '{req.username[:40]}'",
            details={"username": req.username[:100]},
            status="WARNING",
            actor="anonymous",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong username or password.")
    if user.role != "admin" and user_store().settings().get("maintenance"):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=MAINTENANCE_MESSAGE)

    token, expires_at = create_token(user)
    current_user.set(user)
    audit_logger.log_event(
        event_type="AUTH",
        action=f"{user.name} signed in",
        details={"username": user.username, "role": user.role},
    )
    return LoginResponse(access_token=token, expires_at=expires_at, user=UserResponse(**user.to_dict()))


@router.post("/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def register(req: RegisterRequest):
    """Create your own account and sign in.

    New accounts always get the ordinary User role, so signing up can never make
    someone an administrator. They appear on the admin's Users page, where they
    can be edited or deleted.
    """
    site = user_store().settings()
    if site.get("maintenance"):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=MAINTENANCE_MESSAGE)
    if not site.get("allow_signup"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="New accounts are turned off. Ask the administrator to add you.",
        )
    try:
        user = user_store().create(username=req.username, name=req.name, password=req.password, role="user")
    except UserError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))

    token, expires_at = create_token(user)
    current_user.set(user)
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action=f"New account '{user.username}' created by sign-up",
        details={"username": user.username, "role": user.role},
    )
    return LoginResponse(access_token=token, expires_at=expires_at, user=UserResponse(**user.to_dict()))


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    """The signed-in user and what they are allowed to do."""
    return UserResponse(**user.to_dict())
