"""Dipendenze e controlli RBAC centralizzati per GarageSync."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.domain import Booking, GroupMember, GroupRole, User, Vehicle


def get_user_group_membership(db: Session, group_id: int | None, user_id: int) -> GroupMember | None:
    """Restituisce l'associazione utente-gruppo se esistente."""
    if group_id is None:
        return None
    return db.get(GroupMember, {"group_id": group_id, "user_id": user_id})


def get_user_group_role(db: Session, group_id: int | None, user_id: int) -> GroupRole | None:
    """Restituisce il ruolo GroupRole dell'utente nel gruppo o None se non appartiene."""
    membership = get_user_group_membership(db, group_id, user_id)
    return membership.role if membership else None


def require_group_membership(db: Session, group_id: int, user_id: int) -> GroupMember:
    """Verifica l'appartenenza al gruppo sollevando 403 Forbidden se assente."""
    membership = get_user_group_membership(db, group_id, user_id)
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non sei membro di questo gruppo.",
        )
    return membership


def require_group_admin(db: Session, group_id: int, user_id: int) -> GroupMember:
    """Verifica il ruolo ADMIN nel gruppo indicato sollevando 403 Forbidden."""
    membership = require_group_membership(db, group_id, user_id)
    if membership.role != GroupRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo un amministratore del gruppo può eseguire questa operazione.",
        )
    return membership


def check_can_manage_booking(db: Session,booking: Booking,current_user_id: int) -> tuple[bool, str | None]:
    """Valuta la matrice di autorizzazioni per modificare o cancellare una prenotazione.

    Regole RBAC:
    - DRIVER nel gruppo del veicolo: False (mai autorizzato)
    - ADMIN nel gruppo del veicolo: True (gestisce qualsiasi prenotazione del gruppo)
    - MEMBER nel gruppo del veicolo: True solo se booking.user_id == current_user_id
    - Veicolo personale: True solo se booking.user_id == current_user_id
    """
    vehicle = booking.vehicle
    group_id = vehicle.group_id if vehicle else None

    if group_id is not None:
        role = get_user_group_role(db, group_id, current_user_id)
        if role == GroupRole.DRIVER:
            return False, "Gli autisti (DRIVER) non possono modificare o cancellare prenotazioni."
        if role == GroupRole.ADMIN:
            return True, None
        if role == GroupRole.MEMBER and booking.user_id == current_user_id:
            return True, None
        return False, "Non hai il permesso di gestire questa prenotazione."

    # Veicolo personale
    if booking.user_id == current_user_id:
        return True, None
    return False, "Non hai il permesso di gestire questa prenotazione."


def sync_user_can_create_groups_on_role_change(db: Session,user_id: int,new_role: GroupRole,current_group_id: int) -> None:
    """Aggiorna dinamicamente user.can_create_groups al variare del ruolo in un gruppo.

    - Se new_role è ADMIN o MEMBER: imposta can_create_groups = True
    - Se new_role è DRIVER: verifica se l'utente possiede almeno un'altra appartenenza
      con ruolo ADMIN o MEMBER in altri gruppi. Se non ne ha, imposta can_create_groups = False.
    """
    target_user = db.get(User, user_id)
    if not target_user:
        return

    if new_role in (GroupRole.ADMIN, GroupRole.MEMBER):
        target_user.can_create_groups = True
    elif new_role == GroupRole.DRIVER:
        other_stmt = ( # query per verificare se l'utente ha almeno un'altra appartenenza con ruolo ADMIN o MEMBER in altri gruppi
            select(GroupMember.group_id)
            .where(
                GroupMember.user_id == user_id,
                GroupMember.group_id != current_group_id,
                GroupMember.role.in_([GroupRole.ADMIN, GroupRole.MEMBER]),
            )
        )
        has_other_admin_or_member = db.scalar(other_stmt) is not None
        if not has_other_admin_or_member:
            target_user.can_create_groups = False
