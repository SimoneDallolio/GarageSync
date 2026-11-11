"""Schemi Pydantic relativi agli utenti e all'autenticazione."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


def validate_bcrypt_password_length(password: str) -> str:
    """Rifiuta password oltre il limite tecnico bcrypt di 72 byte UTF-8."""
    if len(password.encode("utf-8")) > 72:
        raise ValueError("La password non può superare 72 byte UTF-8.")
    return password


class UserCreate(BaseModel):
    """Payload necessario per registrare un nuovo utente. Usato nella POST /users."""

    email: EmailStr #convalida che sia una email valida
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)

    _validate_password_length = field_validator("password")(validate_bcrypt_password_length) # Convalida la lunghezza della password


class UserLogin(BaseModel):
    """Credenziali inviate per l'accesso. Usato nella POST /login."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    _validate_password_length = field_validator("password")(validate_bcrypt_password_length)


class UserUpdate(BaseModel):
    """Campi aggiornabili dall'utente autenticato nel proprio profilo. Usato nella PATCH /users/me."""

    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=128)
    email_notifications_enabled: bool | None = None

    _validate_password_length = field_validator("password")(validate_bcrypt_password_length)

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str | None) -> str | None:
        """Rimuove spazi esterni e impedisce nomi formati solo da spazi."""
        if value is None:
            return value
        normalized = value.strip()
        if not normalized:
            raise ValueError("Il nome completo non può essere vuoto.")
        return normalized


class UserPreferencesUpdate(BaseModel):
    """Payload per aggiornare le preferenze di notifica dell'utente. Usato nella PATCH /users/me/preferences."""

    email_notifications_enabled: bool


class UserOut(BaseModel):
    """Rappresentazione pubblica di un utente, senza password. e chiavi segrete. Usato nelle risposte GET /users e GET /users/me."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    created_at: datetime
    google_tokens: str | None = Field(default=None, exclude=True)
    google_access_token: str | None = Field(default=None, exclude=True)
    google_refresh_token: str | None = Field(default=None, exclude=True)
    is_google_connected: bool = False
    has_google_calendar: bool = False
    is_calendar_connected: bool = False
    is_gmail_connected: bool = False
    email_notifications_enabled: bool = True

    #calcolo dinamico dello stato di connessione a Google Calendar e Gmail in base ai token e alle preferenze dell'utente
    @model_validator(mode="after")
    def compute_google_connected(self) -> "UserOut":
        """Determina automaticamente lo stato di connessione per Google Calendar e Gmail."""
        has_tokens = bool(
            self.google_refresh_token
            or self.google_access_token
            or self.google_tokens
        )
        scopes = []
        if self.google_tokens: # Se ci sono token di Google
            try: # Prova a caricare i token come JSON
                import json

                t_data = json.loads(self.google_tokens)
                raw_s = t_data.get("scopes") or [] # Recupera i scopes dai token, se presenti
                if isinstance(raw_s, str): # Se gli scopes sono una stringa, li suddivide in una lista
                    scopes = raw_s.split()
                elif isinstance(raw_s, (list, tuple, set)): # Se gli scopes sono già una lista, tupla o set, li converte in una lista
                    scopes = list(raw_s)
            except Exception:
                scopes = []

        has_calendar_scope = any("calendar" in s for s in scopes) if scopes else has_tokens # true se ci sono scopes di calendar o se ci sono token ma non scopes
        has_gmail_scope = any("gmail" in s for s in scopes) if scopes else False # true se ci sono scopes di gmail, altrimenti false

        self.is_calendar_connected = bool(has_tokens and has_calendar_scope)
        self.is_gmail_connected = bool(has_tokens and has_gmail_scope and self.email_notifications_enabled)
        self.is_google_connected = self.is_calendar_connected or self.is_gmail_connected
        self.has_google_calendar = self.is_calendar_connected
        return self


# Alias per retrocompatibilità e convenzione
UserRead = UserOut
