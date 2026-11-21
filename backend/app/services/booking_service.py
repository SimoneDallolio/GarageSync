"""Servizio di dominio per la gestione e validazione delle prenotazioni."""

from datetime import datetime
from fastapi import HTTPException, status
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.api.deps import get_user_group_membership
from app.models.domain import Booking, GroupRole, Vehicle


def validate_driver_assignment(db: Session,target_vehicle: Vehicle,driver_id: int | None) -> None:
    """Valida che l'eventuale driver_id assegnato appartenga al gruppo con ruolo DRIVER.

    - Se il veicolo è personale (group_id is None), nessun driver_id può essere assegnato.
    - Se driver_id è valorizzato, deve essere membro del gruppo con role == GroupRole.DRIVER.
    """
    if driver_id is None:
        return

    if target_vehicle.group_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Non è possibile assegnare un autista per un veicolo personale.",
        )

    driver_mem = get_user_group_membership(db, target_vehicle.group_id, driver_id) # salva il membro del gruppo se esiste, altrimenti None
    if driver_mem is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="L'autista selezionato non appartiene al gruppo del veicolo.",
        )

    if driver_mem.role != GroupRole.DRIVER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="L'autista selezionato deve avere ruolo DRIVER all'interno del gruppo.",
        )


def check_booking_conflicts(db: Session,vehicle_id: int,driver_id: int | None,start_time: datetime,end_time: datetime,exclude_booking_id: int | None = None,) -> None:
    """Verifica sovrapposizioni temporali sul veicolo e globale cross-gruppo sull'autista.

    Solleva 409 Conflict se il veicolo o l'autista sono già impegnati nell'intervallo richiesto.
    """
    # 1. Conflitto sul veicolo
    vehicle_conflict_stmt = select(Booking.id).where(
        and_(
            Booking.vehicle_id == vehicle_id,
            start_time < Booking.end_time,
            end_time > Booking.start_time,
            Booking.id != exclude_booking_id if exclude_booking_id else True,
        )
    )
    if db.scalar(vehicle_conflict_stmt) is not None: #db.scalar restituisce il primo risultato della query, oppure None se non ci sono risultati
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Il veicolo è già prenotato nell'intervallo selezionato.",
        )

    # 2. Conflitto globale sull'autista (solo se driver_id è assegnato)
    if driver_id is not None:
        driver_conflict_stmt = select(Booking.id).where(
            and_(
                Booking.driver_id == driver_id,
                start_time < Booking.end_time,
                end_time > Booking.start_time,
                Booking.id != exclude_booking_id if exclude_booking_id else True,
            )
        )
        if db.scalar(driver_conflict_stmt) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="L'autista selezionato ha già un altro turno assegnato in questo intervallo orario.",
            )
