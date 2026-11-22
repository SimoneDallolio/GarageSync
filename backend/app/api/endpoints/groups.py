"""Endpoint REST per gruppi, inviti, ruoli e permessi dei membri."""

import secrets
import string
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import (
    require_group_admin,
    require_group_membership,
    sync_user_can_create_groups_on_role_change,
)
from app.core.security import get_current_user, hash_password
from app.db.session import get_db
from app.models.domain import Booking, Group, GroupMember, GroupRole, User, Vehicle
from app.schemas.group import (
    AvailableDriverOut,
    GroupCreate,
    GroupJoin,
    GroupMemberAddResponse,
    GroupMemberCreate,
    GroupMemberOut,
    GroupMemberUpdate,
    GroupOut,
)


router = APIRouter(prefix="/groups", tags=["groups"])
INVITE_ALPHABET = string.ascii_uppercase + string.digits
INVITE_CODE_LENGTH = 8


def generate_temporary_password(length: int = 10) -> str:
    """Genera una password alfanumerica sicura con almeno un maiuscolo, un minuscolo e un numero. usato per creare nuovi account utente con password provvisoria."""
    if length < 3:
        raise ValueError("La lunghezza minima per la password è 3.")
    chars = [
        secrets.choice(string.ascii_uppercase),
        secrets.choice(string.ascii_lowercase),
        secrets.choice(string.digits),
    ]
    all_chars = string.ascii_letters + string.digits
    chars += [secrets.choice(all_chars) for _ in range(length - 3)]
    # Mescola i caratteri in modo crittograficamente sicuro
    shuffled = []
    pool = list(chars)
    while pool:
        idx = secrets.randbelow(len(pool))
        shuffled.append(pool.pop(idx))
    return "".join(shuffled)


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
    return require_group_membership(db, group_id, user_id)


