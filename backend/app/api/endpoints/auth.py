import logging
from datetime import timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    create_access_token,
    get_current_user,
    get_optional_current_user,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models.domain import User
from app.schemas.user import UserCreate, UserLogin, UserOut, UserUpdate

logger = logging.getLogger("garagesync.auth")

router = APIRouter(prefix="/auth", tags=["authentication"]) # Autenticazione

@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserCreate, db: Session = Depends(get_db)) -> User:
    """Registra un account e restituisce il profilo pubblico.

    Risponde con 201 se creato, 400 se l'email è già registrata e 422 se il
    payload non rispetta la validazione. Non richiede autenticazione.
    """
    existing_user = db.scalar(select(User).where(User.email == str(payload.email))) # Controllo se l'email è già registrata
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Esiste già un account associato a questa email.",
        )

    # Nel database viene memorizzato soltanto l'hash bcrypt, mai la password.
    user = User(
        email=str(payload.email),
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.commit()  # Conferma la transazione e fa assegnare l'ID dal database.
    db.refresh(user)

    return user #restituisce l'oggetto ORM user, che verrà convertito in UserOut grazie a response_model


@router.post("/login")
def login_user(payload: UserLogin, response: Response, db: Session = Depends(get_db)) -> dict[str, int | str]:
    """Autentica l'utente e invia il JWT nel cookie HttpOnly `access_token`.

    Risponde con 200 per credenziali valide, 401 per email/password errate e
    422 per payload non valido. Non richiede una sessione preesistente.
    """
    # La risposta è identica per email assente e password errata: non rivela
    # quali indirizzi email siano effettivamente registrati.
    user = db.scalar(select(User).where(User.email == str(payload.email)))
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email o password non validi.",
            headers={"WWW-Authenticate": "Bearer"}, # Indica che il client deve rilasciare un token
        )

    token = create_access_token(
        data={"sub": str(user.id)}, # Il campo "sub" (subject) del payload del token contiene l'ID dell'utente
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    response.set_cookie(
        key="access_token",
        value=f"Bearer {token}",
        httponly=True, # Impedisce l'accesso al cookie da JavaScript lato client
        samesite="lax",# Consente l'invio del cookie solo in richieste same-site o top-level cross-site GET
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        secure=True, # Richiede HTTPS in produzione
    )
    return {"message": "Accesso effettuato con successo.", "user_id": user.id}


@router.post("/logout")
def logout_user(response: Response) -> dict[str, str]:
    """Termina la sessione browser eliminando il cookie JWT.

    Risponde con 200; l'operazione è idempotente e non richiede autenticazione.
    """
    # Il JWT resta firmato ma non verrà più inviato dal browser in nuove richieste.
    response.delete_cookie("access_token")
    return {"message": "Logout effettuato con successo."}


@router.get("/me", response_model=UserOut)
def read_current_user(current_user: Annotated[User, Depends(get_current_user)]) -> User:
    """Restituisce il profilo dell'utente associato al JWT corrente.

    Risponde con 200 se il cookie/header contiene un token valido, altrimenti
    con 401. Richiede autenticazione tramite `get_current_user`.
    """
    return current_user


@router.patch("/me", response_model=UserOut)
def update_current_user(payload: UserUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> User:
    """Aggiorna nome e/o password dell'utente associato al JWT corrente.

    Risponde con 200 se il profilo viene aggiornato, 401 senza sessione valida e
    422 per payload non conforme. L'email resta immutabile in questa versione.
    """
    updates = payload.model_dump(exclude_unset=True) #da modello pydantic a dizionario dei soli valori specificati dall'utente, escludendo quelli non presenti nel payload
    if "full_name" in updates:
        current_user.full_name = updates["full_name"]
    if "password" in updates:
        current_user.hashed_password = hash_password(updates["password"])
    if "email_notifications_enabled" in updates:
        current_user.email_notifications_enabled = updates["email_notifications_enabled"]

    db.commit()
    db.refresh(current_user)
    return current_user


@router.get("/google/connect")
def google_calendar_connect(service: str | None = None, current_user: User = Depends(get_current_user)) -> dict[str, str]:
    """Genera l'URL di autorizzazione OAuth2 per collegare i servizi Google (Calendar e/o Gmail)."""
    from app.services.google_calendar import (
        get_oauth_authorization_url,
        is_google_calendar_configured,
    )

    if not is_google_calendar_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Integrazione Google non configurata sul server (mancano GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET o dipendenze SDK).",
        )

    # Creiamo uno state token firmato che contiene l'id utente e il servizio richiesto
    state_token = create_access_token(
        data={"sub": str(current_user.id), "purpose": "google_oauth", "service": service or "all"},
        expires_delta=timedelta(minutes=15),
    )
    try:
        auth_url = get_oauth_authorization_url(state=state_token, service=service)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Impossibile generare l'URL di autenticazione Google: {exc}",
        )
    return {"authorization_url": auth_url}


