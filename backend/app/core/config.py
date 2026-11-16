"""Configurazione centralizzata dell'applicazione basata su Pydantic Settings."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Parametri di configurazione caricati da ambiente e file .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Senza default: se manca nel .env, l'app si blocca all'avvio segnalando l'errore
    DATABASE_URL: str 
    SECRET_KEY: str
    
    # Con default: per valori di sistema che hanno un fallback ragionevole
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080

    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:5173/calendar"
    OAUTHLIB_RELAX_TOKEN_SCOPE: str = "1"

    # Configurazione Server SMTP Google (smtp.gmail.com)
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = "garagesync.app@gmail.com"
    SMTP_PASSWORD: str = ""
    SMTP_TLS: bool = True
    SMTP_SSL: bool = False

    # Mittente e Reply-To per le notifiche email
    SMTP_FROM_EMAIL: str = "garagesync.app@gmail.com"
    SMTP_FROM_NAME: str = "GarageSync Notifications"
    SMTP_REPLY_TO: str = "noreply@garagesync.app"


# Design Pattern Singleton: un'unica istanza di Settings per l'intera applicazione
settings = Settings()
