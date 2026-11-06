import logging
from datetime import datetime
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response, status
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.endpoints.vehicles import can_access_vehicle, get_vehicle_or_404
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import Booking, GroupMember, GroupRole, User, Vehicle
from app.schemas.booking import BookingCreate, BookingOut, normalize_datetime
from app.utils.datetime import utc_now

logger = logging.getLogger("garagesync.bookings")

router = APIRouter(prefix="/bookings", tags=["bookings"])
def booking_query():
    """Query base con utente e veicolo già caricati per la risposta calendario."""
    return select(Booking).options(joinedload(Booking.user), joinedload(Booking.vehicle))


def serialize_booking(booking: Booking) -> BookingOut:
    """Converte una prenotazione ORM nel formato richiesto dal calendario."""
    vehicle_name = None
    if booking.vehicle is not None:
        vehicle_name = f"{booking.vehicle.brand} {booking.vehicle.model}"

    return BookingOut(
        id=booking.id,
        vehicle_id=booking.vehicle_id,
        user_id=booking.user_id,
        start_time=booking.start_time,
        end_time=booking.end_time,
        created_at=booking.created_at,
        user_full_name=booking.user.full_name if booking.user is not None else None,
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


def is_group_admin_for_vehicle(db: Session, vehicle: Vehicle, user_id: int) -> bool:
    """Indica se l'utente è ADMIN del gruppo che possiede il veicolo."""
    if vehicle.group_id is None:
        return False
    membership = db.get(GroupMember, {"group_id": vehicle.group_id, "user_id": user_id})
    return membership is not None and membership.role == GroupRole.ADMIN


@router.post("/", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BookingOut:
    """Crea una prenotazione futura senza sovrapposizioni sullo stesso veicolo.

    Risponde con 201; 400 per intervallo non valido, passato o occupato, 403 se
    il veicolo non è accessibile, 404 per veicolo assente e 401 senza JWT.
    Invia notifiche email via Gmail API in background a tutti i membri del gruppo.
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

    # Due intervalli si sovrappongono se ognuno inizia prima che l'altro termini.
    overlapping_booking = db.scalar(
        select(Booking.id).where(
            and_(
                Booking.vehicle_id == vehicle.id,
                payload.start_time < Booking.end_time,
                payload.end_time > Booking.start_time,
            )
        )
    )
    if overlapping_booking is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Il veicolo è già prenotato nell'intervallo selezionato.",
        )

    booking = Booking(
        vehicle_id=vehicle.id,
        user_id=current_user.id,
        start_time=payload.start_time,
        end_time=payload.end_time,
    )
    db.add(booking)
    db.commit()

    # 3. Sincronizzazione Google Calendar: se chi prenota ha collegato Google Calendar,
    # crea l'evento sul suo calendario e invita tutti i membri del gruppo come partecipanti.
    # In alternativa, se chi prenota non è collegato ma il veicolo appartiene a un gruppo,
    # effettua il fallback sul proprietario del veicolo con Google Calendar connesso.
    calendar_tokens = current_user.google_tokens if payload.sync_to_google_calendar else None
    token_owner = current_user

    if not calendar_tokens and vehicle.group_id is not None:
        if vehicle.owner_id:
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

    # 4. Invio notifiche email tramite Gmail API a tutti i membri del gruppo con notifiche attive
    if vehicle.group_id is not None:
        from app.services.gmail_service import (
            send_booking_notification_emails,
            user_has_gmail_permission,
        )

        members_stmt = (
            select(User.email)
            .join(GroupMember, GroupMember.user_id == User.id)
            .where(
                GroupMember.group_id == vehicle.group_id,
                User.email_notifications_enabled.is_(True),
                User.id != current_user.id,  # non notificare chi crea la prenotazione
            )
        )
        recipients = [email for email in db.scalars(members_stmt).all() if email]

        if recipients:
            # Token per l'invio: seleziona un account che abbia EFFETTIVAMENTE autorizzato Gmail API (scope gmail.send)
            sender_user = None
            if user_has_gmail_permission(current_user):
                sender_user = current_user
            elif vehicle.owner_id:
                owner = db.get(User, vehicle.owner_id)
                if user_has_gmail_permission(owner):
                    sender_user = owner

            if not sender_user:
                # Cerca tra i membri del gruppo o utenti del sistema chi ha Gmail autorizzato
                candidate_users = db.scalars(select(User).where(User.google_tokens.is_not(None))).all()
                for candidate in candidate_users:
                    if user_has_gmail_permission(candidate):
                        sender_user = candidate
                        break

            if sender_user and sender_user.google_tokens:
                logger.info(
                    "Schedulazione invio email Gmail tramite account '%s' per %d membri del gruppo %s | vehicle_id=%s",
                    sender_user.email,
                    len(recipients),
                    vehicle.group_id,
                    vehicle.id,
                )
                background_tasks.add_task(
                    send_booking_notification_emails,
                    tokens_json=sender_user.google_tokens,
                    recipients=recipients,
                    vehicle_name=f"{vehicle.brand} {vehicle.model}",
                    license_plate=vehicle.license_plate,
                    user_name=current_user.full_name,
                    start_time=payload.start_time,
                    end_time=payload.end_time,
                    notes=vehicle.notes,
                )
            else:
                logger.warning(
                    "Nessun account con autorizzazione Gmail API (scope gmail.send) trovato per inviare notifiche al gruppo %s.",
                    vehicle.group_id,
                )
        else:
            logger.info("Nessun membro del gruppo %s ha le notifiche email attive.", vehicle.group_id)

    created_booking = db.scalar(booking_query().where(Booking.id == booking.id))
    return serialize_booking(created_booking)


@router.get("/", response_model=list[BookingOut])
def list_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
) -> list[BookingOut]:
    """Elenca prenotazioni personali e dei veicoli dei gruppi dell'utente.

    I filtri opzionali `start_date` e `end_date` selezionano gli eventi che
    intersecano la finestra calendario. Risponde con 200, 400 per date non valide
    e 401 senza JWT.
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

    member_group_ids = select(GroupMember.group_id).where(GroupMember.user_id == current_user.id)
    conditions = [
        or_(
            Booking.user_id == current_user.id,
            Vehicle.group_id.in_(member_group_ids),
        )
    ]
    # Il filtro conserva gli eventi che intersecano almeno in parte l'intervallo calendario.
    if start_date is not None:
        conditions.append(Booking.end_time > start_date)
    if end_date is not None:
        conditions.append(Booking.start_time < end_date)

    bookings = db.scalars(
        booking_query()
        .join(Booking.vehicle)
        .where(and_(*conditions))
        .order_by(Booking.start_time)
    ).all()
    return [serialize_booking(booking) for booking in bookings]


@router.get("/vehicle/{vehicle_id}", response_model=list[BookingOut])
def list_vehicle_bookings(
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[BookingOut]:
    """Restituisce il calendario completo di un singolo veicolo accessibile.

    Risponde con 200, 403 se l'utente non ha accesso, 404 per veicolo assente e
    401 senza JWT.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    require_vehicle_access(db, vehicle, current_user.id)
    bookings = db.scalars(
        booking_query()
        .where(Booking.vehicle_id == vehicle.id)
        .order_by(Booking.start_time)
    ).all()
    return [serialize_booking(booking) for booking in bookings]


@router.delete("/{booking_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_booking(booking_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Response:
    """Elimina una prenotazione propria o una prenotazione di gruppo da ADMIN.

    Risponde con 204; l'autore può sempre cancellare la propria prenotazione,
    mentre gli ADMIN possono cancellare quelle dei veicoli del gruppo. Restituisce
    403, 404 o 401 se i controlli non sono superati.
    """
    booking = get_booking_or_404(db, booking_id)
    is_author = booking.user_id == current_user.id
    is_group_admin = is_group_admin_for_vehicle(db, booking.vehicle, current_user.id)
    if not is_author and not is_group_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai il permesso di eliminare questa prenotazione.",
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