@router.get("/google/callback", include_in_schema=False)
def google_calendar_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> Response:
    """Callback OAuth2 per scambiare il code con i token e salvarli sul profilo utente."""
    import json
    import jwt
    from fastapi.responses import RedirectResponse
    from app.core.security import ALGORITHM, SECRET_KEY
    from app.services.google_calendar import exchange_code_for_tokens

    frontend_redirect_url = "http://localhost:5173/?google_calendar=success"
    error_redirect_url = "http://localhost:5173/?google_calendar=error"

    if error or not code:
        logger.warning("Callback Google OAuth ha restituito un errore o code mancante: error=%s", error)
        return RedirectResponse(url=f"{error_redirect_url}&msg=auth_denied")

    target_user = current_user

    # Se l'utente non è estratto dal cookie di sessione (es. cross-site redirect), estraiamolo dallo state token
    if target_user is None and state:
        if state.startswith("user_"):
            try:
                user_id = int(state.split("_")[1])
                target_user = db.get(User, user_id)
            except Exception as parse_err:
                logger.warning("Impossibile analizzare state in formato user_id: %s", parse_err)
        else:
            try:
                payload = jwt.decode(state, SECRET_KEY, algorithms=[ALGORITHM])
                user_id = int(payload.get("sub"))
                target_user = db.get(User, user_id)
            except Exception as jwt_err:
                logger.warning("Impossibile validare JWT state token: %s", jwt_err)

    if target_user is None:
        logger.error("Callback Google OAuth: nessun utente identificato tramite sessione o state.")
        return RedirectResponse(url=f"{error_redirect_url}&msg=user_not_found")

    try:
        credentials, tokens_data = exchange_code_for_tokens(code)
        target_user.google_tokens = json.dumps(tokens_data)
        target_user.google_access_token = credentials.token
        if credentials.refresh_token:
            target_user.google_refresh_token = credentials.refresh_token
            logger.info("Google OAuth callback: refresh_token ricevuto per utente id=%s", target_user.id)
        else:
            logger.info("Google OAuth callback: refresh_token non presente nel response (token rinfrescato o già rilasciato).")

        db.add(target_user)
        db.commit()
        db.refresh(target_user)
        logger.info(
            "Google OAuth callback completata con successo | user_id=%s access_token=%s refresh_token=%s",
            target_user.id,
            bool(target_user.google_access_token),
            bool(target_user.google_refresh_token),
        )
        return RedirectResponse(url=frontend_redirect_url)
    except Exception as exc:
        db.rollback()
        logger.exception("Errore salvataggio token Google in DB nella callback: %s", exc)
        return RedirectResponse(url=f"{error_redirect_url}&msg={str(exc)}")


