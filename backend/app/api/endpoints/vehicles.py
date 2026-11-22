import secrets

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import Booking, Group, GroupMember, GroupRole, User, Vehicle
from app.schemas.vehicle import CurrentBookingInfo, VehicleCreate, VehicleOut, VehicleUpdate
from app.utils.datetime import utc_now


router = APIRouter(prefix="/vehicles", tags=["vehicles"])


def build_active_booking_condition(vehicle_id_expr):
    """Costruisce il filtro SQLAlchemy per trovare una prenotazione attiva."""
    current_time = utc_now()
    return and_(
        vehicle_id_expr,
        Booking.start_time <= current_time,
        Booking.end_time >= current_time,
    )


def build_vehicle_out(vehicle: Vehicle, active_booking: Booking | None, current_user_id: int) -> VehicleOut:
    """Costruisce lo schema VehicleOut arricchito con le informazioni di disponibilità corrente."""
    is_available = active_booking is None
    booked_by_me = active_booking is not None and active_booking.user_id == current_user_id
    current_booking_info = None
    if active_booking is not None:
        user_name = active_booking.user.full_name if active_booking.user else "Utente"
        current_booking_info = CurrentBookingInfo(
            user_id=active_booking.user_id,
            user_name=user_name,
            start_time=active_booking.start_time,
            end_time=active_booking.end_time,
        )

    return VehicleOut(
        id=vehicle.id,
        brand=vehicle.brand,
        model=vehicle.model,
        license_plate=vehicle.license_plate,
        vehicle_type=vehicle.vehicle_type,
        notes=vehicle.notes,
        fuel_type=vehicle.fuel_type,
        next_revision_date=vehicle.next_revision_date,
        tire_type=vehicle.tire_type,
        permissions=vehicle.permissions,
        owner_id=vehicle.owner_id,
        group_id=vehicle.group_id,
        latitude=vehicle.latitude,
        longitude=vehicle.longitude,
        location_name=vehicle.location_name,
        location_updated_at=vehicle.location_updated_at,
        device_uid=vehicle.device_uid,
        device_api_key=vehicle.device_api_key,
        is_available=is_available,
        current_booking=current_booking_info,
        booked_by_me=booked_by_me,
    )

def get_vehicle_or_404(db: Session, vehicle_id: int) -> Vehicle:
    """Recupera un veicolo esistente oppure restituisce un errore 404."""
    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Veicolo non trovato.")
    return vehicle


def get_group_membership(db: Session, group_id: int, user_id: int) -> GroupMember | None:
    """Restituisce l'associazione dell'utente al gruppo, se esistente."""
    return db.get(GroupMember, {"group_id": group_id, "user_id": user_id})


def can_access_vehicle(db: Session, vehicle: Vehicle, user_id: int) -> bool:
    """Verifica proprietà personale o appartenenza al gruppo associato al veicolo."""
    if vehicle.owner_id == user_id:
        return True
    return vehicle.group_id is not None and get_group_membership(db, vehicle.group_id, user_id) is not None


def can_manage_group_vehicle(db: Session,vehicle: Vehicle, user_id: int,permission: str | None = None) -> bool:
    """Verifica ruolo ADMIN o uno specifico permesso sul gruppo del veicolo."""
    if vehicle.group_id is None:
        return False
    membership = get_group_membership(db, vehicle.group_id, user_id)
    if membership is None:
        return False
    return membership.role == GroupRole.ADMIN or (
        permission is not None and bool(getattr(membership, permission))
    )


def require_vehicle_access(db: Session, vehicle: Vehicle, user_id: int) -> None:
    """Blocca la lettura di un veicolo non personale e non appartenente ai gruppi dell'utente."""
    if not can_access_vehicle(db, vehicle, user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai accesso a questo veicolo.",
        )


