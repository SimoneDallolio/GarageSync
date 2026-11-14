"""Schemi Pydantic per creazione, consultazione e gestione dei gruppi."""

from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.domain import GroupRole


class GroupCreate(BaseModel):
    """Dati minimi per creare un gruppo. Usato nella POST /groups."""

    name: str = Field(min_length=1, max_length=120)

    @field_validator("name") #pulisce ed esamina il valore del campo usandi normalize_name
    @classmethod 
    def normalize_name(cls, value: str) -> str:
        """Evita nomi composti esclusivamente da spazi."""
        normalized = value.strip()
        if not normalized:
            raise ValueError("Il nome del gruppo non può essere vuoto.")
        return normalized


class GroupMemberOut(BaseModel):
    """Membro del gruppo con ruolo e permessi effettivi. Usato nella GET /groups/{group_id}."""

    user_id: int
    full_name: str
    email: str
    role: str
    can_add_vehicle: bool
    can_remove_vehicle: bool
    notify_on_booking: bool
    joined_at: datetime


class GroupOut(BaseModel):
    """Gruppo e lista dei suoi membri. Usato nella GET /groups/{group_id}."""

    id: int
    name: str
    invite_code: str
    created_at: datetime
    members: list[GroupMemberOut]


class GroupJoin(BaseModel):
    """Codice di invito usato per entrare in un gruppo esistente. Usato nella POST /groups/join."""

    invite_code: str = Field(min_length=6, max_length=64)


class GroupMemberCreate(BaseModel):
    """Payload per aggiungere un utente esistente o crearne uno nuovo nel gruppo (solo ADMIN)."""

    email: EmailStr
    role: str = "MEMBER"
    create_new_account: bool = False
    first_name: str | None = None
    last_name: str | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()

    @field_validator("role")
    @classmethod
    def validate_role(cls, value: str) -> str:
        normalized = value.strip().upper()
        if normalized not in ("MEMBER", "DRIVER"):
            raise ValueError("Ruolo non valido per l'aggiunta. Usa MEMBER o DRIVER.")
        return normalized


class GroupMemberAddResponse(BaseModel):
    """Risposta all'aggiunta di un membro con eventuale password provvisoria."""

    member: GroupMemberOut
    temporary_password: str | None = None
    account_created: bool = False


class AvailableDriverOut(BaseModel):
    """Dati di un autista con disponibilità temporale."""

    user_id: int
    full_name: str
    email: str
    is_available: bool = True
    busy_reason: str | None = None


class GroupMemberUpdate(BaseModel):
    """Campi che un amministratore può modificare per un membro. Usato nella PATCH /groups/{group_id}/members/{user_id}."""

    role: str | None = None
    can_add_vehicle: bool | None = None
    can_remove_vehicle: bool | None = None
    notify_on_booking: bool | None = None

    @field_validator("role")
    @classmethod
    def validate_role(cls, value: str | None) -> str | None:
        """Accetta i ruoli previsti, indipendentemente da maiuscole/minuscole."""
        if value is None:
            return value
        normalized = value.upper()
        if normalized not in GroupRole.__members__:
            raise ValueError("Ruolo non valido. Usa ADMIN, MEMBER o DRIVER.")
        return normalized