@router.post("/google/exchange-token")
def google_calendar_exchange_token(
    payload: dict[str, str],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Scambia l'authorization code con i token OAuth2 e li salva sull'utente loggato."""
    import json
    from app.services.google_calendar import exchange_code_for_tokens

    code = payload.get("code")
    if not code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Authorization code mancante.",
        )

    try:
        credentials, tokens_data = exchange_code_for_tokens(code)

        # Effettua il merge con eventuali scope già accordati in precedenza
        existing_scopes: list[str] = []
        if current_user.google_tokens:
            try:
                old_data = json.loads(current_user.google_tokens)
                raw_s = old_data.get("scopes") or []
                if isinstance(raw_s, str):
                    existing_scopes = raw_s.split()
                elif isinstance(raw_s, (list, tuple, set)):
                    existing_scopes = list(raw_s)
            except Exception:
                existing_scopes = []

        new_scopes: list[str] = []
        raw_new = tokens_data.get("scopes") or []
        if isinstance(raw_new, str):
            new_scopes = raw_new.split()
        elif isinstance(raw_new, (list, tuple, set)):
            new_scopes = list(raw_new)

        merged_scopes = list(dict.fromkeys(existing_scopes + new_scopes))
        tokens_data["scopes"] = merged_scopes

        current_user.google_tokens = json.dumps(tokens_data)
        current_user.google_access_token = credentials.token
        if credentials.refresh_token:
            current_user.google_refresh_token = credentials.refresh_token
            logger.info("Google exchange-token: refresh_token ricevuto per utente id=%s", current_user.id)
        else:
            logger.info("Google exchange-token: refresh_token non presente nel response (token rinfrescato o già rilasciato).")

        # Se sono presenti permessi Gmail, abilita di default la ricezione notifiche email
        if any("gmail" in s for s in merged_scopes):
            current_user.email_notifications_enabled = True

        db.add(current_user)
        db.commit()
        db.refresh(current_user)
        logger.info(
            "Google exchange-token completato con successo | user_id=%s access_token=%s refresh_token=%s scopes=%s",
            current_user.id,
            bool(current_user.google_access_token),
            bool(current_user.google_refresh_token),
            merged_scopes,
        )
        return {
            "message": "Servizi Google collegati con successo.",
            "is_google_connected": True,
            "is_calendar_connected": any("calendar" in s for s in merged_scopes),
            "is_gmail_connected": any("gmail" in s for s in merged_scopes),
        }
    except Exception as exc:
        db.rollback()
        logger.exception("Errore nello scambio token con Google: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Errore nello scambio token con Google: {exc}",
        )


@router.post("/google/disconnect-calendar")
def disconnect_google_calendar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Scollega specificamente la sincronizzazione con Google Calendar."""
    import json

    if current_user.google_tokens:
        try:
            tokens_dict = json.loads(current_user.google_tokens)
            scopes = tokens_dict.get("scopes") or []
            remaining_scopes = [s for s in scopes if "calendar" not in s]
            if remaining_scopes:
                tokens_dict["scopes"] = remaining_scopes
                current_user.google_tokens = json.dumps(tokens_dict)
            else:
                current_user.google_tokens = None
                current_user.google_access_token = None
                current_user.google_refresh_token = None
        except Exception:
            current_user.google_tokens = None
            current_user.google_access_token = None
            current_user.google_refresh_token = None
    else:
        current_user.google_tokens = None
        current_user.google_access_token = None
        current_user.google_refresh_token = None

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    logger.info("Google Calendar scollegato per user_id=%s", current_user.id)
    return {
        "message": "Google Calendar scollegato con successo.",
        "is_calendar_connected": False,
    }


@router.post("/google/disconnect-gmail")
def disconnect_google_gmail(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Scollega specificamente l'integrazione con Gmail API."""
    import json

    current_user.email_notifications_enabled = False
    if current_user.google_tokens:
        try:
            tokens_dict = json.loads(current_user.google_tokens)
            scopes = tokens_dict.get("scopes") or []
            remaining_scopes = [s for s in scopes if "gmail" not in s]
            if remaining_scopes:
                tokens_dict["scopes"] = remaining_scopes
                current_user.google_tokens = json.dumps(tokens_dict)
            else:
                current_user.google_tokens = None
                current_user.google_access_token = None
                current_user.google_refresh_token = None
        except Exception:
            current_user.google_tokens = None
            current_user.google_access_token = None
            current_user.google_refresh_token = None

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    logger.info("Gmail API scollegato per user_id=%s", current_user.id)
    return {
        "message": "Notifiche Gmail scollegate con successo.",
        "is_gmail_connected": False,
    }


@router.post("/google/disconnect")
@router.delete("/google/disconnect")
def google_calendar_disconnect(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Scollega completamente tutti i servizi Google (Calendar e Gmail) dal profilo utente."""
    current_user.google_tokens = None
    current_user.google_access_token = None
    current_user.google_refresh_token = None
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    logger.info("Servizi Google scollegati con successo per user_id=%s", current_user.id)
    return {
        "message": "Account Google scollegato con successo.",
        "is_google_connected": False,
        "is_calendar_connected": False,
        "is_gmail_connected": False,
    }
