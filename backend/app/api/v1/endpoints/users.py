"""Account management. Administrators only; everyone else gets 404, so it stays hidden."""

from __future__ import annotations

from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from backend.app.core.security import User, UserError, require_admin, user_store
from backend.app.services.data_service import audit_logger

router = APIRouter(dependencies=[Depends(require_admin)])

Role = Literal["admin", "user"]


class Account(BaseModel):
    username: str
    name: str
    role: str
    role_label: str
    created_at: str
    updated_at: str
    last_login_at: Optional[str] = None


class CreateAccount(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    name: str = Field(default="", max_length=80)
    password: str = Field(min_length=8, max_length=200)
    role: Role = "user"


class UpdateAccount(BaseModel):
    username: Optional[str] = Field(default=None, min_length=3, max_length=32)
    name: Optional[str] = Field(default=None, max_length=80)
    role: Optional[Role] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=200)


def _bad_request(err: Exception) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))


def _not_found(username: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"There is no user '{username}'.")


@router.get("", response_model=List[Account])
def list_accounts():
    """Every account, administrators first."""
    return user_store().list()


@router.post("", response_model=Account, status_code=status.HTTP_201_CREATED)
def create_account(req: CreateAccount):
    """Add a user who can then sign in with this username and password."""
    try:
        created = user_store().create(username=req.username, name=req.name, password=req.password, role=req.role)
    except UserError as err:
        raise _bad_request(err)
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action=f"Added user '{created.username}' ({created.role_label})",
        details={"username": created.username, "role": created.role},
    )
    return user_store().public(created.username)


@router.patch("/{username}", response_model=Account)
def update_account(username: str, req: UpdateAccount, admin: User = Depends(require_admin)):
    """Change a user's username, name, role or password. A new username, password or role signs them out."""
    if admin.username == username.lower() and req.role == "user":
        raise _bad_request(UserError("You cannot remove your own administrator role."))
    try:
        updated = user_store().update(
            username, new_username=req.username, name=req.name, role=req.role, password=req.password
        )
    except KeyError:
        raise _not_found(username)
    except UserError as err:
        raise _bad_request(err)
    changed = [field for field in ("username", "name", "role", "password") if getattr(req, field) is not None]
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action=f"Updated user '{updated.username}' ({', '.join(changed) or 'no changes'})",
        details={"username": updated.username, "previous_username": username.lower(), "changed": changed, "role": updated.role},
    )
    return user_store().public(updated.username)


@router.post("/{username}/sign-out", status_code=status.HTTP_204_NO_CONTENT)
def sign_out_account(username: str, admin: User = Depends(require_admin)):
    """End all of one user's sessions; they must sign in again."""
    if admin.username == username.lower():
        raise _bad_request(UserError("Use Sign out in the sidebar to end your own session."))
    if user_store().sign_out(username) == 0:
        raise _not_found(username)
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action=f"Signed out user '{username.lower()}'",
        details={"username": username.lower()},
    )


@router.delete("/{username}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(username: str, admin: User = Depends(require_admin)):
    """Remove a user. Their sessions stop working at once."""
    if admin.username == username.lower():
        raise _bad_request(UserError("You cannot delete your own account."))
    try:
        user_store().delete(username)
    except KeyError:
        raise _not_found(username)
    except UserError as err:
        raise _bad_request(err)
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action=f"Deleted user '{username.lower()}'",
        details={"username": username.lower()},
    )
