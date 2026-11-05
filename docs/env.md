# Variabili d'Ambiente e Configurazione — GarageSync

Questo documento descrive tutte le variabili d'ambiente utilizzate da GarageSync per il backend FastAPI, il database PostgreSQL, pgAdmin 4 e l'integrazione Google Workspace (Calendar & Gmail API).

---

## 1. File di Configurazione

Il backend carica la configurazione dal file `backend/.env` (e dalle variabili d'ambiente passate da `docker-compose.yml` o dal container).

Un template di riferimento è disponibile in:
- `.env.example` (nella radice del progetto)
- `backend/.env.example` (nella cartella backend)

Per avviare il backend in sviluppo:
```bash
cp backend/.env.example backend/.env
```

---

## 2. Elenco Variabili d'Ambiente Backend

| Variabile | Obbligatoria | Valore Predefinito / Esempio | Descrizione |
|---|---|---|---|
| `DATABASE_URL` | Sì | `postgresql://postgres:abcd1234@db:5432/garagesync_db` | Stringa di connessione SQLAlchemy a PostgreSQL. In Docker usa `db:5432`. |
| `SECRET_KEY` | Sì | `change-this-secret-key-in-production` | Chiave crittografica utilizzata per firmare i token JWT della sessione e lo state OAuth. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `60` | Durata di validità del cookie di sessione JWT in minuti. |
| `GOOGLE_CLIENT_ID` | Sì (per Google APIs) | `xxxx.apps.googleusercontent.com` | ID client OAuth 2.0 generato su Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | Sì (per Google APIs) | `GOCSPX-xxxx` | Segreto client OAuth 2.0 associato al client ID. |
| `GOOGLE_REDIRECT_URI` | Sì (per Google APIs) | `http://localhost:5173/calendar` | URI di reindirizzamento frontend dove Google invia l'utente con l'authorization code. |
| `OAUTHLIB_RELAX_TOKEN_SCOPE` | No | `1` | Permette il rilascio flessibile dei token quando l'utente seleziona o deseleziona scope granulari Google. |

---

## 3. Variabili d'Ambiente Servizi Docker

In `docker-compose.yml`, i servizi espongono le seguenti variabili predefinite:

### Database PostgreSQL (`db`)
- `POSTGRES_USER`: `postgres`
- `POSTGRES_PASSWORD`: `abcd1234`
- `POSTGRES_DB`: `garagesync_db`
- `Porta`: `5432:5432`

### pgAdmin 4 (`pgadmin`)
- `PGADMIN_DEFAULT_EMAIL`: `admin@garagesync.com`
- `PGADMIN_DEFAULT_PASSWORD`: `adminpassword`
- `Porta`: `8080:80`

### Backend FastAPI (`backend`)
- Include `DATABASE_URL`, `SECRET_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` e `OAUTHLIB_RELAX_TOKEN_SCOPE=1`.
