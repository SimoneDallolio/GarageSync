"""Endpoint REST per veicoli personali, condivisi e geolocalizzabili."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import Group, GroupMember, GroupRole, User, Vehicle
from app.schemas.vehicle import VehicleCreate, VehicleOut, VehicleUpdate


router = APIRouter(prefix="/vehicles", tags=["vehicles"])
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


def can_manage_group_vehicle(
    db: Session,
    vehicle: Vehicle,
    user_id: int,
    permission: str | None = None,
) -> bool:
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
def create_vehicle(payload: VehicleCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Vehicle:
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

    if payload.group_id is None:
        # Senza gruppo, il veicolo resta privato e appartiene al creatore.
        vehicle = Vehicle(
            brand=payload.brand,
            model=payload.model,
            license_plate=payload.license_plate,
            vehicle_type=v_type,
            notes=payload.notes,
            owner_id=current_user.id,
            latitude=payload.latitude,
            longitude=payload.longitude,
            location_name=payload.location_name,
            location_updated_at=(
                datetime.utcnow()
                if payload.latitude is not None and payload.longitude is not None
                else None
            ),
        )
    else:
        group = db.get(Group, payload.group_id)
        if group is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gruppo non trovato.")

        membership = get_group_membership(db, group.id, current_user.id)
        if membership is None or (
            membership.role != GroupRole.ADMIN and not membership.can_add_vehicle
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Non hai il permesso di aggiungere veicoli in questo gruppo.",
            )

        # I veicoli condivisi sono di proprietà del gruppo, non del singolo creatore.
        vehicle = Vehicle(
            brand=payload.brand,
            model=payload.model,
            license_plate=payload.license_plate,
            vehicle_type=v_type,
            notes=payload.notes,
            group_id=group.id,
            latitude=payload.latitude,
            longitude=payload.longitude,
            location_name=payload.location_name,
            location_updated_at=(
                datetime.utcnow()
                if payload.latitude is not None and payload.longitude is not None
                else None
            ),
        )

    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return vehicle


@router.get("/", response_model=list[VehicleOut])
def list_accessible_vehicles(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[Vehicle]:
    """Elenca veicoli personali e quelli dei gruppi dell'utente.

    Risponde con 200, anche con lista vuota; richiede JWT valido, altrimenti 401.
    """
    member_group_ids = select(GroupMember.group_id).where(GroupMember.user_id == current_user.id)
    vehicles = db.scalars(
        select(Vehicle)
        .where(
            or_(
                Vehicle.owner_id == current_user.id,
                Vehicle.group_id.in_(member_group_ids),
            )
        )
        .order_by(Vehicle.brand, Vehicle.model)
    ).all()
    return list(vehicles)


@router.get("/{vehicle_id}", response_model=VehicleOut)
def get_vehicle(vehicle_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Vehicle:
    """Restituisce un veicolo a proprietario o membri del suo gruppo.

    Risponde con 200, 403 senza accesso, 404 per ID assente e 401 senza JWT.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    require_vehicle_access(db, vehicle, current_user.id)
    return vehicle


@router.patch("/{vehicle_id}", response_model=VehicleOut)
@router.put("/{vehicle_id}", response_model=VehicleOut)
def update_vehicle(
    vehicle_id: int,
    payload: VehicleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Vehicle:
    """Modifica dati, targa o posizione di un veicolo esistente.

    Risponde con 200; è consentito a proprietario personale o ADMIN del gruppo.
    Restituisce 400 per targa duplicata, 403/404/401 per accesso o ID non validi.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    is_owner = vehicle.owner_id == current_user.id
    updates = payload.model_dump(exclude_unset=True)
    if "group_id" in updates and updates["group_id"] is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Per assegnare un veicolo a un gruppo usa l'endpoint del gruppo.",
        )
    # La rimozione dal gruppo è consentita anche a chi possiede il permesso
    # specifico can_remove_vehicle; le altre modifiche restano riservate a ADMIN.
    is_group_removal = set(updates) == {"group_id"} and updates["group_id"] is None
    can_remove_from_group = can_manage_group_vehicle(
        db, vehicle, current_user.id, permission="can_remove_vehicle"
    )
    can_edit_group_vehicle = can_manage_group_vehicle(db, vehicle, current_user.id)
    if not is_owner and not (is_group_removal and can_remove_from_group) and not can_edit_group_vehicle:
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
    if {"latitude", "longitude", "location_name"}.intersection(updates):
        vehicle.location_updated_at = datetime.utcnow()
    db.commit()
    db.refresh(vehicle)
    return vehicle


@router.delete("/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vehicle(vehicle_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Response:
    """Elimina un veicolo personale o un veicolo di gruppo autorizzato.

    Risponde con 204; è consentito a proprietario, ADMIN o membro con
    `can_remove_vehicle`. Restituisce 403, 404 o 401 negli altri casi.
    """
    vehicle = get_vehicle_or_404(db, vehicle_id)
    is_owner = vehicle.owner_id == current_user.id
    can_remove_from_group = can_manage_group_vehicle(
        db, vehicle, current_user.id, permission="can_remove_vehicle"
    )
    if not is_owner and not can_remove_from_group:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai il permesso di eliminare questo veicolo.",
        )

    db.delete(vehicle)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