def generate_invite_code(db: Session) -> str:
    """Genera un codice casuale non ancora assegnato a un gruppo. usato per la creazione di nuovi gruppi."""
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
def assign_personal_vehicle_to_group(group_id: int,vehicle_id: int,db: Session = Depends(get_db),current_user: User = Depends(get_current_user)) -> Response:
    """Associa un veicolo personale dell'utente al gruppo indicato.

    Risponde con 204. Richiede ADMIN o `can_add_vehicle` nel gruppo e accetta
    soltanto veicoli personali appartenenti all'utente corrente; 403/404 negli
    altri casi. La proprietà resta all'utente: viene aggiunto solo `group_id`.
    """
    group = db.get(Group, group_id)
    if group is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gruppo non trovato.")

    membership = get_membership_or_403(db, group_id, current_user.id)
    if membership.role != GroupRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo l'amministratore del gruppo può associare veicoli al gruppo.",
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
def remove_vehicle_from_group(group_id: int,vehicle_id: int,db: Session = Depends(get_db),current_user: User = Depends(get_current_user)) -> Response:
    """Disassocia un veicolo dal gruppo senza cancellare il relativo record.

    Risponde con 204; richiede ADMIN o `can_remove_vehicle`. Il veicolo viene
    conservato e `group_id` viene impostato a ``None``.
    """
    membership = get_membership_or_403(db, group_id, current_user.id)
    if membership.role != GroupRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo l'amministratore del gruppo può rimuovere veicoli dal gruppo.",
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

    Risponde con 201 e il codice invito; 403 se l'utente non è abilitato a creare gruppi (es. DRIVER);
    401 senza JWT e 422 per nome non valido. Richiede utente autenticato.
    """
    if not getattr(current_user, "can_create_groups", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Gli account autista non sono abilitati alla creazione di nuovi gruppi.",
        )

    group = Group(name=payload.name, invite_code=generate_invite_code(db)) # crea il gruppo con codice invito univoco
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

    # Determina il ruolo di default nel gruppo a seconda dei permessi dell'utente
    join_role = GroupRole.DRIVER if not getattr(current_user, "can_create_groups", True) else GroupRole.MEMBER

    db.add(
        GroupMember(
            group_id=group.id,
            user_id=current_user.id,
            role=join_role,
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
    get_membership_or_403(db, group_id, current_user.id) #controllo di appartenenza al gruppo
    group = db.scalar(group_query().where(Group.id == group_id)) # recupera il gruppo
    if group is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gruppo non trovato.")
    return serialize_group(group)


@router.get("/{group_id}/available-drivers", response_model=list[AvailableDriverOut])
def get_available_drivers(group_id: int,start_time: str | None = None,end_time: str | None = None,exclude_booking_id: int | None = None,db: Session = Depends(get_db),current_user: User = Depends(get_current_user)) -> list[AvailableDriverOut]:
    """Restituisce esclusivamente gli utenti con ruolo DRIVER del gruppo con indicazione di disponibilità.

    Se start_time ed end_time sono forniti, verifica cross-gruppo se l'autista ha già altri turni assegnati.
    exclude_booking_id permette di escludere la prenotazione in fase di modifica.
    """
    get_membership_or_403(db, group_id, current_user.id)

    # Membri con ruolo DRIVER del gruppo
    driver_members = db.scalars(
        select(GroupMember)
        .options(selectinload(GroupMember.user)) # carica i dati dell'utente associato per evitare query N+1
        .where(
            GroupMember.group_id == group_id,
            GroupMember.role == GroupRole.DRIVER,
        )
    ).all()

    if not driver_members:
        return []

    parsed_start = None
    parsed_end = None
    if start_time and end_time:
        try:
            from app.schemas.booking import normalize_datetime
            from datetime import datetime
            parsed_start = normalize_datetime(datetime.fromisoformat(start_time.replace("Z", "+00:00")))
            parsed_end = normalize_datetime(datetime.fromisoformat(end_time.replace("Z", "+00:00")))
        except Exception:
            parsed_start = None
            parsed_end = None

    results = []
    driver_ids = [m.user_id for m in driver_members]

    # Trova eventuali prenotazioni in conflitto cross-gruppo
    busy_driver_ids = set()
    if parsed_start and parsed_end and parsed_end > parsed_start:
        conflict_stmt = select(Booking.driver_id).where( #ricerca autisti occupati in altri turni
            Booking.driver_id.in_(driver_ids),
            parsed_start < Booking.end_time,
            parsed_end > Booking.start_time,
            Booking.id != exclude_booking_id if exclude_booking_id is not None else True,
        )
        busy_driver_ids = set(db.scalars(conflict_stmt).all())

    for m in driver_members: #scorre tutti gli autisti e crea un oggetto AvailableDriverOut con lo stato di disponibilità
        u = m.user
        if not u:
            continue
        is_avail = u.id not in busy_driver_ids
        results.append(
            AvailableDriverOut(
                user_id=u.id,
                full_name=u.full_name,
                email=u.email,
                is_available=is_avail,
                busy_reason=None if is_avail else "Già occupato in un altro turno in questo orario",
            )
        )

    return results


@router.post("/{group_id}/members", response_model=GroupMemberAddResponse, status_code=status.HTTP_201_CREATED)
def add_group_member(group_id: int,payload: GroupMemberCreate,db: Session = Depends(get_db),current_user: User = Depends(get_current_user)) -> GroupMemberAddResponse:
    """Aggiunge un utente esistente al gruppo oppure ne crea uno nuovo con password provvisoria.

    Riservato esclusivamente all'ADMIN del gruppo. Nessuna email viene inviata.
    """
    require_group_admin(db, group_id, current_user.id)

    target_role = GroupRole(payload.role)
    email_clean = payload.email.strip().lower()

    if not payload.create_new_account:
        # 1. Ricerca utente esistente
        user = db.scalar(select(User).where(User.email == email_clean))
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "USER_NOT_FOUND", "detail": "Nessun utente registrato con questa email"},
            )

        # Verifica se è già membro del gruppo
        existing_membership = db.get(GroupMember, {"group_id": group_id, "user_id": user.id})
        if existing_membership is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Questo utente è già membro del gruppo.",
            )

        new_member = GroupMember( # crea una nuova associazione al gruppo per l'utente esistente
            group_id=group_id,
            user_id=user.id,
            role=target_role,
            can_add_vehicle=(target_role == GroupRole.MEMBER), # true se l'admin lo fa entrare come member
            can_remove_vehicle=False,
            notify_on_booking=True,
        )
        db.add(new_member)
        db.commit()
        db.refresh(new_member, attribute_names=["user"])

        return GroupMemberAddResponse(
            member=serialize_member(new_member),
            temporary_password=None,
            account_created=False,
        )

    # 2. Creazione nuovo utente
    first_name = (payload.first_name or "").strip()
    last_name = (payload.last_name or "").strip()
    if not first_name or not last_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Nome e cognome sono obbligatori per creare un nuovo account.",
        )

    user_exists = db.scalar(select(User).where(User.email == email_clean))
    if user_exists is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Un account con questa email esiste già nel sistema.",
        )

    temp_password = generate_temporary_password(10)
    full_name = f"{first_name} {last_name}".strip()

    new_user = User(
        email=email_clean,
        hashed_password=hash_password(temp_password),
        full_name=full_name,
        can_create_groups=(target_role != GroupRole.DRIVER),
    )
    db.add(new_user)
    db.flush() #invia INSERT senza fare commit per ottenere l'ID dell'utente appena creato

    new_member = GroupMember(
        group_id=group_id,
        user_id=new_user.id,
        role=target_role,
        can_add_vehicle=(target_role == GroupRole.MEMBER),
        can_remove_vehicle=False,
        notify_on_booking=True,
    )
    db.add(new_member)
    db.commit()
    db.refresh(new_member, attribute_names=["user"])

    return GroupMemberAddResponse(
        member=serialize_member(new_member),
        temporary_password=temp_password,
        account_created=True,
    )


@router.patch("/{group_id}/members/{user_id}", response_model=GroupMemberOut)
def update_group_member(group_id: int,user_id: int,payload: GroupMemberUpdate,db: Session = Depends(get_db),current_user: User = Depends(get_current_user)) -> GroupMemberOut:
    """Aggiorna ruolo e permessi granulari di un membro del gruppo.

    Risponde con 200; solo ADMIN può operare, quindi restituisce 403 per altri
    membri, 404 se il membro non esiste e 401 senza JWT.
    Sincronizza dinamicamente anche il flag globale user.can_create_groups.
    """
    require_group_admin(db, group_id, current_user.id)
    member = db.get(GroupMember, {"group_id": group_id, "user_id": user_id})
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membro non trovato.")

    updates = payload.model_dump(exclude_unset=True) # esclude i campi non forniti nella richiesta
    if "role" in updates:
        new_role = GroupRole(updates.pop("role"))
        member.role = new_role 
        sync_user_can_create_groups_on_role_change(db, user_id, new_role, group_id) # aggiorna dinamicamente user.can_create_groups al variare del ruolo in un gruppo

    for field, value in updates.items():
        setattr(member, field, value) # aggiorna i permessi granulari del membro

    db.commit()
    db.refresh(member, attribute_names=["user"])
    return serialize_member(member)


@router.delete("/{group_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_group_member(group_id: int,user_id: int,db: Session = Depends(get_db),current_user: User = Depends(get_current_user)) -> Response:
    """Rimuove un membro o registra l'abbandono volontario dal gruppo.

    Risponde con 204; richiede ADMIN per rimuovere altri utenti, mentre ciascun
    membro può rimuovere sé stesso. Restituisce 403/404/401 nei casi non validi.
    """
    is_self_removal = user_id == current_user.id
    if not is_self_removal:
        require_group_admin(db, group_id, current_user.id)
    else:
        # Se l'utente sta cercando di rimuovere sé stesso, verifica la sua partecipazione al gruppo
        get_membership_or_403(db, group_id, current_user.id)

    member = db.get(GroupMember, {"group_id": group_id, "user_id": user_id})
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membro non trovato.")

    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_group(group_id: int,db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Response:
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

