"""Endpoint REST per la gestione delle preferenze e impostazioni utente."""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import Group, GroupMember, GroupRole, User, Vehicle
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


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_current_user_account(
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    """Elimina definitivamente l'account dell'utente autenticato.

    Regole di business:
    - Se l'utente e' l'unico amministratore di un gruppo con altri membri, l'eliminazione
      viene rifiutata con HTTP 400 richiedendo di nominare un altro amministratore o sciogliere il gruppo.
    - Se l'utente e' l'unico membro di un gruppo, il gruppo e le relative risorse condivise vengono eliminati.
    - I veicoli personali non associati a gruppi vengono eliminati.
    - Le prenotazioni create dall'utente vengono rimosse e i riferimenti driver vengono ripuliti.
    - Il cookie di sessione viene invalidato al completamento.
    """
    logger.info("Richiesta eliminazione account | user_id=%s email=%s", current_user.id, current_user.email)

    # 1. Recupera tutte le associazioni a gruppi dell'utente
    user_memberships = db.scalars(
        select(GroupMember).where(GroupMember.user_id == current_user.id)
    ).all()

    groups_to_delete: list[Group] = []

    for membership in user_memberships:
        if membership.role == GroupRole.ADMIN:
            # Verifica altri membri nel gruppo
            other_members = db.scalars(
                select(GroupMember).where(
                    GroupMember.group_id == membership.group_id,
                    GroupMember.user_id != current_user.id,
                )
            ).all()

            if other_members:
                # Controlla se c'e' almeno un altro amministratore
                has_other_admin = any(m.role == GroupRole.ADMIN for m in other_members)
                if not has_other_admin:
                    group = db.scalar(select(Group).where(Group.id == membership.group_id))
                    group_name = group.name if group else f"ID {membership.group_id}"
                    logger.warning(
                        "Eliminazione account bloccata: unico admin nel gruppo | user_id=%s group_id=%s group_name=%s",
                        current_user.id,
                        membership.group_id,
                        group_name,
                    )
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Non puoi eliminare il tuo account perche' sei l'unico amministratore del gruppo "
                            f"'{group_name}'. Nomina prima un altro amministratore o sciogli il gruppo."
                        ),
                    )
            else:
                # L'utente e' l'unico membro del gruppo: segna il gruppo per la cancellazione
                group = db.scalar(select(Group).where(Group.id == membership.group_id))
                if group and group not in groups_to_delete:
                    groups_to_delete.append(group)

    # 2. Cancella i gruppi in cui l'utente era l'unico membro
    for group in groups_to_delete:
        logger.info(
            "Eliminazione gruppo senza altri membri per rimozione utente | group_id=%s user_id=%s",
            group.id,
            current_user.id,
        )
        db.delete(group)

    # 3. Elimina veicoli personali non legati a gruppi
    personal_vehicles = db.scalars(
        select(Vehicle).where(
            Vehicle.owner_id == current_user.id,
            Vehicle.group_id.is_(None),
        )
    ).all()
    for vehicle in personal_vehicles:
        logger.info(
            "Eliminazione veicolo personale per rimozione utente | vehicle_id=%s user_id=%s",
            vehicle.id,
            current_user.id,
        )
        db.delete(vehicle)

    # 4. Elimina il record utente (le relazioni con cascade gestiscono GroupMember e Booking)
    db.delete(current_user)
    db.commit()

    logger.info("Account utente eliminato con successo | user_id=%s", current_user.id)

    # Invalida il cookie di sessione
    response.delete_cookie(
        key="access_token",
        path="/",
        httponly=True,
        samesite="lax",
    )
