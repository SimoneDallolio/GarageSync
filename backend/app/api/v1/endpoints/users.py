"""Endpoint REST per la gestione delle preferenze e impostazioni utente."""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import User
from app.schemas.user import UserOut, UserPreferencesUpdate

logger = logging.getLogger("garagesync.users")

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me/preferences", response_model=UserPreferencesUpdate)
def get_user_preferences(
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, bool]:
    """Restituisce le preferenze di notifica dell'utente autenticato."""
    return {"email_notifications_enabled": bool(current_user.email_notifications_enabled)}


@router.patch("/me/preferences", response_model=UserOut)
def update_user_preferences(
    payload: UserPreferencesUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Consente all'utente di attivare o disattivare le notifiche email per le prenotazioni."""
    current_user.email_notifications_enabled = payload.email_notifications_enabled
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    logger.info(
        "Preferenze utente aggiornate | user_id=%s email_notifications_enabled=%s",
        current_user.id,
        current_user.email_notifications_enabled,
    )
    return current_user
