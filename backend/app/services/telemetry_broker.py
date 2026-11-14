"""Broker in memoria per la gestione delle connessioni SSE e trasmissione della telemetria."""

import asyncio
import json
import logging
from typing import Any

logger = logging.getLogger("garagesync.telemetry")


class TelemetryBroker:
    """Gestisce iscrizioni e pubblicazioni broadcast per ciascun vehicle_id."""

    def __init__(self) -> None:
        self._subscribers: dict[int, set[asyncio.Queue]] = {}
        self._lock = asyncio.Lock()

    async def subscribe(self, vehicle_id: int) -> asyncio.Queue:
        """Iscrive un client (coda) alla ricezione degli eventi per vehicle_id."""
        queue: asyncio.Queue = asyncio.Queue()
        async with self._lock:
            if vehicle_id not in self._subscribers:
                self._subscribers[vehicle_id] = set()
            self._subscribers[vehicle_id].add(queue)
            count = len(self._subscribers[vehicle_id])
        logger.debug("Sottoscrizione SSE veicolo %s (totale listener: %s)", vehicle_id, count)
        return queue

    async def unsubscribe(self, vehicle_id: int, queue: asyncio.Queue) -> None:
        """Rimuove la coda dal set di listener del veicolo."""
        async with self._lock:
            if vehicle_id in self._subscribers:
                self._subscribers[vehicle_id].discard(queue)
                if not self._subscribers[vehicle_id]:
                    del self._subscribers[vehicle_id]
        logger.debug("Disconnessione SSE veicolo %s", vehicle_id)

    async def publish(self, vehicle_id: int, data: dict[str, Any]) -> None:
        """Invia un messaggio JSON serializzato a tutte le code in ascolto per vehicle_id."""
        async with self._lock:
            listeners = list(self._subscribers.get(vehicle_id, set()))
        if not listeners:
            return

        payload_str = json.dumps(data)
        for queue in listeners:
            try:
                queue.put_nowait(payload_str)
            except asyncio.QueueFull:
                logger.warning("Coda piena per il listener del veicolo %s", vehicle_id)


# Istanza singleton del broker
telemetry_broker = TelemetryBroker()
