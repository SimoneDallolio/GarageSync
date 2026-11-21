"""Utility per confrontare timestamp salvati come UTC senza fuso orario."""

from datetime import datetime, timezone


def utc_now() -> datetime:
    """Restituisce l'istante corrente come datetime UTC naive per il database."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize_datetime(value: datetime) -> datetime:
    """Normalizza un timestamp in UTC naive, assumendo UTC per i valori naive."""
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def is_booking_active(start: datetime,end: datetime,*,now: datetime | None = None) -> bool: # il * indica che tutti gli argomenti successivi devono essere passati come keyword arguments
    """Indica se una prenotazione include l'istante indicato o quello corrente."""
    current_time = normalize_datetime(now) if now is not None else utc_now()
    return normalize_datetime(start) <= current_time <= normalize_datetime(end) # controlla se il timestamp corrente è compreso tra start e end, normalizzando entrambi in UTC naive
