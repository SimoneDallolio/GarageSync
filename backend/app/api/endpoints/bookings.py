import logging
from datetime import datetime
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response, status
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import check_can_manage_booking, get_user_group_membership, get_user_group_role
from app.api.endpoints.vehicles import can_access_vehicle, get_vehicle_or_404
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import Booking, GroupMember, GroupRole, User, Vehicle
from app.schemas.booking import BookingCreate, BookingOut, BookingUpdate, normalize_datetime
from app.services.booking_service import check_booking_conflicts, validate_driver_assignment
from app.utils.datetime import utc_now

logger = logging.getLogger("garagesync.bookings")

router = APIRouter(prefix="/bookings", tags=["bookings"])


def booking_query():
    """Query SQLAlchemy per recuperare prenotazioni con relazioni utente creatore, driver e veicolo."""
    return select(Booking).options(
        joinedload(Booking.user),
        joinedload(Booking.driver),
        joinedload(Booking.vehicle),
    )


def serialize_booking(booking: Booking) -> BookingOut:
    """Converte una prenotazione ORM nel formato richiesto dal calendario."""
    vehicle_name = None
    if booking.vehicle is not None:
        vehicle_name = f"{booking.vehicle.brand} {booking.vehicle.model}"

    driver_full_name = None
    if booking.driver is not None:
        driver_full_name = booking.driver.full_name

    return BookingOut(
        id=booking.id,
        vehicle_id=booking.vehicle_id,
        user_id=booking.user_id,
        driver_id=booking.driver_id,
        start_time=booking.start_time,
        end_time=booking.end_time,
        created_at=booking.created_at,
        user_full_name=booking.user.full_name if booking.user is not None else None,
        driver_full_name=driver_full_name,
        vehicle_name=vehicle_name,
        google_event_id=booking.google_event_id,
    )


def get_booking_or_404(db: Session, booking_id: int) -> Booking:
    """Recupera una prenotazione con relazioni, oppure restituisce 404."""
    booking = db.scalar(booking_query().where(Booking.id == booking_id))
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prenotazione non trovata.")
    return booking


def require_vehicle_access(db: Session, vehicle: Vehicle, user_id: int) -> None:
    """Impedisce l'uso del calendario di un veicolo non accessibile all'utente."""
    if not can_access_vehicle(db, vehicle, user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai accesso a questo veicolo.",
        )


@router.post("/", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def create_booking(payload: BookingCreate,background_tasks: BackgroundTasks,db: Session = Depends(get_db),current_user: User = Depends(get_current_user)) -> BookingOut:
    """Crea una prenotazione futura senza sovrapposizioni su veicolo e autista.

    Risponde con 201; 400 per intervallo non valido o nel passato; 403 per DRIVER o senza accesso;
    409 se veicolo o autista sono già occupati; 404 se veicolo non esiste.
    """
    if payload.end_time <= payload.start_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="L'orario di fine deve essere successivo all'orario di inizio.",
        )
    if payload.start_time < utc_now():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Non è possibile creare prenotazioni nel passato.",
        )

    vehicle = get_vehicle_or_404(db, payload.vehicle_id)
    require_vehicle_access(db, vehicle, current_user.id)

    # Se il veicolo appartiene a un gruppo, controlla il ruolo dell'utente corrente
    role = get_user_group_role(db, vehicle.group_id, current_user.id)
    if role == GroupRole.DRIVER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Gli autisti (DRIVER) non hanno i permessi per creare prenotazioni.",
        )

    # Determina l'autista assegnato (driver_id) - se non specificato resta None
    driver_id = payload.driver_id

    # Validazione appartenenza e ruolo DRIVER
    validate_driver_assignment(db, vehicle, driver_id)

    # Controllo sovrapposizioni temporali su veicolo ed eventuale autista
    check_booking_conflicts(db, vehicle.id, driver_id, payload.start_time, payload.end_time)

    booking = Booking(
        vehicle_id=vehicle.id,
        user_id=current_user.id,
        driver_id=driver_id,
        start_time=payload.start_time,
        end_time=payload.end_time,
    )
    db.add(booking)
    db.commit()

    # Sincronizzazione Google Calendar (opzionale)
    calendar_tokens = current_user.google_tokens if payload.sync_to_google_calendar else None
    token_owner = current_user

    #se chi ha fatto la prenotazione non ha token cerco token di chi possiede il veicolo per salvare l'evento sui calendari
    if not calendar_tokens and vehicle.group_id is not None: # Se il veicolo appartiene a un gruppo e l'utente non ha token, prova a usare i token del proprietario del veicolo
        if vehicle.owner_id: # Se il veicolo appartiene a un gruppo e ha un proprietario, prova a usare i token del proprietario    
            owner = db.get(User, vehicle.owner_id)
            if owner and owner.google_tokens:
                calendar_tokens = owner.google_tokens
                token_owner = owner

    if calendar_tokens:
        from app.services.google_calendar import create_calendar_event

        attendees_emails: list[str] = []
        if vehicle.group_id is not None:
            group_members_stmt = (
                select(User.email)
                .join(GroupMember, GroupMember.user_id == User.id)
                .where(
                    GroupMember.group_id == vehicle.group_id,
                    User.id != token_owner.id,
                )
            )
            attendees_emails = [
                email for email in db.scalars(group_members_stmt).all() if email
            ]

        vehicle_title = f"{vehicle.brand} {vehicle.model}"
        event_id, updated_tokens = create_calendar_event(
            tokens_json=calendar_tokens,
            vehicle_name=vehicle_title,
            user_name=current_user.full_name,
            start_time=payload.start_time,
            end_time=payload.end_time,
            notes=vehicle.notes,
            attendees_emails=attendees_emails,
        )
        if updated_tokens:
            token_owner.google_tokens = updated_tokens
            db.add(token_owner)
        if event_id:
            booking.google_event_id = event_id
        db.commit()

    # Notifiche email via Resend API ai membri del gruppo con notifiche attive
    if vehicle.group_id is not None:
        from app.services.email_service import notify_group_members_on_booking

        logger.info(
            "Schedulazione notifica email in background per il gruppo %s | vehicle_id=%s",
            vehicle.group_id,
            vehicle.id,
        )
        background_tasks.add_task(
            notify_group_members_on_booking,
            group_id=vehicle.group_id,
            creator_user_id=current_user.id,
            vehicle_id=vehicle.id,
            start_time=payload.start_time,
            end_time=payload.end_time,
        )
    else:
        logger.info("Veicolo %s è personale (nessun group_id): nessuna notifica email di gruppo richiesta.", vehicle.id)

    created_booking = db.scalar(booking_query().where(Booking.id == booking.id))
    return serialize_booking(created_booking)


