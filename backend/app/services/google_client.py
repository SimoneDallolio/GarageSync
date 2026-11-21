"""Client unificato e coordinato per l'integrazione di Google Calendar via OAuth 2.0."""

import json
import logging
import os
from typing import Any

from app.core.config import settings

# Consente a Google OAuth di gestire scope granulari senza sollevare ScopeChanged.
os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = settings.OAUTHLIB_RELAX_TOKEN_SCOPE

logger = logging.getLogger("garagesync.google_client")

try:
    from google.auth.transport.requests import Request #Request è un wrapper per le richieste HTTP che gestisce l'autenticazione e il refresh dei token OAuth 2.0 in modo trasparente.
    from google.oauth2.credentials import Credentials  #Credentials rappresenta le credenziali OAuth 2.0, inclusi token di accesso e refresh, e fornisce metodi per la loro gestione e aggiornamento.
    from google_auth_oauthlib.flow import Flow         # Flow gestisce il flusso OAuth 2.0 per applicazioni web, inclusa la generazione di URL di autorizzazione e la gestione dei token di accesso.
    from googleapiclient.discovery import Resource, build #buid crea un client per le API di Google basato su specifiche OpenAPI
    from googleapiclient.errors import HttpError
    GOOGLE_PACKAGES_AVAILABLE = True
except (ImportError, ModuleNotFoundError) as exc: 
    # Se l'SDK Google non è installato, logga un avviso e definisce placeholder per le classi mancanti.
    # evita di far crashare tutto il server FastAAPI disabilitando la funzionalità di google
    logger.warning("SDK Google non installato o incompleto: %s", exc)
    Request = None
    Credentials = None
    Flow = None
    build = None
    HttpError = Exception
    Resource = Any
    GOOGLE_PACKAGES_AVAILABLE = False

CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.events"]
ALL_SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
]

def is_google_configured() -> bool:
    """Verifica se le credenziali OAuth di Google e l'SDK sono configurati correttamente nel sistema.
       usata per sapere se abilitare/disabilitare pulsanti di connessione a Google Calendar nell'interfaccia web."""
    if not GOOGLE_PACKAGES_AVAILABLE:
        return False
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def get_oauth_flow(scopes: list[str] | None = None) -> Any:
    """Crea e configura l'istanza Flow disabilitando PKCE per il flow web standard."""
    if not GOOGLE_PACKAGES_AVAILABLE or Flow is None:
        raise RuntimeError("Google SDK non disponibile. Verifica le dipendenze installate.")

    # Configurazione del client OAuth 2.0 per il flusso web, con ID e secret dal file .env
    client_config = {
        "web": {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth", #dove mandare l'utente
            "token_uri": "https://oauth2.googleapis.com/token", # dove scambiare il code con access token e refresh token
            "redirect_uris": [settings.GOOGLE_REDIRECT_URI], # dove Google rimanda l'utente dopo il login e autorizzazione
        }
    }
    # Crea un oggetto Flow per gestire il flusso OAuth 2.0, specificando gli scopes richiesti e l'URI di reindirizzamento.
    flow = Flow.from_client_config(
        client_config=client_config,
        scopes=scopes or ALL_SCOPES, # quali permessi richiedere all'utente
        redirect_uri=settings.GOOGLE_REDIRECT_URI,
        autogenerate_code_verifier=False, # Disabilita PKCE per il flusso web standard, poiché il client secret è già sicuro.
    )
    flow.code_verifier = None
    return flow


def build_credentials_and_refresh(tokens_json: str | None,required_scopes: list[str] | None = None) -> tuple[Any, str | None]:
    """Costruisce le Credenziali OAuth dal JSON serializzato e le rinnova se scadute.

    Restituisce:
        (credentials, updated_tokens_json)
        dove `updated_tokens_json` è una stringa valorizzata se è avvenuto il refresh.
    """
    if not tokens_json or not GOOGLE_PACKAGES_AVAILABLE or Credentials is None:
        return None, None

    try:
        token_info = json.loads(tokens_json)
        scopes = token_info.get("scopes") or required_scopes or ALL_SCOPES
        if isinstance(scopes, str):
            scopes = scopes.split()

        credentials = Credentials(
            token=token_info.get("token"),
            refresh_token=token_info.get("refresh_token"),
            token_uri=token_info.get("token_uri", "https://oauth2.googleapis.com/token"),
            client_id=token_info.get("client_id", settings.GOOGLE_CLIENT_ID),
            client_secret=token_info.get("client_secret", settings.GOOGLE_CLIENT_SECRET),
            scopes=scopes,
        )

        updated_tokens = None
        if credentials.expired and credentials.refresh_token and Request is not None:
            credentials.refresh(Request()) # Fa una chiamata HTTP a Google per ottenere un nuovo Access Token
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

        return credentials, updated_tokens
    except Exception as exc:
        logger.warning("Errore nella costruzione o rinnovo credenziali Google: %s", exc)
        return None, None


def get_google_service(service_name: str, version: str, tokens_json: str | None, required_scopes: list[str] | None = None) -> tuple[Any, str | None]:
    """Crea un client Resource per Google Calendar API."""
    if not tokens_json or not GOOGLE_PACKAGES_AVAILABLE or build is None:
        return None, None

    credentials, updated_tokens = build_credentials_and_refresh(tokens_json, required_scopes)
    if credentials is None:
        return None, None

    try:
        service = build(service_name, version, credentials=credentials, cache_discovery=False) # crea un client per le api google
        return service, updated_tokens # altre a service ritorna eventuali token aggiornati da salvare nel DB
    except Exception as exc:
        logger.warning("Impossibile inizializzare servizio Google %s (%s): %s", service_name, version, exc)
        return None, updated_tokens
