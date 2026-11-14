"""Schemi Pydantic per l'ingestione e lo streaming della telemetria GPS."""

from datetime import datetime
from pydantic import BaseModel, Field


class TelemetryIngestPayload(BaseModel):
    """Payload inviato dal dispositivo / tracker GPS."""

    device_uid: str = Field(min_length=1, max_length=100)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class TelemetryEventData(BaseModel):
    """Dati inviati ai client SSE per aggiornare la posizione del veicolo."""

    vehicle_id: int
    device_uid: str
    latitude: float
    longitude: float
    location_name: str | None = None
    location_updated_at: datetime