@router.get("/", response_model=list[BookingOut])
def list_bookings(db: Session = Depends(get_db), current_user: User = Depends(get_current_user), start_date: datetime | None = Query(default=None), end_date: datetime | None = Query(default=None)) -> list[BookingOut]:
    """Elenca prenotazioni personali e di gruppo accessibili all'utente.

    Per i gruppi in cui l'utente ha ruolo DRIVER, restituisce esclusivamente
    i turni a lui assegnati (`driver_id == current_user.id`).
    """
    if start_date is not None:
        start_date = normalize_datetime(start_date)
    if end_date is not None:
        end_date = normalize_datetime(end_date)
    if start_date is not None and end_date is not None and end_date <= start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_date deve essere successiva a start_date.",
        )

    # Recupera tutte le membership dell'utente con i rispettivi ruoli
    user_memberships = db.scalars(
        select(GroupMember).where(GroupMember.user_id == current_user.id)
    ).all()

    driver_group_ids = [m.group_id for m in user_memberships if m.role == GroupRole.DRIVER] # Gruppi in cui l'utente è DRIVER
    standard_group_ids = [m.group_id for m in user_memberships if m.role != GroupRole.DRIVER] # Gruppi in cui l'utente è ADMIN o MEMBER

    visibility_conditions = [ # lista di filtri SQL (condizioni WHERE) che serve a stabilire quali prenotazioni l'utente loggato ha il permesso di vedere
        Booking.user_id == current_user.id,
        Booking.driver_id == current_user.id, 
    ]
    if standard_group_ids:
        visibility_conditions.append(Vehicle.group_id.in_(standard_group_ids)) # Se l'utente è ADMIN o MEMBER in un gruppo, può vedere tutte le prenotazioni dei veicoli di quel gruppo

    query_conditions = [or_(*visibility_conditions)] # Una prenotazione ti appartiene se è tua OPPURE la guidi tu OPPURE è di un tuo gruppo.

    if start_date is not None:
        query_conditions.append(Booking.end_time > start_date)
    if end_date is not None:
        query_conditions.append(Booking.start_time < end_date)

    bookings = db.scalars(
        booking_query()
        .join(Booking.vehicle)
        .where(and_(*query_conditions)) # Applica i filtri di visibilità e intervallo temporale
        .order_by(Booking.start_time)
    ).all()
    return [serialize_booking(booking) for booking in bookings]


