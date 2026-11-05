"""Schemi Pydantic per validare le richieste e risposte dei veicoli."""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, field_validator


class VehicleType(str, Enum):
    """Valori ammessi per la tipologia di veicolo."""

    AUTO = "auto"
    FURGONE = "furgone"
    BICICLO = "biciclo"


def normalize_license_plate(value: str | None) -> str | None:
    """Normalizza una targa per rendere affidabile il controllo di unicità."""
    if value is None:
        return None
    normalized = value.strip().upper().replace(" ", "")
    if not normalized:
        raise ValueError("La targa non può essere vuota.")
    return normalized


class VehicleCreate(BaseModel):
    """Dati richiesti per registrare un veicolo personale o di gruppo."""

    brand: str = Field(min_length=1, max_length=100)
    model: str = Field(min_length=1, max_length=120)
    license_plate: str = Field(min_length=1, max_length=20)
    vehicle_type: VehicleType = VehicleType.AUTO
    notes: str | None = None
    group_id: int | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_name: str | None = Field(default=None, max_length=255)

    _normalize_license_plate = field_validator("license_plate")(normalize_license_plate)


class VehicleUpdate(BaseModel):
    """Campi aggiornabili di un veicolo; tutti sono opzionali."""

    brand: str | None = Field(default=None, min_length=1, max_length=100)
    model: str | None = Field(default=None, min_length=1, max_length=120)
    license_plate: str | None = Field(default=None, min_length=1, max_length=20)
    vehicle_type: VehicleType | None = None
    notes: str | None = None
    # `None` disassocia il veicolo dal gruppo, mantenendo il proprietario.
    group_id: int | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_name: str | None = Field(default=None, max_length=255)

    _normalize_license_plate = field_validator("license_plate")(normalize_license_plate)


class VehicleOut(BaseModel):
    """Dati pubblici di un veicolo, senza informazioni riservate aggiuntive."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    brand: str
    model: str
    license_plate: str
    vehicle_type: str = "auto"
    notes: str | None
    owner_id: int | None
    group_id: int | None
    latitude: float | None
    longitude: float | None
    location_name: str | None
    location_updated_at: datetime | None


VehicleRead = VehicleOut
