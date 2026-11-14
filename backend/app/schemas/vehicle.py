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
    normalized = value.strip().upper().replace(" ", "") #targa maiuscola senza spazi
    if not normalized:
        raise ValueError("La targa non può essere vuota.")
    return normalized


class VehicleCreate(BaseModel):
    """Dati richiesti per registrare un veicolo personale o di gruppo. Usanto nella POST /vehicles."""

    brand: str = Field(min_length=1, max_length=100)
    model: str = Field(min_length=1, max_length=120)
    license_plate: str = Field(min_length=1, max_length=20)
    vehicle_type: VehicleType = VehicleType.AUTO #deve essere uno dei valori definiti in VehicleType
    notes: str | None = None
    fuel_type: str | None = None
    next_revision_date: datetime | None = None
    tire_type: str | None = None
    permissions: list[str] | None = None
    group_id: int | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90) #controlla cooordinnate geografiche valide
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_name: str | None = Field(default=None, max_length=255)
    device_uid: str | None = Field(default=None, max_length=100)

    _normalize_license_plate = field_validator("license_plate")(normalize_license_plate) # Normalizza la targa


class VehicleUpdate(BaseModel):
    """Campi aggiornabili di un veicolo; tutti sono opzionali. Usato nella PATCH /vehicles/{vehicle_id}."""

    brand: str | None = Field(default=None, min_length=1, max_length=100)
    model: str | None = Field(default=None, min_length=1, max_length=120)
    license_plate: str | None = Field(default=None, min_length=1, max_length=20)
    vehicle_type: VehicleType | None = None
    notes: str | None = None
    fuel_type: str | None = None
    next_revision_date: datetime | None = None
    tire_type: str | None = None
    permissions: list[str] | None = None
    # `None` disassocia il veicolo dal gruppo, mantenendo il proprietario.
    group_id: int | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_name: str | None = Field(default=None, max_length=255)
    device_uid: str | None = Field(default=None, max_length=100)

    _normalize_license_plate = field_validator("license_plate")(normalize_license_plate)


class CurrentBookingInfo(BaseModel):
    """Informazioni sulla prenotazione attualmente attiva per un veicolo. """

    user_id: int
    user_name: str
    start_time: datetime
    end_time: datetime


class VehicleOut(BaseModel):
    """Dati pubblici di un veicolo, con stato di disponibilità globale e prenotazione corrente.
    calcola i campi dinamici is_available, current_booking e booked_by_me in base alle prenotazioni attive e all'utente autenticato."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    brand: str
    model: str
    license_plate: str
    vehicle_type: str = "auto"
    notes: str | None = None
    fuel_type: str | None = None
    next_revision_date: datetime | None = None
    tire_type: str | None = None
    permissions: list[str] | None = None
    owner_id: int | None = None
    group_id: int | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_name: str | None = None
    location_updated_at: datetime | None = None
    device_uid: str | None = None
    device_api_key: str | None = None
    
    #Stato di disponibilità del veicolo
    is_available: bool = True
    current_booking: CurrentBookingInfo | None = None
    booked_by_me: bool = False


VehicleRead = VehicleOut
