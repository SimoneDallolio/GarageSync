"""Servizio helper per l'integrazione di Google Calendar API tramite OAuth 2.0."""

import logging
from datetime import datetime, timezone
from typing import Any

from app.services.google_client import (
    ALL_SCOPES,
    CALENDAR_SCOPES,
    get_google_service,
    get_oauth_flow,
    is_google_configured,
)

logger = logging.getLogger("garagesync.calendar")

try:
    from googleapiclient.errors import HttpError
except (ImportError, ModuleNotFoundError):
    HttpError = Exception


def is_google_calendar_configured() -> bool:
    """Verifica se le credenziali OAuth di Google Calendar e i moduli SDK sono disponibili."""
    return is_google_configured()


def get_oauth_authorization_url(state: str | None = None, service: str | None = None) -> str:
    """Genera l'URL di autenticazione OAuth 2.0 per Google Calendar."""
    flow = get_oauth_flow(scopes=CALENDAR_SCOPES)
    authorization_url, _ = flow.authorization_url(  # url di autorizzazione generato da Google OAuth 2.0 per l'utente
        access_type="offline",  # richiede un refresh token per accesso offline
        include_granted_scopes="true",  # consente di aggiungere nuovi scopes senza revocare quelli già concessi
        prompt="consent",  # forza la richiesta di consenso dell'utente anche se ha già autorizzato l'app
        state=state,  # stato opzionale per prevenire attacchi CSRF e mantenere il contesto tra la richiesta e la callback
    )
    return authorization_url


def exchange_code_for_tokens(code: str) -> tuple[Any, dict[str, Any]]: #invocato nela callback di OAuth
    """Scambia l'authorization code con l'oggetto credentials e il relativo dizionario serializzabile."""
    flow = get_oauth_flow()
    token_response = flow.fetch_token(code=code) #chiamata http post silenziosa verso [https://oauth2.googleapis.com/token]
    credentials = flow.credentials # oggetto credentials costruito da Google

    # Google restituisce lo scope effettivo concesso nel payload di token_response o in granted_scopes
    raw_granted = (
        token_response.get("scope") #cerca token in token_response se non c'è cerca in credentials.granted_scopes
        if isinstance(token_response, dict)
        else None
    ) or getattr(credentials, "granted_scopes", None)

    #uniforma permessi in una lista
    if isinstance(raw_granted, str):
        actual_scopes = raw_granted.split()
    elif isinstance(raw_granted, (list, tuple, set)):
        actual_scopes = list(raw_granted)
    elif credentials.scopes:
        actual_scopes = list(credentials.scopes)
    else:
        actual_scopes = []

    data = { # serializza le credenziali in un dizionario per salvarle nel DB
        "token": credentials.token,
        "refresh_token": credentials.refresh_token,
        "token_uri": credentials.token_uri,
        "client_id": credentials.client_id,
        "client_secret": credentials.client_secret,
        "scopes": actual_scopes,
    }
    return credentials, data


def get_calendar_service(tokens_json: str | None) -> tuple[Any, str | None]:
    """Costruisce un client Google Calendar Resource dai token serializzati."""
    return get_google_service("calendar", "v3", tokens_json, CALENDAR_SCOPES)


