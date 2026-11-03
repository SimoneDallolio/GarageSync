"""Endpoint REST per registrazione, accesso e gestione sessione."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models.domain import User
from app.schemas.user import UserCreate, UserLogin, UserOut, UserUpdate


router = APIRouter(prefix="/auth", tags=["authentication"])
# Alias riutilizzabile: FastAPI apre e chiude la sessione DB per ogni richiesta.
DbSession = Annotated[Session, Depends(get_db)]


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserCreate, db: Session = Depends(get_db)) -> User:
    """Registra un account e restituisce il profilo pubblico.

    Risponde con 201 se creato, 400 se l'email è già registrata e 422 se il
    payload non rispetta la validazione. Non richiede autenticazione.
    """
    # L'indice univoco nel DB resta la protezione finale; questo controllo consente
    # di restituire al client un errore leggibile prima dell'inserimento.
    existing_user = db.scalar(select(User).where(User.email == str(payload.email)))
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
    return user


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
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Il claim ``sub`` identifica il proprietario della sessione JWT.
    token = create_access_token(
        data={"sub": str(user.id)},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    # HttpOnly impedisce l'accesso da JavaScript; SameSite=Lax limita le richieste
    # cross-site. In produzione HTTPS andrà aggiunto anche secure=True.
    response.set_cookie(
        key="access_token",
        value=f"Bearer {token}",
        httponly=True,
        samesite="lax",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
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
def update_current_user(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> User:
    """Aggiorna nome e/o password dell'utente associato al JWT corrente.

    Risponde con 200 se il profilo viene aggiornato, 401 senza sessione valida e
    422 per payload non conforme. L'email resta immutabile in questa versione.
    """
    updates = payload.model_dump(exclude_unset=True)
    if "full_name" in updates:
        current_user.full_name = updates["full_name"]
    if "password" in updates:
        current_user.hashed_password = hash_password(updates["password"])

    db.commit()
    db.refresh(current_user)
    return current_user
