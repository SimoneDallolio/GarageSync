# Variabili d'Ambiente e Configurazione

[Torna al README principale](../README.md)

---

GarageSync gestisce la configurazione applicativa attraverso variabili d'ambiente caricate a runtime dal modulo `backend/app/core/config.py` tramite la libreria `pydantic-settings`.

In ambiente di sviluppo locale o containerizzato, i valori vengono letti automaticamente dal file `backend/.env`. Due template di riferimento sono forniti nel repository:
- `.env.example` (nella radice del progetto)
- `backend/.env.example` (nella cartella del backend)

---

## 1. Parametri di Configurazione del Backend

| Variabile | Obbligatoria | Esempio / Default | Descrizione Tecnica |
|---|---|---|---|
| `DATABASE_URL` | Si | `postgresql://postgres:abcd1234@db:5432/garagesync_db` | Stringa di connessione SQLAlchemy per PostgreSQL. Utilizzare `db:5432` quando eseguito in Docker Compose, oppure `localhost:5432` per esecuzione diretta sull'host. |
| `SECRET_KEY` | Si | `generate_a_secure_random_key_here` | Chiave crittografica segreta per la firma e la verifica dei token JWT (algoritmo HS256) e dello state OAuth. |
| `ALGORITHM` | No | `HS256` | Algoritmo di crittografia per la firma del token JWT. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `10080` (7 giorni) | Durata di validita del cookie di sessione JWT in minuti. |
| `GOOGLE_CLIENT_ID` | Opzionale | `xxxx.apps.googleusercontent.com` | Identificativo client OAuth 2.0 ottenuto da Google Cloud Console per l'integrazione Google Calendar. |
| `GOOGLE_CLIENT_SECRET` | Opzionale | `GOCSPX-xxxx` | Segreto client OAuth 2.0 associato al client ID. |
| `GOOGLE_REDIRECT_URI` | Opzionale | `http://localhost:5173/calendar` | URI di reindirizzamento frontend dove Google invia l'utente al termine del consenso. |
| `OAUTHLIB_RELAX_TOKEN_SCOPE` | No | `1` | Permette il rilascio flessibile dei token quando l'utente seleziona o deseleziona scope granulari Google. |
| `BREVO_API_KEY` | Opzionale | `xkeysib-xxxx` | Chiave API per l'invio di email transazionali tramite Brevo HTTP API v3. |
| `EMAILS_FROM_EMAIL` | Opzionale | `garagesync.app@gmail.com` | Indirizzo email del mittente per le notifiche di sistema. |
| `EMAILS_FROM_NAME` | No | `"GarageSync Notifications"` | Nome visualizzato del mittente nelle email inviate ai membri. |
| `SMTP_HOST` | Opzionale | `smtp.gmail.com` | Server SMTP per invio email di fallback in assenza di Brevo API. |
| `SMTP_PORT` | No | `587` | Porta del server SMTP di fallback. |
| `SMTP_USER` | Opzionale | `garagesync.app@gmail.com` | Username per l'autenticazione SMTP. |
| `SMTP_PASSWORD` | Opzionale | `password_applicativa` | Password applicativa per l'autenticazione SMTP. |
| `SMTP_TLS` | No | `True` | Abilita la cifratura STARTTLS sulla connessione SMTP. |
| `SMTP_SSL` | No | `False` | Abilita la cifratura SSL diretta sulla connessione SMTP. |

---

## 2. Configurazione dei Servizi Docker (`docker-compose.yml`)

Quando i servizi vengono avviati tramite Docker Compose, i container del database e delle utility utilizzano i seguenti parametri predefiniti:

- **Database PostgreSQL (`db`):**
  - `POSTGRES_USER`: `postgres`
  - `POSTGRES_PASSWORD`: `abcd1234`
  - `POSTGRES_DB`: `garagesync_db`
  - Porta esposta su host: `5432:5432`
- **Interfaccia pgAdmin 4 (`pgadmin`):**
  - `PGADMIN_DEFAULT_EMAIL`: `admin@garagesync.com`
  - `PGADMIN_DEFAULT_PASSWORD`: `adminpassword`
  - Porta esposta su host: `8080:80`
- **Stack di Logging PLG:**
  - `loki`: Ingestione log su porta `3100:3100`
  - `grafana`: Interfaccia web su porta `3000:3000` con credenziali di primo accesso `admin` / `admin`
