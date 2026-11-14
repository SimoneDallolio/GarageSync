"""Configurazione centralizzata dell'applicazione basata su Pydantic Settings."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Parametri di configurazione caricati da ambiente e file .env."""

    #carica i file .env e ignora var extra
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

    # Configurazione Brevo API (Email Transazionali HTTP)
    BREVO_API_KEY: str | None = None
    EMAILS_FROM_EMAIL: str = ""
    EMAILS_FROM_NAME: str = "GarageSync Notifications"

    # Configurazione Server SMTP di fallback
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_TLS: bool = True
    SMTP_SSL: bool = False

#design pattern SINGLETON: esiste una sola istanza della classe Settings per tutta l'applicazione 
settings = Settings()