@router.post("/", response_model=VehicleOut, status_code=status.HTTP_201_CREATED)
def create_vehicle(payload: VehicleCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> VehicleOut:
    """Crea un veicolo personale o un veicolo assegnato a un gruppo.

    Risponde con 201; 400 per targa duplicata, 403 se mancano ruolo ADMIN o
    `can_add_vehicle`, 404 per gruppo assente e 401 senza JWT.
    """
    existing_vehicle = db.scalar(select(Vehicle).where(Vehicle.license_plate == payload.license_plate))
    if existing_vehicle is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Esiste già un veicolo con questa targa.",
        )

    v_type = payload.vehicle_type.value if hasattr(payload.vehicle_type, "value") else str(payload.vehicle_type)

    if payload.group_id is not None:
        group = db.get(Group, payload.group_id)
        if group is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gruppo non trovato.")

        membership = get_group_membership(db, group.id, current_user.id)
        if membership is None or membership.role != GroupRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo l'amministratore del gruppo può creare o aggiungere veicoli nel gruppo.",
            )
    else:
        # Se è un veicolo personale, un utente marcato come DRIVER globale non può possedere o creare veicoli personali
        if not getattr(current_user, "can_create_groups", True):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Gli autisti non sono abilitati alla gestione di veicoli personali.",
            )

    # Gestione device_uid e device_api_key
    device_uid = payload.device_uid.strip() if payload.device_uid and payload.device_uid.strip() else None
    device_api_key = secrets.token_urlsafe(24) if device_uid else None

    vehicle = Vehicle(
        brand=payload.brand,
        model=payload.model,
        license_plate=payload.license_plate,
        vehicle_type=v_type,
        notes=payload.notes,
        fuel_type=payload.fuel_type,
        next_revision_date=payload.next_revision_date,
        tire_type=payload.tire_type,
        permissions=payload.permissions,
        owner_id=current_user.id,
        group_id=payload.group_id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_name=payload.location_name,
        location_updated_at=(
            utc_now()
            if payload.latitude is not None and payload.longitude is not None
            else None
        ),
        device_uid=device_uid,
        device_api_key=device_api_key,
    )

    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return build_vehicle_out(vehicle, None, current_user.id)


