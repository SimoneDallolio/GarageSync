"""Schemi Pydantic per le prenotazioni e la vista calendario."""

from datetime import datetime
from pydantic import BaseModel, field_validator

from app.utils.datetime import normalize_datetime

 
class BookingBase(BaseModel): #classse padre
    """Campi comuni per la definizione e gestione delle prenotazioni."""

    vehicle_id: int
    start_time: datetime
    end_time: datetime
    driver_id: int | None = None
    sync_to_google_calendar: bool = True

    _normalize_start_time = field_validator("start_time")(normalize_datetime)
    _normalize_end_time = field_validator("end_time")(normalize_datetime)


class BookingCreate(BookingBase): #eredita da BokingBase
    """Intervallo e veicolo richiesti per creare una nuova prenotazione. Usato nella POST /bookings."""

    pass


class BookingUpdate(BaseModel):
    """Campi aggiornabili di una prenotazione esistente (tutti opzionali)."""

    vehicle_id: int | None = None
    driver_id: int | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    notes: str | None = None
    sync_to_google_calendar: bool = True

    _normalize_start_time = field_validator("start_time")(normalize_datetime)
    _normalize_end_time = field_validator("end_time")(normalize_datetime)


class BookingOut(BaseModel):
    """Prenotazione arricchita con i dati utili alla visualizzazione calendario. Usata nella GET /bookings."""

    id: int
    vehicle_id: int
    user_id: int
    driver_id: int | None = None
    start_time: datetime
    end_time: datetime
    created_at: datetime
    user_full_name: str | None = None
    driver_full_name: str | None = None
    vehicle_name: str | None = None
    google_event_id: str | None = None
