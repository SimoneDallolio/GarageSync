"""Servizio helper per l'invio di notifiche email tramite Gmail API (Google OAuth 2.0)."""

import base64
import json
import logging
from datetime import datetime
from email.message import EmailMessage
from typing import Any

from app.core.config import settings

logger = logging.getLogger("garagesync.gmail")

try:
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    from googleapiclient.errors import HttpError
    GOOGLE_PACKAGES_AVAILABLE = True
except (ImportError, ModuleNotFoundError) as exc:
    logger.warning("SDK Google non installato o incompleto per Gmail: %s", exc)
    Request = None
    Credentials = None
    build = None
    HttpError = Exception
    GOOGLE_PACKAGES_AVAILABLE = False

GMAIL_SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/gmail.send",
]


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
    """Inizializza il client Gmail Resource v1 dalle credenziali OAuth dell'utente.

    Restituisce una tupla `(service, updated_tokens_json)`. Se il token è stato rinfrescato,
    `updated_tokens_json` conterrà la stringa serializzata da salvare su DB.
    """
    if not tokens_json or not GOOGLE_PACKAGES_AVAILABLE or Credentials is None or build is None:
        return None, None

    if not tokens_have_gmail_scope(tokens_json):
        logger.warning("Tentativo di invocazione Gmail API con token privi dello scope gmail.send.")
        return None, None

    try:
        token_info = json.loads(tokens_json)
        credentials = Credentials(
            token=token_info.get("token"),
            refresh_token=token_info.get("refresh_token"),
            token_uri=token_info.get("token_uri", "https://oauth2.googleapis.com/token"),
            client_id=token_info.get("client_id", settings.GOOGLE_CLIENT_ID),
            client_secret=token_info.get("client_secret", settings.GOOGLE_CLIENT_SECRET),
            scopes=token_info.get("scopes", GMAIL_SCOPES),
        )

        updated_tokens = None
        if credentials.expired and credentials.refresh_token and Request is not None:
            credentials.refresh(Request())
            updated_tokens = json.dumps(
                {
                    "token": credentials.token,
                    "refresh_token": credentials.refresh_token,
                    "token_uri": credentials.token_uri,
                    "client_id": credentials.client_id,
                    "client_secret": credentials.client_secret,
                    "scopes": credentials.scopes,
                }
            )

        service = build("gmail", "v1", credentials=credentials, cache_discovery=False)
        return service, updated_tokens
    except Exception as exc:
        logger.warning("Impossibile inizializzare il client Gmail API: %s", exc)
        return None, None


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
            logger.error("Errore API Gmail nell'invio a %s (HTTP %s): %s", recipient, exc.resp.status, exc)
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
