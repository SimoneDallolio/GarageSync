"""Servizio helper per l'integrazione di Google Calendar API tramite OAuth 2.0."""

import json
import logging
import os
from datetime import datetime
from typing import Any

from app.core.config import settings

# Consente a Google OAuth di restituire un sottoinsieme di scope (granular permissions) senza generare ScopeChanged
os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"

logger = logging.getLogger("garagesync.calendar")

# Import protetto per evitare crash se i moduli Google non sono ancora installati nel container
try:
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import Flow
    from googleapiclient.discovery import build
    from googleapiclient.errors import HttpError
    GOOGLE_PACKAGES_AVAILABLE = True
except (ImportError, ModuleNotFoundError) as exc:
    logger.warning("SDK Google non installato o incompleto: %s", exc)
    Request = None
    Credentials = None
    Flow = None
    build = None
    HttpError = Exception
    GOOGLE_PACKAGES_AVAILABLE = False

CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.events"]
GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.send"]
ALL_SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/gmail.send",
]
SCOPES = ALL_SCOPES


def _get_client_config() -> dict[str, Any]:
    """Costruisce il dizionario di configurazione per il client web OAuth2."""
    return {
        "web": {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": [settings.GOOGLE_REDIRECT_URI],
        }
    }


def _create_flow(scopes: list[str] | None = None) -> Any:
    """Crea e configura l'istanza Flow disabilitando PKCE per il flow web standard."""
    if not GOOGLE_PACKAGES_AVAILABLE or Flow is None:
        raise RuntimeError("Google SDK non disponibile. Esegui pip install -r requirements.txt")

    os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"
    flow = Flow.from_client_config(
        client_config=_get_client_config(),
        scopes=scopes or SCOPES,
        redirect_uri=settings.GOOGLE_REDIRECT_URI,
        autogenerate_code_verifier=False,
    )
    flow.code_verifier = None
    return flow


def is_google_calendar_configured() -> bool:
    """Verifica se le credenziali OAuth di Google Calendar e i moduli SDK sono disponibili."""
    if not GOOGLE_PACKAGES_AVAILABLE:
        return False
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def get_oauth_authorization_url(state: str | None = None, service: str | None = None) -> str:
    """Genera l'URL di autenticazione OAuth 2.0 per consentire l'accesso ai servizi Google."""
    target_scopes = ALL_SCOPES
    if service == "calendar":
        target_scopes = CALENDAR_SCOPES
    elif service == "gmail":
        target_scopes = GMAIL_SCOPES

    flow = _create_flow(scopes=target_scopes)
    authorization_url, _ = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",
        state=state,
    )
    return authorization_url


def exchange_code_for_tokens(code: str) -> tuple[Any, dict[str, Any]]:
    """Scambia l'authorization code con l'oggetto credentials e il relativo dizionario serializzabile."""
    os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"
    flow = _create_flow()
    token_response = flow.fetch_token(code=code)
    credentials = flow.credentials

    # Google restituisce lo scope effettivo concesso nel payload di token_response o in granted_scopes
    raw_granted = (
        token_response.get("scope")
        if isinstance(token_response, dict)
        else None
    ) or getattr(credentials, "granted_scopes", None)

    if isinstance(raw_granted, str):
        actual_scopes = raw_granted.split()
    elif isinstance(raw_granted, (list, tuple, set)):
        actual_scopes = list(raw_granted)
    elif credentials.scopes:
        actual_scopes = list(credentials.scopes)
    else:
        actual_scopes = []

    data = {
        "token": credentials.token,
        "refresh_token": credentials.refresh_token,
        "token_uri": credentials.token_uri,
        "client_id": credentials.client_id,
        "client_secret": credentials.client_secret,
        "scopes": actual_scopes,
    }
    return credentials, data


