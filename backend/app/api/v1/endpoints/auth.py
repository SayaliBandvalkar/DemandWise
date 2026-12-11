"""Sign-in endpoints."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from backend.app.core.security import User, authenticate, create_token, current_user, get_current_user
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


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: int
    user: UserResponse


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

    token, expires_at = create_token(user)
    current_user.set(user)
    audit_logger.log_event(
        event_type="AUTH",
        action=f"{user.name} signed in",
        details={"username": user.username, "role": user.role},
    )
    return LoginResponse(access_token=token, expires_at=expires_at, user=UserResponse(**user.to_dict()))


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    """The signed-in user and what they are allowed to do."""
    return UserResponse(**user.to_dict())
