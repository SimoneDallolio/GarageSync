"""Schemi Pydantic per le prenotazioni e la vista calendario."""

from datetime import datetime, timezone

from pydantic import BaseModel, field_validator


def normalize_datetime(value: datetime) -> datetime:
    """Conserva tutte le date nel DB come UTC senza fuso orario implicito."""
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


class BookingCreate(BaseModel):
    """Intervallo e veicolo richiesti per creare una prenotazione."""

    vehicle_id: int
    start_time: datetime
    end_time: datetime
    sync_to_google_calendar: bool = True

    _normalize_start_time = field_validator("start_time")(normalize_datetime)
    _normalize_end_time = field_validator("end_time")(normalize_datetime)


class BookingOut(BaseModel):
    """Prenotazione arricchita con i dati utili alla visualizzazione calendario."""

    id: int
    vehicle_id: int
    user_id: int
    start_time: datetime
    end_time: datetime
    created_at: datetime
    user_full_name: str | None = None
    vehicle_name: str | None = None
    google_event_id: str | None = None