def get_calendar_service(tokens_json: str | None) -> tuple[Any, str | None]:
    """Costruisce un client Google Calendar Resource dai token serializzati.

    Restituisce una tupla `(service, updated_tokens_json)`. Se il token è stato rinfrescato,
    `updated_tokens_json` conterrà la nuova stringa JSON da persistere nel DB.
    """
    if not tokens_json or not GOOGLE_PACKAGES_AVAILABLE or Credentials is None or build is None:
        return None, None

    try:
        token_info = json.loads(tokens_json)
        credentials = Credentials(
            token=token_info.get("token"),
            refresh_token=token_info.get("refresh_token"),
            token_uri=token_info.get("token_uri", "https://oauth2.googleapis.com/token"),
            client_id=token_info.get("client_id", settings.GOOGLE_CLIENT_ID),
            client_secret=token_info.get("client_secret", settings.GOOGLE_CLIENT_SECRET),
            scopes=token_info.get("scopes", SCOPES),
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

        service = build("calendar", "v3", credentials=credentials, cache_discovery=False)
        return service, updated_tokens
    except Exception as exc:
        logger.warning("Impossibile inizializzare il client Google Calendar: %s", exc)
        return None, None


def create_calendar_event(
    tokens_json: str | None,
    vehicle_name: str,
    user_name: str,
    start_time: datetime,
    end_time: datetime,
    notes: str | None = None,
    attendees_emails: list[str] | None = None,
) -> tuple[str | None, str | None]:
    """Crea un evento su Google Calendar (`events().insert`).

    Titolo: "Prenotazione [Nome Veicolo] - [Nome Utente]"
    Supporta l'inclusione di invitati (`attendees`) per sincronizzare
    automaticamente l'evento nell'agenda di tutti i membri del gruppo.
    Restituisce una tupla `(google_event_id, updated_tokens_json)`.
    """
    service, updated_tokens = get_calendar_service(tokens_json)
    if service is None:
        return None, None

    summary = f"Prenotazione {vehicle_name} - {user_name}"
    description_lines = [
        f"Prenotazione veicolo: {vehicle_name}",
        f"Utente: {user_name}",
    ]
    if notes:
        description_lines.append(f"Note: {notes}")
    description = "\n".join(description_lines)

    start_iso = start_time.isoformat()
    if not start_iso.endswith("Z") and "+" not in start_iso:
        start_iso += "Z"
    end_iso = end_time.isoformat()
    if not end_iso.endswith("Z") and "+" not in end_iso:
        end_iso += "Z"

    event_body: dict[str, Any] = {
        "summary": summary,
        "description": description,
        "start": {"dateTime": start_iso},
        "end": {"dateTime": end_iso},
    }

    # Aggiunge gli invitati (membri del gruppo) per inserire l'evento nel loro calendario
    if attendees_emails:
        cleaned_emails = list(dict.fromkeys(e.strip().lower() for e in attendees_emails if e and e.strip()))
        if cleaned_emails:
            event_body["attendees"] = [{"email": email} for email in cleaned_emails]

    try:
        insert_kwargs: dict[str, Any] = {"calendarId": "primary", "body": event_body}
        if attendees_emails:
            insert_kwargs["sendUpdates"] = "all"

        created_event = (
            service.events()
            .insert(**insert_kwargs)
            .execute()
        )
        return created_event.get("id"), updated_tokens
    except HttpError as exc:
        logger.error("Errore chiamata Google Calendar insert: %s", exc)
        return None, updated_tokens
    except Exception as exc:
        logger.error("Errore imprevisto creazione evento Google Calendar: %s", exc)
        return None, updated_tokens


def delete_calendar_event(tokens_json: str | None, event_id: str | None) -> str | None:
    """Elimina un evento da Google Calendar (`events().delete`).

    Restituisce `updated_tokens_json` se il token è stato rinfrescato, altrimenti None.
    """
    if not event_id:
        return None

    service, updated_tokens = get_calendar_service(tokens_json)
    if service is None:
        return None

    try:
        service.events().delete(calendarId="primary", eventId=event_id).execute()
        return updated_tokens
    except HttpError as exc:
        # Se l'evento era già stato eliminato su Google Calendar (404/410), ignoriamo senza bloccare
        if hasattr(exc, "resp") and exc.resp.status in (404, 410):
            logger.info("Evento Google Calendar %s già inesistente o rimosso.", event_id)
            return updated_tokens
        logger.error("Errore cancellazione evento Google Calendar %s: %s", event_id, exc)
        return updated_tokens
    except Exception as exc:
        logger.error("Errore imprevisto cancellazione evento Google Calendar: %s", exc)
        return updated_tokens