def create_calendar_event(tokens_json: str | None,vehicle_name: str,user_name: str,start_time: datetime,end_time: datetime,notes: str | None = None,attendees_emails: list[str] | None = None,) -> tuple[str | None, str | None]:
    """Crea un evento su Google Calendar (`events().insert`).

    Titolo: "Prenotazione [Nome Veicolo] - [Nome Utente]"
    Supporta l'inclusione di invitati (`attendees`) per sincronizzare
    automaticamente l'evento nell'agenda di tutti i membri del gruppo.
    Restituisce una tupla `(google_event_id, updated_tokens_json)`.
    """
    service, updated_tokens = get_calendar_service(tokens_json) # Ottiene il client di Google Calendar
    if service is None:
        return None, None

    #costruisce il corpo dell'evento con titolo, descrizione, orari di inizio e fine
    summary = f"Prenotazione {vehicle_name} - {user_name}"
    description_lines = [
        f"Prenotazione veicolo: {vehicle_name}",
        f"Utente: {user_name}",
    ]
    if notes:
        description_lines.append(f"Note: {notes}")
    description = "\n".join(description_lines)

    # Converte gli orari di inizio e fine in formato ISO 8601 con suffisso 'Z' per indicare UTC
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

    # Gestisce gli invitati
    if attendees_emails:
        cleaned_emails = list(dict.fromkeys(e.strip().lower() for e in attendees_emails if e and e.strip())) #rimuove duplicati, spazi e email vuote
        if cleaned_emails:
            event_body["attendees"] = [{"email": email} for email in cleaned_emails]

    # Prova a creare l'evento su Google Calendar e gestisce eventuali errori
    try:
        # sendUpdates="none" impedisce a Google Calendar di inviare email native di invito agli attendees,
        # delegando l'intero sistema di notifiche email al server SMTP di GarageSync
        insert_kwargs: dict[str, Any] = {
            "calendarId": "primary",
            "body": event_body,
            "sendUpdates": "none",
        }

        # Crea l'evento su Google Calendar e ottiene l'ID dell'evento creato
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


def update_calendar_event(tokens_json: str | None,event_id: str | None,vehicle_name: str,user_name: str,start_time: datetime,end_time: datetime,notes: str | None = None,attendees_emails: list[str] | None = None) -> tuple[str | None, str | None]:
    """Aggiorna un evento esistente su Google Calendar (`events().patch`)."""
    if not event_id:
        return None, None

    service, updated_tokens = get_calendar_service(tokens_json)
    if service is None:
        return None, None

    start_iso = (
        start_time.isoformat()
        if start_time.tzinfo
        else start_time.replace(tzinfo=timezone.utc).isoformat()
    )
    end_iso = (
        end_time.isoformat()
        if end_time.tzinfo
        else end_time.replace(tzinfo=timezone.utc).isoformat()
    )

    summary = f"Prenotazione: {vehicle_name} ({user_name})"
    description = f"Prenotazione GarageSync\nVeicolo: {vehicle_name}\nUtente: {user_name}"
    if notes:
        description += f"\nNote: {notes}"

    event_body: dict[str, Any] = {
        "summary": summary,
        "description": description,
        "start": {"dateTime": start_iso},
        "end": {"dateTime": end_iso},
    }

    if attendees_emails:
        cleaned_emails = list(dict.fromkeys(e.strip().lower() for e in attendees_emails if e and e.strip()))
        if cleaned_emails:
            event_body["attendees"] = [{"email": email} for email in cleaned_emails]

    try:
        updated_event = (
            service.events()
            .patch(
                calendarId="primary",
                eventId=event_id,
                body=event_body,
                sendUpdates="none",
            )
            .execute()
        )
        return updated_event.get("id"), updated_tokens
    except HttpError as exc:
        logger.error("Errore aggiornamento evento Google Calendar %s: %s", event_id, exc)
        return None, updated_tokens
    except Exception as exc:
        logger.error("Errore imprevisto aggiornamento evento Google Calendar: %s", exc)
        return None, updated_tokens


def delete_calendar_event(tokens_json: str | None, event_id: str | None) -> str | None:
    """Elimina un evento da Google Calendar (`events().delete`)."""
    if not event_id:
        return None

    service, updated_tokens = get_calendar_service(tokens_json)
    if service is None:
        return None

    try:
        service.events().delete(calendarId="primary", eventId=event_id, sendUpdates="none").execute()
        return updated_tokens # restituisce eventuali token aggiornati dopo l'eliminazione dell'evento
    except HttpError as exc:
        if hasattr(exc, "resp") and exc.resp.status in (404, 410):
            logger.info("Evento Google Calendar %s già inesistente o rimosso.", event_id)
            return updated_tokens
        logger.error("Errore cancellazione evento Google Calendar %s: %s", event_id, exc)
        return updated_tokens
    except Exception as exc:
        logger.error("Errore imprevisto cancellazione evento Google Calendar: %s", exc)
        return updated_tokens
