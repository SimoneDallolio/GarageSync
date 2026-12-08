"""Endpoint per l'ingestione della telemetria da dispositivi GPS e streaming SSE."""

import asyncio
import logging
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.domain import User, Vehicle
from app.schemas.telemetry import TelemetryIngestPayload
from app.services.telemetry_broker import telemetry_broker
from app.utils.datetime import utc_now

logger = logging.getLogger("garagesync.telemetry")

router = APIRouter(tags=["telemetry"])


@router.post("/telemetry", status_code=status.HTTP_200_OK)
async def ingest_telemetry(payload: TelemetryIngestPayload, x_device_key: str | None = Header(default=None, alias="X-Device-Key"), db: Session = Depends(get_db)) -> dict:
    """Riceve le coordinate GPS dal dispositivo/tracker remoto previa autenticazione X-Device-Key."""
    if not x_device_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Header X-Device-Key mancante.",
        )

    vehicle = db.scalar(select(Vehicle).where(Vehicle.device_uid == payload.device_uid))
    if vehicle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Nessun veicolo associato al dispositivo '{payload.device_uid}'.",
        )

    if not vehicle.device_api_key or vehicle.device_api_key != x_device_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Chiave dispositivo non valida.",
        )

    now = utc_now()
    vehicle.latitude = payload.latitude
    vehicle.longitude = payload.longitude
    vehicle.location_updated_at = now
    db.commit()
    db.refresh(vehicle)

    # Dati da inviare tramite il broker SSE
    event_data = {
        "vehicle_id": vehicle.id,
        "device_uid": vehicle.device_uid,
        "latitude": vehicle.latitude,
        "longitude": vehicle.longitude,
        "location_name": vehicle.location_name,
        "location_updated_at": now.isoformat(),
    }
    await telemetry_broker.publish(vehicle.id, event_data)

    return {"status": "ok", "vehicle_id": vehicle.id}


@router.get("/vehicles/{vehicle_id}/telemetry/stream")
async def stream_vehicle_telemetry( vehicle_id: int, request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> StreamingResponse:
    """Restituisce uno stream Server-Sent Events (SSE) con gli aggiornamenti GPS del veicolo."""
    from app.api.endpoints.vehicles import get_vehicle_or_404, require_vehicle_access

    vehicle = get_vehicle_or_404(db, vehicle_id)
    require_vehicle_access(db, vehicle, current_user.id)

    queue = await telemetry_broker.subscribe(vehicle_id)

    async def event_generator() -> AsyncIterator[str]:
        try:
            while True:
                # Se il client ha chiuso la connessione, termina il generatore
                if await request.is_disconnected():
                    break

                try:
                    # Attende un messaggio per un massimo di 15 secondi (keep-alive ping)
                    message = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"data: {message}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally: # Rimuove la coda dal broker quando il client si disconnette, es. chiusura della connessione o timeout
            await telemetry_broker.unsubscribe(vehicle_id, queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
