"""Schemi Pydantic per creazione, consultazione e gestione dei gruppi."""

from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.models.domain import GroupRole


class GroupCreate(BaseModel):
    """Dati minimi per creare un gruppo."""

    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        """Evita nomi composti esclusivamente da spazi."""
        normalized = value.strip()
        if not normalized:
            raise ValueError("Il nome del gruppo non può essere vuoto.")
        return normalized


class GroupMemberOut(BaseModel):
    """Membro del gruppo con ruolo e permessi effettivi."""

    user_id: int
    full_name: str
    email: str
    role: str
    can_add_vehicle: bool
    can_remove_vehicle: bool
    notify_on_booking: bool
    joined_at: datetime


class GroupOut(BaseModel):
    """Gruppo e lista dei suoi membri."""

    id: int
    name: str
    invite_code: str
    created_at: datetime
    members: list[GroupMemberOut]


class GroupJoin(BaseModel):
    """Codice di invito usato per entrare in un gruppo esistente."""

    invite_code: str = Field(min_length=6, max_length=64)


class GroupMemberUpdate(BaseModel):
    """Campi che un amministratore può modificare per un membro."""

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
            raise ValueError("Ruolo non valido. Usa ADMIN, MEMBER o VIEWER.")
        return normalized
