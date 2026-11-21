"""Utility di sicurezza per password, JWT e autenticazione delle richieste."""

from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

import jwt
from fastapi import Cookie, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.domain import User

SECRET_KEY = settings.SECRET_KEY
ALGORITHM = settings.ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = settings.ACCESS_TOKEN_EXPIRE_MINUTES

# Il contesto centralizza algoritmo e futuri aggiornamenti degli hash password.
password_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
# auto_error=False permette di controllare manualmente cookie e header nello stesso flusso.
bearer_scheme = HTTPBearer(auto_error=False)

credentials_exception = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Credenziali non valide o sessione scaduta.",
    headers={"WWW-Authenticate": "Bearer"},
)


def hash_password(password: str) -> str:
    """Restituisce l'hash bcrypt di una password in chiaro."""
    return password_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica una password in chiaro rispetto al suo hash bcrypt."""
    return password_context.verify(plain_password, hashed_password)


def create_access_token(data: dict[str, Any], expires_delta: timedelta | None = None) -> str:
    """Crea un JWT firmato con una data di scadenza."""
    # Copia il dizionario per non modificare il payload passato dal chiamante.
    payload = data.copy()
    expiration = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload.update({"exp": expiration}) # Aggiorna il payload con la data di scadenza in UTC
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def _extract_token(access_token: str | None,credentials: HTTPAuthorizationCredentials | None) -> str | None:
    """Legge il token dal cookie HttpOnly oppure dall'header Authorization."""
    # Il cookie è il canale normale per il browser; l'header è utile per Swagger e test API.
    if access_token:
        return access_token.removeprefix("Bearer ").strip()
    return credentials.credentials if credentials else None



def get_current_user(db: Annotated[Session, Depends(get_db)],access_token: Annotated[str | None, Cookie()] = None,credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)] = None) -> User:
    """Restituisce l'utente autenticato, oppure una risposta HTTP 401."""
    token = _extract_token(access_token, credentials) #dual extraction: cookie o header Authorization
    if not token:
        raise credentials_exception

    try:
        # Il token è valido solo se firma, algoritmo e data di scadenza coincidono.
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM]) #verifica che il token sia stato generato dal mio backend con SECRET_KEY
        subject = payload.get("sub") # Recupera l'ID dell'utente dal campo sub (subject) del payload del token
        user_id = int(subject) #salvo l'id in user_id
    except (InvalidTokenError, TypeError, ValueError):
        raise credentials_exception from None

    # Il controllo sul DB gestisce account cancellati dopo l'emissione del token.
    user = db.get(User, user_id) #query per controllare se non è stato camcellato dal db
    if user is None:
        raise credentials_exception
    return user


def get_optional_current_user(db: Annotated[Session, Depends(get_db)],access_token: Annotated[str | None, Cookie()] = None,credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)] = None) -> User | None:
    """Restituisce l'utente autenticato se presente e valido, altrimenti None."""
    token = _extract_token(access_token, credentials)
    if not token:
        return None

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        subject = payload.get("sub")
        user_id = int(subject)
        return db.get(User, user_id)
    except Exception:
        return None