@router.get("/", response_model=list[VehicleOut])
def list_accessible_vehicles(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[VehicleOut]:
    """Elenca veicoli personali e quelli dei gruppi dell'utente con stato di disponibilità globale.

    Risponde con 200, anche con lista vuota; richiede JWT valido, altrimenti 401.
    """
    member_group_ids = select(GroupMember.group_id).where(GroupMember.user_id == current_user.id)
    vehicles = list(
        db.scalars(
            select(Vehicle)
            .where(
                or_( # or_ per includere veicoli personali e veicoli dei gruppi dell'utente
                    Vehicle.owner_id == current_user.id,
                    Vehicle.group_id.in_(member_group_ids),
                )
            )
            .order_by(Vehicle.brand, Vehicle.model)
        ).all()
    )

    if not vehicles:
        return []

    vehicle_ids = [v.id for v in vehicles]

    # Cerca tutte le prenotazioni attive per i veicoli restituiti in tempo reale
    active_bookings = db.scalars(
        select(Booking)
        .options(joinedload(Booking.user))
        .where(build_active_booking_condition(Booking.vehicle_id.in_(vehicle_ids)))
    ).all()

    active_by_vehicle = {b.vehicle_id: b for b in active_bookings}

    return [
        build_vehicle_out(vehicle, active_by_vehicle.get(vehicle.id), current_user.id)
        for vehicle in vehicles
    ]


@router.get("/{vehicle_id}", response_model=VehicleOut)
def get_vehicle(vehicle_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> VehicleOut:
    """Restituisce un veicolo a proprietario o membri del suo gruppo con disponibilità corrente.

    Risponde con 200, 403 senza accesso, 404 per ID assente e 401 senza JWT.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    require_vehicle_access(db, vehicle, current_user.id)
    active_booking = db.scalar(
        select(Booking)
        .options(joinedload(Booking.user))
        .where(build_active_booking_condition(Booking.vehicle_id == vehicle.id))
    )
    return build_vehicle_out(vehicle, active_booking, current_user.id)


@router.patch("/{vehicle_id}", response_model=VehicleOut)
@router.put("/{vehicle_id}", response_model=VehicleOut)
def update_vehicle( vehicle_id: int, payload: VehicleUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> VehicleOut:
    """Modifica dati, targa o posizione di un veicolo esistente.

    Risponde con 200; è consentito a proprietario personale o ADMIN del gruppo.
    Restituisce 400 per targa duplicata, 403/404/401 per accesso o ID non validi.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    is_owner = vehicle.owner_id == current_user.id
    updates = payload.model_dump(exclude_unset=True) # esclude i campi non forniti nella richiesta
    if "group_id" in updates and updates["group_id"] is not None: # Blocca l'assegnazione di un veicolo personale a un gruppo tramite questo endpoint
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Per assegnare un veicolo a un gruppo usa l'endpoint del gruppo.",
        )
    # Per veicoli di gruppo, solo l'ADMIN del gruppo può modificare dati, targa, parametri o telemetria.
    # Blocca esplicitamente sia MEMBER che DRIVER.
    if vehicle.group_id is not None:
        membership = get_group_membership(db, vehicle.group_id, current_user.id)
        if membership is None or membership.role != GroupRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo l'amministratore del gruppo può modificare i veicoli del gruppo.",
            )
    else:
        # Per veicoli personali, solo il proprietario può modificarli
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Non hai il permesso di modificare questo veicolo.",
            )

    license_plate = updates.get("license_plate")
    if license_plate is not None and license_plate != vehicle.license_plate:
        duplicate = db.scalar(select(Vehicle.id).where(Vehicle.license_plate == license_plate))
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Esiste già un veicolo con questa targa.",
            )

    for field, value in updates.items():
        if field == "vehicle_type" and hasattr(value, "value"):
            value = value.value
        setattr(vehicle, field, value)

    # Gestione device_uid e device_api_key
    if "device_uid" in updates:
        raw_uid = updates["device_uid"]
        clean_uid = raw_uid.strip() if raw_uid and raw_uid.strip() else None
        vehicle.device_uid = clean_uid
        if clean_uid:
            if not vehicle.device_api_key:
                vehicle.device_api_key = secrets.token_urlsafe(24)
        else:
            vehicle.device_api_key = None

    if {"latitude", "longitude", "location_name"}.intersection(updates):
        vehicle.location_updated_at = utc_now()
    db.commit()
    db.refresh(vehicle)

    active_booking = db.scalar(
        select(Booking)
        .options(joinedload(Booking.user))
        .where(build_active_booking_condition(Booking.vehicle_id == vehicle.id))
    )
    return build_vehicle_out(vehicle, active_booking, current_user.id)


@router.delete("/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vehicle(vehicle_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Response:
    """Elimina un veicolo personale o un veicolo di gruppo autorizzato.

    Risponde con 204; è consentito a proprietario, ADMIN o membro con
    `can_remove_vehicle`. Restituisce 403, 404 o 401 negli altri casi.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    is_owner = vehicle.owner_id == current_user.id
    # Per veicoli di gruppo, solo l'ADMIN del gruppo può eliminare il veicolo.
    # Blocca esplicitamente sia MEMBER che DRIVER.
    if vehicle.group_id is not None:
        membership = get_group_membership(db, vehicle.group_id, current_user.id)
        if membership is None or membership.role != GroupRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo l'amministratore del gruppo può eliminare i veicoli del gruppo.",
            )
    else:
        # Per veicoli personali, solo il proprietario può eliminarli
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Non hai il permesso di eliminare questo veicolo.",
            )

    db.delete(vehicle)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
