"""Endpoint REST per gruppi, inviti, ruoli e permessi dei membri."""

import secrets
import string
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import Group, GroupMember, GroupRole, User, Vehicle
from app.schemas.group import GroupCreate, GroupJoin, GroupMemberOut, GroupMemberUpdate, GroupOut


router = APIRouter(prefix="/groups", tags=["groups"])
INVITE_ALPHABET = string.ascii_uppercase + string.digits
INVITE_CODE_LENGTH = 8


def serialize_member(member: GroupMember) -> GroupMemberOut:
    """Converte l'associazione ORM in una risposta senza dati sensibili dell'utente."""
    return GroupMemberOut(
        user_id=member.user_id,
        full_name=member.user.full_name,
        email=member.user.email,
        role=member.role.value,
        can_add_vehicle=member.can_add_vehicle,
        can_remove_vehicle=member.can_remove_vehicle,
        notify_on_booking=member.notify_on_booking,
        joined_at=member.joined_at,
    )


def serialize_group(group: Group) -> GroupOut:
    """Converte un gruppo e le associazioni già caricate nella risposta API."""
    return GroupOut(
        id=group.id,
        name=group.name,
        invite_code=group.invite_code,
        created_at=group.created_at,
        members=[serialize_member(member) for member in group.member_associations],
    )


def group_query():
    """Query base che carica membri e profili evitando query N+1."""
    return select(Group).options(
        selectinload(Group.member_associations).selectinload(GroupMember.user)
    )


def get_membership_or_403(db: Session, group_id: int, user_id: int) -> GroupMember:
    """Verifica che l'utente appartenga al gruppo richiesto."""
    membership = db.get(GroupMember, {"group_id": group_id, "user_id": user_id})
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non sei membro di questo gruppo.",
        )
    return membership


def require_group_admin(db: Session, group_id: int, user_id: int) -> GroupMember:
    """Verifica l'appartenenza e il ruolo ADMIN per operazioni di gestione."""
    membership = get_membership_or_403(db, group_id, user_id)
    if membership.role != GroupRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo un amministratore del gruppo può eseguire questa operazione.",
        )
    return membership


def generate_invite_code(db: Session) -> str:
    """Genera un codice casuale non ancora assegnato a un gruppo."""
    for _ in range(20):
        code = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_CODE_LENGTH))
        exists = db.scalar(select(Group.id).where(Group.invite_code == code))
        if exists is None:
            return code
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Impossibile generare un codice di invito univoco. Riprova.",
    )


