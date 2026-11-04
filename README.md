# GarageSync

GarageSync è una piattaforma web moderna per la gestione e condivisione di veicoli personali e di gruppo (famiglie, associazioni, aziende o gruppi di amici). Include gestione ruoli e permessi, geolocalizzazione dei veicoli su mappa interattiva OpenStreetMap, prenotazioni con verifica anti-sovrapposizione e sincronizzazione automatica bidirezionale con **Google Calendar API**.

---

## 🛠️ Stack Tecnologico & Architettura

L'applicazione è interamente containerizzata tramite Docker Compose e si articola sui seguenti componenti:

- **Backend API:** [FastAPI](https://fastapi.tiangolo.com/) (Python 3.11) con architettura asincrona, validazione dati tramite schemi Pydantic v2 e documentazione OpenAPI/Swagger interattiva.
- **ORM & Database:** [SQLAlchemy 2.0](https://www.sqlalchemy.org/) con [PostgreSQL 15](https://www.postgresql.org/) persistente su volume Docker; driver ad alte prestazioni `psycopg2-binary`.
- **Frontend SPA:** [React 18](https://react.dev/) + [Vite](https://vitejs.dev/) + [Tailwind CSS](https://tailwindcss.com/), design responsive mobile-first con gestione stato globale tramite Context API.
- **Mappe & Geolocalizzazione:** [Leaflet](https://leafletjs.com/) e `react-leaflet` su cartografia libera [OpenStreetMap](https://www.openstreetmap.org/).
- **Integrazione Google Workspace (Calendar & Gmail):** Google APIs Client Library (`google-auth`, `google-auth-oauthlib`, `google-api-python-client`) con flusso OAuth 2.0 per sincronizzare automaticamente le prenotazioni su Google Calendar e inviare notifiche email ai membri del gruppo tramite Gmail API.
- **Amministrazione DB:** [pgAdmin 4](https://www.pgadmin.org/) interfaccia grafica web integrata per ispezione e query sul database.
- **Logging Centralizzato:** Logger rotativo (`backend/app/logs/app.log`) affiancato da output su console standard per monitoraggio via `docker compose logs`.

---

## 🚀 Avvio Rapido con Docker Compose

### Prerequisiti
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (o Docker Engine + Compose) installato e in esecuzione.

### 1. Configurazione Variabili d'Ambiente
Crea il file `.env` all'interno della cartella `backend/` partendo dal template:
```bash
cp backend/.env.example backend/.env
```

### 2. Build e Avvio dei Container
Dalla radice del progetto, esegui:
```bash
# Compilazione delle immagini
docker compose build

# Avvio dei container in background
docker compose up -d
```

### 3. Inizializzazione Tabelle e Dati di Seed (Opzionale)
Le tabelle vengono create automaticamente all'avvio del backend. Se desideri popolare il database con un utente di test, un gruppo e veicoli di prova, esegui:
```bash
docker compose exec backend python -m app.db.seed
```

Dati di test predefiniti:
- **Email:** `test@garagesync.com`
- **Password:** `password123`
- **Gruppo:** `GarageSync Team` (Codice invito: `SYNC2026`)

---

## 🌐 Porte e Servizi Locali

| Servizio | URL Locale | Descrizione |
|---|---|---|
| **Frontend React** | [http://localhost:5173](http://localhost:5173) | Interfaccia utente web Single Page App |
| **Backend FastAPI** | [http://localhost:8000](http://localhost:8000) | Endpoint REST API |
| **Swagger UI** | [http://localhost:8000/docs](http://localhost:8000/docs) | Documentazione interattiva API |
| **Database PostgreSQL** | `localhost:5432` | Database relazionale |
| **pgAdmin 4** | [http://localhost:8080](http://localhost:8080) | Gestore grafico database |

---

## ⚙️ Variabili d'Ambiente (`backend/.env`)

Il backend carica le impostazioni centralizzate tramite Pydantic Settings. Le variabili richieste sono:

```env
# 1. Database PostgreSQL
DATABASE_URL=postgresql://postgres:abcd1234@db:5432/garagesync_db

# 2. Sicurezza & Token JWT
SECRET_KEY=inserisci_una_chiave_segreta_molto_lunga_e_sicura
ACCESS_TOKEN_EXPIRE_MINUTES=60

# 3. Integrazione Google Calendar OAuth 2.0
GOOGLE_CLIENT_ID=il_tuo_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=il_tuo_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5173/calendar
```

> Maggiori dettagli sulla configurazione sono disponibili in [docs/env.md](docs/env.md).

---

## 🔑 Configurazione Google Cloud Console (OAuth 2.0)

Per abilitare la sincronizzazione delle prenotazioni con Google Calendar:

1. Accedi alla [Google Cloud Console](https://console.cloud.google.com/) e crea un nuovo progetto (es. *GarageSync*).
2. Nel menu laterale, seleziona **API e servizi > Libreria** e abilita sia la **Google Calendar API** che la **Gmail API**.
3. Vai in **API e servizi > Schermata consenso OAuth**:
   - Scegli tipo utente **Esterno**.
   - Compila nome app, email di supporto e email sviluppatore.
   - Aggiungi gli ambiti (Scopes):
     * `https://www.googleapis.com/auth/calendar.events` (creazione e gestione eventi nel calendario)
     * `https://www.googleapis.com/auth/gmail.send` (invio notifiche email per le prenotazioni ai membri del gruppo)
   - **Importante:** In modalità test, vai nella scheda **Utenti di test** e aggiungi l'indirizzo Gmail con cui effettuerai il login.
4. Vai in **API e servizi > Credenziali**:
   - Clicca **Crea credenziali > ID client OAuth**.
   - Tipo di applicazione: **Applicazione Web**.
   - Nome: `GarageSync Web Client`.
   - **Origini JavaScript autorizzate:**
     * `http://localhost:5173`
   - **URI di reindirizzamento autorizzati:**
     * `http://localhost:5173/calendar`
5. Copia il **Client ID** e il **Client Secret** generati e incollali nel tuo file `backend/.env`.

---

## 🐘 Gestione Database con pgAdmin 4

Per visualizzare e ispezionare il database tramite l'interfaccia pgAdmin:

1. Apri nel browser: [http://localhost:8080](http://localhost:8080)
2. Effettua l'accesso con le credenziali predefinite:
   - **Email:** `admin@garagesync.com`
   - **Password:** `adminpassword`
3. Registra la connessione al server PostgreSQL:
   - Clicca con il tasto destro su **Servers > Register > Server...**
   - Nella scheda **General**, inserisci un nome (es. `GarageSync DB`).
   - Nella scheda **Connection**, inserisci i parametri del container:
     * **Host name/address:** `db`
     * **Port:** `5432`
     * **Maintenance database:** `garagesync_db`
     * **Username:** `postgres`
     * **Password:** `abcd1234`
   - Clicca su **Save**.

---

## 📅 Sincronizzazione Google Calendar & API

GarageSync gestisce le prenotazioni sia nel DB locale PostgreSQL che su Google Calendar:

- **Anti-collisione oraria:** il backend valida che non esistano prenotazioni sovrapposte per lo stesso veicolo (`start_time < payload.end_time AND end_time > payload.start_time`).
- **Creazione Evento:** all'inserimento di una prenotazione con sincronizzazione attiva, viene invocato `events().insert` con titolo `"Prenotazione [Veicolo] - [Utente]"` e salvato il `google_event_id`.
- **Cancellazione Evento:** se la prenotazione viene eliminata da GarageSync, il backend rimuove automaticamente l'evento anche da Google Calendar tramite `events().delete`.
- **Rinnovo Token:** se il token di accesso è scaduto, viene automaticamente rinnovato in background tramite `refresh_token` senza interruzioni per l'utente.

### Principali Endpoint API

| Categoria | Metodo | Rotta | Descrizione |
|---|---|---|---|
| **Auth** | `POST` | `/api/v1/auth/register` | Registrazione utente |
| **Auth** | `POST` | `/api/v1/auth/login` | Login con invio cookie HttpOnly JWT |
| **Auth** | `GET` | `/api/v1/auth/me` | Profilo utente loggato e stato Google |
| **OAuth** | `GET` | `/api/v1/auth/google/connect` | Genera l'URL di autorizzazione Google |
| **OAuth** | `POST` | `/api/v1/auth/google/exchange-token` | Scambio del codice OAuth e salvataggio token |
| **OAuth** | `DELETE` | `/api/v1/auth/google/disconnect` | Scollega Google Calendar dall'account |
| **Prenotazioni**| `GET` | `/api/v1/bookings/` | Elenco prenotazioni (con filtri data) |
| **Prenotazioni**| `POST` | `/api/v1/bookings/` | Crea prenotazione (con sync Google Calendar e notifiche Gmail ai membri del gruppo) |
| **Prenotazioni**| `DELETE`| `/api/v1/bookings/{id}` | Cancella prenotazione (locale + Google) |
| **Utenti** | `GET` | `/api/v1/users/me/preferences` | Legge le preferenze utente (es. notifiche email) |
| **Utenti** | `PATCH` | `/api/v1/users/me/preferences` | Aggiorna preferenze utente (attiva/disattiva notifiche email) |
| **Veicoli** | `GET` | `/api/v1/vehicles/` | Lista veicoli con coordinate GPS |
| **Gruppi** | `GET` | `/api/v1/groups/` | Lista gruppi e membri |

> Per la documentazione tecnica approfondita degli endpoint, consulta [docs/api.md](docs/api.md).

---

## 🛑 Arresto dei Container

Per arrestare i servizi conservando i dati nel volume PostgreSQL:
```bash
docker compose down
```

Per arrestare i servizi cancellando anche i volumi del database:
```bash
docker compose down -v
```
