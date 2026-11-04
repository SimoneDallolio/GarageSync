"""Schemi Pydantic relativi agli utenti e all'autenticazione."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


def validate_bcrypt_password_length(password: str) -> str:
    """Rifiuta password oltre il limite tecnico bcrypt di 72 byte UTF-8."""
    if len(password.encode("utf-8")) > 72:
        raise ValueError("La password non può superare 72 byte UTF-8.")
    return password


class UserCreate(BaseModel):
    """Payload necessario per registrare un nuovo utente."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)

    _validate_password_length = field_validator("password")(validate_bcrypt_password_length)


class UserLogin(BaseModel):
    """Credenziali inviate per l'accesso."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    _validate_password_length = field_validator("password")(validate_bcrypt_password_length)


class UserUpdate(BaseModel):
    """Campi aggiornabili dall'utente autenticato nel proprio profilo."""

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
    """Payload per aggiornare le preferenze di notifica dell'utente."""

    email_notifications_enabled: bool


class UserOut(BaseModel):
    """Rappresentazione pubblica di un utente, senza password."""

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
    email_notifications_enabled: bool = True

    @model_validator(mode="after")
    def compute_google_connected(self) -> "UserOut":
        """Determina automaticamente lo stato di connessione a Google Calendar."""
        connected = bool(
            self.google_refresh_token
            or self.google_access_token
            or self.google_tokens
        )
        self.is_google_connected = connected
        self.has_google_calendar = connected
        return self


# Alias per retrocompatibilità e convenzione
UserRead = UserOut