@router.post("/{group_id}/vehicles/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT)
def assign_personal_vehicle_to_group(
    group_id: int,
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Associa un veicolo personale dell'utente al gruppo indicato.

    Risponde con 204. Richiede ADMIN o `can_add_vehicle` nel gruppo e accetta
    soltanto veicoli personali appartenenti all'utente corrente; 403/404 negli
    altri casi. La proprietà resta all'utente: viene aggiunto solo `group_id`.
    """
    group = db.get(Group, group_id)
    if group is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gruppo non trovato.")

    membership = get_membership_or_403(db, group_id, current_user.id)
    if membership.role != GroupRole.ADMIN and not membership.can_add_vehicle:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai il permesso di aggiungere veicoli in questo gruppo.",
        )

    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Veicolo non trovato.")
    if vehicle.owner_id != current_user.id or vehicle.group_id is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Puoi aggiungere solo i tuoi veicoli personali non ancora assegnati a un gruppo.",
        )

    vehicle.group_id = group.id
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{group_id}/vehicles/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_vehicle_from_group(
    group_id: int,
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Disassocia un veicolo dal gruppo senza cancellare il relativo record.

    Risponde con 204; richiede ADMIN o `can_remove_vehicle`. Il veicolo viene
    conservato e `group_id` viene impostato a ``None``.
    """
    membership = get_membership_or_403(db, group_id, current_user.id)
    if membership.role != GroupRole.ADMIN and not membership.can_remove_vehicle:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai il permesso di rimuovere veicoli da questo gruppo.",
        )

    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None or vehicle.group_id != group_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Veicolo non trovato nel gruppo.")

    vehicle.group_id = None
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/", response_model=GroupOut, status_code=status.HTTP_201_CREATED)
def create_group(payload: GroupCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> GroupOut:
    """Crea un gruppo e rende ADMIN il creatore con tutti i permessi.

    Risponde con 201 e il codice invito; 401 senza JWT e 422 per nome non
    valido. Richiede utente autenticato.
    """
    group = Group(name=payload.name, invite_code=generate_invite_code(db))
    group.member_associations.append(
        GroupMember(
            user_id=current_user.id,
            role=GroupRole.ADMIN,
            can_add_vehicle=True,
            can_remove_vehicle=True,
            notify_on_booking=True,
        )
    )
    db.add(group)
    db.commit()

    # Ricarica le relazioni richieste dalla risposta dopo l'assegnazione dell'ID.
    created_group = db.scalar(group_query().where(Group.id == group.id))
    return serialize_group(created_group)


@router.get("/", response_model=list[GroupOut])
def list_my_groups(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[GroupOut]:
    """Elenca i gruppi di cui l'utente autenticato è membro.

    Risponde con 200, anche con lista vuota; 401 senza una sessione valida.
    """
    groups = db.scalars(
        group_query()
        .join(GroupMember)
        .where(GroupMember.user_id == current_user.id)
        .order_by(Group.created_at.desc())
    ).all()
    return [serialize_group(group) for group in groups]


@router.post("/join", response_model=GroupOut)
def join_group(payload: GroupJoin, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> GroupOut:
    """Aggiunge l'utente al gruppo identificato dal codice di invito.

    Risponde con 200; 400 se è già membro, 404 per codice inesistente e 401
    senza JWT. I nuovi membri ricevono i permessi predefiniti.
    """
    invite_code = payload.invite_code.strip().upper()
    group = db.scalar(group_query().where(Group.invite_code == invite_code))
    if group is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Codice invito non valido.")

    if db.get(GroupMember, {"group_id": group.id, "user_id": current_user.id}):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sei già membro di questo gruppo.",
        )

    db.add(
        GroupMember(
            group_id=group.id,
            user_id=current_user.id,
            role=GroupRole.MEMBER,
            can_add_vehicle=False,
            can_remove_vehicle=False,
            notify_on_booking=True,
        )
    )
    db.commit()
    joined_group = db.scalar(group_query().where(Group.id == group.id))
    return serialize_group(joined_group)


@router.get("/{group_id}", response_model=GroupOut)
def get_group(group_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> GroupOut:
    """Restituisce dettagli e membri di un gruppo accessibile.

    Risponde con 200 per i membri, 403 per utenti esterni, 404 se il gruppo non
    esiste e 401 senza sessione valida.
    """
    get_membership_or_403(db, group_id, current_user.id)
    group = db.scalar(group_query().where(Group.id == group_id))
    if group is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gruppo non trovato.")
    return serialize_group(group)


@router.patch("/{group_id}/members/{user_id}", response_model=GroupMemberOut)
def update_group_member(
    group_id: int,
    user_id: int,
    payload: GroupMemberUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GroupMemberOut:
    """Aggiorna ruolo e permessi granulari di un membro del gruppo.

    Risponde con 200; solo ADMIN può operare, quindi restituisce 403 per altri
    membri, 404 se il membro non esiste e 401 senza JWT.
    """
    require_group_admin(db, group_id, current_user.id)
    member = db.get(GroupMember, {"group_id": group_id, "user_id": user_id})
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membro non trovato.")

    updates = payload.model_dump(exclude_unset=True)
    if "role" in updates:
        member.role = GroupRole(updates.pop("role"))
    for field, value in updates.items():
        setattr(member, field, value)

    db.commit()
    db.refresh(member, attribute_names=["user"])
    return serialize_member(member)


@router.delete("/{group_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_group_member(
    group_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Rimuove un membro o registra l'abbandono volontario dal gruppo.

    Risponde con 204; richiede ADMIN per rimuovere altri utenti, mentre ciascun
    membro può rimuovere sé stesso. Restituisce 403/404/401 nei casi non validi.
    """
    is_self_removal = user_id == current_user.id
    if not is_self_removal:
        require_group_admin(db, group_id, current_user.id)
    else:
        get_membership_or_403(db, group_id, current_user.id)

    member = db.get(GroupMember, {"group_id": group_id, "user_id": user_id})
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membro non trovato.")

    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_group(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Elimina completamente un gruppo.

    Richiede autenticazione e ruolo ADMIN nel gruppo indicato.
    Disassocia tutti i veicoli collegati (impostando vehicle.group_id a None)
    in modo da preservare i veicoli personali e il rispettivo proprietario.
    Rimuove infine i membri associati e il gruppo stesso.
    """
    require_group_admin(db, group_id, current_user.id)

    group = db.get(Group, group_id)
    if group is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Gruppo non trovato.",
        )

    # Disassocia i veicoli associati al gruppo preservando i record veicolo e il proprietario
    vehicles = db.scalars(select(Vehicle).where(Vehicle.group_id == group_id)).all()
    for v in vehicles:
        v.group_id = None
    db.commit()

    # Rimuovi il gruppo (i GroupMember associati vengono rimossi a cascata)
    db.delete(group)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