@router.get("/vehicle/{vehicle_id}", response_model=list[BookingOut])
def list_vehicle_bookings( vehicle_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[BookingOut]:
    """Restituisce il calendario di un singolo veicolo accessibile.

    Se l'utente ha ruolo DRIVER nel gruppo del veicolo, vede solo i propri turni.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    require_vehicle_access(db, vehicle, current_user.id)

    role = get_user_group_role(db, vehicle.group_id, current_user.id)
    query = booking_query().where(Booking.vehicle_id == vehicle.id)

    if role == GroupRole.DRIVER:
        query = query.where(
            or_(
                Booking.driver_id == current_user.id,
                and_(Booking.driver_id.is_(None), Booking.user_id == current_user.id),
            )
        )

    bookings = db.scalars(query.order_by(Booking.start_time)).all()
    return [serialize_booking(booking) for booking in bookings]


@router.patch("/{booking_id}", response_model=BookingOut)
@router.put("/{booking_id}", response_model=BookingOut)
def update_booking( booking_id: int, payload: BookingUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> BookingOut:
    """Modifica una prenotazione esistente (veicolo, orari o autista).

    Autorizzazioni centralizzate: ADMIN gestisce tutte le prenotazioni del gruppo,
    MEMBER gestisce solo le proprie, DRIVER non ha accesso.
    """
    booking = get_booking_or_404(db, booking_id)

    can_manage, error_msg = check_can_manage_booking(db, booking, current_user.id)
    if not can_manage:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=error_msg or "Non hai il permesso di modificare questa prenotazione.",
        )

    new_vehicle_id = payload.vehicle_id or booking.vehicle_id
    update_data = payload.model_dump(exclude_unset=True)
    if "driver_id" in update_data:
        new_driver_id = payload.driver_id
    else:
        new_driver_id = booking.driver_id

    new_start = payload.start_time or booking.start_time
    new_end = payload.end_time or booking.end_time

    if new_end <= new_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="L'orario di fine deve essere successivo all'orario di inizio.",
        )

    target_vehicle = get_vehicle_or_404(db, new_vehicle_id)
    require_vehicle_access(db, target_vehicle, current_user.id)

    # Validazione appartenenza e ruolo DRIVER
    validate_driver_assignment(db, target_vehicle, new_driver_id)

    # Controllo sovrapposizioni escludendo la prenotazione corrente
    check_booking_conflicts(db, new_vehicle_id, new_driver_id, new_start, new_end, exclude_booking_id=booking.id)

    booking.vehicle_id = new_vehicle_id
    booking.driver_id = new_driver_id
    booking.start_time = new_start
    booking.end_time = new_end
    db.commit()
    db.refresh(booking)

    # Se l'evento era sincronizzato con Google Calendar, aggiornalo
    if booking.google_event_id:
        from app.services.google_calendar import update_calendar_event

        booking_owner = booking.user or db.get(User, booking.user_id)
        if booking_owner and booking_owner.google_tokens:
            vehicle_title = f"{target_vehicle.brand} {target_vehicle.model}"
            driver_name = None
            if booking.driver:
                driver_name = booking.driver.full_name
            elif booking.driver_id:
                d_user = db.get(User, booking.driver_id)
                if d_user:
                    driver_name = d_user.full_name
            user_display = driver_name or booking_owner.full_name

            _, updated_tokens = update_calendar_event(
                tokens_json=booking_owner.google_tokens,
                event_id=booking.google_event_id,
                vehicle_name=vehicle_title,
                user_name=user_display,
                start_time=new_start,
                end_time=new_end,
                notes=target_vehicle.notes,
            )
            if updated_tokens:
                booking_owner.google_tokens = updated_tokens
                db.add(booking_owner)
                db.commit()

    updated_booking = db.scalar(booking_query().where(Booking.id == booking.id))
    return serialize_booking(updated_booking)


@router.delete("/{booking_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_booking(  booking_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Response:
    """Elimina una prenotazione. ADMIN gestisce tutto il gruppo, MEMBER solo le proprie."""
    booking = get_booking_or_404(db, booking_id)

    can_manage, error_msg = check_can_manage_booking(db, booking, current_user.id)
    if not can_manage:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=error_msg or "Non hai il permesso di eliminare questa prenotazione.",
        )

    # Se l'evento era sincronizzato con Google Calendar, lo eliminiamo
    if booking.google_event_id:
        from app.services.google_calendar import delete_calendar_event

        booking_owner = booking.user or db.get(User, booking.user_id)
        if booking_owner and booking_owner.google_tokens:
            updated_tokens = delete_calendar_event(
                tokens_json=booking_owner.google_tokens,
                event_id=booking.google_event_id,
            )
            if updated_tokens:
                booking_owner.google_tokens = updated_tokens

    db.delete(booking)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
