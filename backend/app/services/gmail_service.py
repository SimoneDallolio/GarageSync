"""Servizio helper per l'invio di notifiche email tramite Gmail API (Google OAuth 2.0)."""

import base64
import json
import logging
from datetime import datetime
from email.message import EmailMessage
from typing import Any

from app.services.google_client import (
    GMAIL_SCOPES,
    get_google_service,
)

logger = logging.getLogger("garagesync.gmail")

try:
    from googleapiclient.errors import HttpError
except (ImportError, ModuleNotFoundError):
    HttpError = Exception


def tokens_have_gmail_scope(tokens_json: str | None) -> bool:
    """Verifica se il JSON dei token contiene lo scope per l'invio via Gmail API."""
    if not tokens_json:
        return False
    try:
        token_info = json.loads(tokens_json)
        scopes = token_info.get("scopes") or []
        if isinstance(scopes, str):
            scopes = scopes.split()
        return any("gmail" in s for s in scopes)
    except Exception:
        return False


def user_has_gmail_permission(user: Any) -> bool:
    """Verifica se l'utente ha token OAuth con autorizzazione esplicita per gmail.send."""
    if not user or not getattr(user, "google_tokens", None):
        return False
    return tokens_have_gmail_scope(user.google_tokens)


def get_gmail_service(tokens_json: str | None) -> tuple[Any, str | None]:
    """Inizializza il client Gmail Resource v1 dalle credenziali OAuth dell'utente."""
    if not tokens_have_gmail_scope(tokens_json):
        logger.warning("Tentativo di invocazione Gmail API con token privi dello scope gmail.send.")
        return None, None

    return get_google_service("gmail", "v1", tokens_json, GMAIL_SCOPES)


def _format_datetime(dt: datetime) -> str:
    """Formatta la data in formato leggibile italiano."""
    return dt.strftime("%d/%m/%Y alle %H:%M")


def build_booking_email(
    recipient: str,
    subject: str,
    body_text: str,
) -> str:
    """Costruisce un messaggio RFC 2822 e lo codifica in base64 URL-safe per Gmail API."""
    message = EmailMessage()
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body_text)

    # Codifica in Base64 URL-Safe come richiesto da messages().send(body={'raw': ...})
    return base64.urlsafe_b64encode(message.as_bytes()).decode("utf-8")


def send_booking_notification_emails(
    tokens_json: str | None,
    recipients: list[str],
    vehicle_name: str,
    license_plate: str,
    user_name: str,
    start_time: datetime,
    end_time: datetime,
    notes: str | None = None,
) -> int:
    """Invia notifiche email ai membri del gruppo all'inserimento di una nuova prenotazione.

    Questa funzione è progettata per essere eseguita in un task asincrono in background (BackgroundTasks).
    Restituisce il numero di email inviate con successo.
    """
    if not recipients:
        logger.info("Nessun destinatario con notifiche email attive per la prenotazione di %s.", vehicle_name)
        return 0

    if not tokens_json:
        logger.warning("Nessun token Google OAuth disponibile per l'invio delle notifiche Gmail.")
        return 0

    service, _ = get_gmail_service(tokens_json)
    if service is None:
        logger.error("Client Gmail non disponibile: impossibile recapitare le notifiche email.")
        return 0

    start_str = _format_datetime(start_time)
    end_str = _format_datetime(end_time)

    subject = f"[GarageSync] Nuova Prenotazione: {vehicle_name} - {start_str}"
    notes_line = f"• Note: {notes}" if notes else "• Note: Nessuna nota inserita"

    body = f"""Ciao,

È stata registrata una nuova prenotazione per un veicolo del tuo gruppo su GarageSync:

• Veicolo: {vehicle_name}
• Targa: {license_plate}
• Prenotato da: {user_name}
• Inizio turno: {start_str}
• Fine turno: {end_str}
{notes_line}

Puoi visualizzare il calendario completo e la posizione del mezzo nell'applicazione:
http://localhost:5173/calendar

--
GarageSync - Gestione Veicoli e Calendario Condiviso
"""

    sent_count = 0
    for recipient in recipients:
        try:
            raw_payload = build_booking_email(
                recipient=recipient,
                subject=subject,
                body_text=body,
            )
            service.users().messages().send(
                userId="me",
                body={"raw": raw_payload},
            ).execute()
            sent_count += 1
            logger.info("Notifica Gmail inviata con successo a %s", recipient)
        except HttpError as exc:
            logger.error("Errore API Gmail nell'invio a %s (HTTP %s): %s", recipient, getattr(exc, "resp", None) and exc.resp.status, exc)
        except Exception as exc:
            logger.error("Errore imprevisto nell'invio email a %s: %s", recipient, exc)

    logger.info(
        "Riepilogo notifiche Gmail: %d/%d email inviate con successo per %s (%s)",
        sent_count,
        len(recipients),
        vehicle_name,
        license_plate,
    )
    return sent_count
