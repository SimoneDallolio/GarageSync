# GarageSync

GarageSync è una piattaforma web moderna per la gestione e condivisione di veicoli personali e di gruppo (famiglie, associazioni, aziende o gruppi di amici). Include gestione ruoli e permessi, geolocalizzazione dei veicoli su mappa interattiva OpenStreetMap, prenotazioni con verifica anti-sovrapposizione, invio notifiche email tramite **Gmail API** e sincronizzazione bidirezionale con **Google Calendar API**.

---

## 🛠️ Stack Tecnologico & Architettura

L'applicazione è interamente containerizzata tramite Docker Compose e si articola sui seguenti componenti:

- **Backend API:** [FastAPI](https://fastapi.tiangolo.com/) (Python 3.11) con architettura asincrona, validazione dati tramite schemi Pydantic v2 e documentazione OpenAPI/Swagger interattiva.
- **ORM & Database:** [SQLAlchemy 2.0](https://www.sqlalchemy.org/) con [PostgreSQL 15](https://www.postgresql.org/) persistente su volume Docker; driver ad alte prestazioni `psycopg2-binary`.
- **Frontend SPA:** [React 18](https://react.dev/) + [Vite](https://vitejs.dev/) + [Tailwind CSS](https://tailwindcss.com/), design responsive mobile-first con gestione stato globale tramite Context API.
- **Mappe & Geolocalizzazione:** [Leaflet](https://leafletjs.com/) e `react-leaflet` su cartografia libera [OpenStreetMap](https://www.openstreetmap.org/) con posizionamento GPS e geocoding inverso.
- **Integrazione Google Workspace (Calendar & Gmail):** Google APIs Client Library (`google-auth`, `google-auth-oauthlib`, `google-api-python-client`) con flusso OAuth 2.0 per sincronizzare automaticamente le prenotazioni su Google Calendar e inviare notifiche email ai membri del gruppo tramite Gmail API.
- **Amministrazione DB:** [pgAdmin 4](https://www.pgadmin.org/) interfaccia grafica web integrata per ispezione e query sul database.
- **Logging & Osservabilità (Stack PLG):** I log applicativi sono emessi su `stdout` in formato strutturato e raccolti tramite **Promtail**, aggregati da **Loki** e visualizzati/interrogati su dashboard interattive **Grafana**.

---

## 🚀 Avvio Rapido con Docker Compose

### Prerequisiti
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (o Docker Engine + Compose) installato e in esecuzione.

### 1. Configurazione Variabili d'Ambiente
Crea il file `.env` all'interno della cartella `backend/`:
```bash
# Esempio configurazione backend/.env
DATABASE_URL=postgresql://postgres:abcd1234@db:5432/garagesync_db
SECRET_KEY=secret_key_molto_lunga_e_sicura
ACCESS_TOKEN_EXPIRE_MINUTES=60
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
| **Grafana (Logs UI)** | [http://localhost:3000](http://localhost:3000) | Dashboard e analisi log (admin / admin) |
| **Loki** | [http://localhost:3100](http://localhost:3100) | Endpoint aggregatore log Loki |

---

## ⚙️ Variabili d'Ambiente (`backend/.env`)

Il backend carica le impostazioni centralizzate tramite Pydantic Settings. Le variabili richieste sono:

```env
# 1. Database PostgreSQL
DATABASE_URL=postgresql://postgres:abcd1234@db:5432/garagesync_db

# 2. Sicurezza & Token JWT
SECRET_KEY=inserisci_una_chiave_segreta_molto_lunga_e_sicura
ACCESS_TOKEN_EXPIRE_MINUTES=60

# 3. Integrazione Google OAuth 2.0 (Calendar & Gmail)
GOOGLE_CLIENT_ID=il_tuo_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=il_tuo_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5173/calendar
OAUTHLIB_RELAX_TOKEN_SCOPE=1
```

> Maggiori dettagli sulla configurazione sono disponibili in [docs/env.md](docs/env.md).

---

## 🔑 Configurazione Google Cloud Console (OAuth 2.0)

Per abilitare la sincronizzazione delle prenotazioni con Google Calendar e le notifiche email via Gmail API:

1. Accedi alla [Google Cloud Console](https://console.cloud.google.com/) e crea un nuovo progetto (es. *GarageSync*).
2. Nel menu laterale, seleziona **API e servizi > Libreria** e abilita sia la **Google Calendar API** che la **Gmail API**.
3. Vai in **API e servizi > Schermata consenso OAuth**:
   - Scegli tipo utente **Esterno**.
   - Compila nome app, email di supporto e email sviluppatore.
   - Aggiungi gli ambiti (Scopes) richiesti:
     * `https://www.googleapis.com/auth/calendar.events` (creazione e gestione eventi nel calendario, inclusi invitati del gruppo)
     * `https://www.googleapis.com/auth/gmail.send` (invio notifiche email per le prenotazioni ai membri del gruppo)
   - **Importante:** In modalità test, vai nella scheda **Utenti di test** e aggiungi gli indirizzi Gmail degli utenti con cui effettuerai i test.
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

## 🗄️ Modelli Dati & Schema Database

### 1. Modello Veicoli (`Vehicle`)
I veicoli supportano la differenziazione per tipologia e localizzazione geografica:
- `vehicle_type`: Enum/Stringa tra:
  - `'auto'`: Autovettura (con icona auto dedicata)
  - `'furgone'`: Furgone o mezzo commerciale (con icona furgone dedicata)
  - `'biciclo'`: Moto, scooter o bicicletta (con icona due ruote dedicata)
- `latitude`, `longitude`, `location_name`: Coordinate geografiche per la visualizzazione su mappa Leaflet e geocoding.
- `owner_id` e opzionale `group_id`: Proprietà personale o associazione a un gruppo.

### 2. Modello Utente (`User`) e Preferenze Notifiche
- `email_notifications_enabled` (boolean, predefinito `True`): Preferenza utente per la ricezione o meno di notifiche email per le prenotazioni dei veicoli di gruppo.
- `google_tokens`: Oggetto JSON contenente `access_token`, `refresh_token` e `scopes` effettivamente concessi dall'utente durante il flusso OAuth.
- Campi calcolati lato schema API (`UserOut`):
  - `is_calendar_connected`: `True` se l'utente ha concesso lo scope `calendar.events`.
  - `is_gmail_connected`: `True` se l'utente ha concesso lo scope `gmail.send`.

---

## 📅 Sincronizzazione Google Calendar & Notifiche Gmail

GarageSync coordina le prenotazioni in modo integrato:

- **Anti-collisione oraria:** il backend valida che non esistano prenotazioni sovrapposte per lo stesso veicolo (`start_time < payload.end_time AND end_time > payload.start_time`).
- **Creazione Evento con Invitati:** all'inserimento di una prenotazione, viene invocato `events().insert` con titolo `"Prenotazione [Veicolo] - [Utente]"`, `attendees` contenente gli indirizzi email di tutti i membri del gruppo e `sendUpdates='all'` per aggiornare automaticamente le agende di gruppo.
- **Invio Notifiche Email via Gmail API:** tramite `BackgroundTasks` di FastAPI, all'atto della prenotazione viene generato un messaggio formattato RFC 2822 inviato a tutti i membri del gruppo con preferenza attiva `email_notifications_enabled == True`.
- **Cancellazione Evento:** se la prenotazione viene eliminata da GarageSync, il backend rimuove automaticamente l'evento anche da Google Calendar tramite `events().delete`.
- **Rinnovo Token:** se il token di accesso è scaduto, viene automaticamente rinnovato in background tramite `refresh_token` senza interruzioni per l'utente.

### Principali Endpoint API

| Categoria | Metodo | Rotta | Descrizione |
|---|---|---|---|
| **Auth** | `POST` | `/api/v1/auth/register` | Registrazione utente |
| **Auth** | `POST` | `/api/v1/auth/login` | Login con invio cookie HttpOnly JWT |
| **Auth** | `GET` | `/api/v1/auth/me` | Profilo utente loggato e stati connessione Google |
| **OAuth** | `GET` | `/api/v1/auth/google/connect` | Genera l'URL di autorizzazione Google (supporta `service=calendar` o `service=gmail`) |
| **OAuth** | `POST` | `/api/v1/auth/google/exchange-token` | Scambio del codice OAuth e salvataggio token |
| **OAuth** | `POST` | `/api/v1/auth/google/disconnect-calendar` | Scollega Google Calendar dall'account |
| **OAuth** | `POST` | `/api/v1/auth/google/disconnect-gmail` | Scollega Gmail dall'account |
| **OAuth** | `POST` / `DELETE` | `/api/v1/auth/google/disconnect` | Revoca e rimozione totale delle integrazioni Google |
| **Prenotazioni**| `GET` | `/api/v1/bookings/` | Elenco prenotazioni (con filtri data) |
| **Prenotazioni**| `POST` | `/api/v1/bookings/` | Crea prenotazione (sync Google Calendar + notifiche Gmail) |
| **Prenotazioni**| `DELETE`| `/api/v1/bookings/{id}` | Cancella prenotazione (locale + Google) |
| **Utenti** | `GET` | `/api/v1/users/me/preferences` | Legge le preferenze utente (es. notifiche email) |
| **Utenti** | `PATCH` | `/api/v1/users/me/preferences` | Aggiorna preferenze utente (`email_notifications_enabled`) |
| **Veicoli** | `GET` | `/api/v1/vehicles/` | Lista veicoli con coordinate GPS e `vehicle_type` |
| **Veicoli** | `POST` | `/api/v1/vehicles/` | Registra nuovo veicolo (`auto`, `furgone`, `biciclo`) |
| **Gruppi** | `GET` | `/api/v1/groups/` | Lista gruppi e membri |

> Per la documentazione tecnica approfondita degli endpoint, consulta [docs/api.md](docs/api.md).

---

## 🎨 Interfaccia Utente & Navigazione

L'interfaccia utente è ottimizzata per l'uso mobile e desktop con navigazione fissa inferiore:
- **Navbar inferiore a 5 voci:** `Home`, `Gruppi`, `Veicoli`, `Calendario`, `Profilo`.
- **Pagina Calendario:** Layout riprogettato con intestazione standard, griglia mensile interattiva FullCalendar in alto e Bacheca / Agenda cronologica sottostante, entrambe sincronizzate con il filtro veicoli della Legenda.
- **Pagina Profilo:** Gestione delle preferenze di notifica e due card distinte per la gestione indipendente di Google Calendar e Gmail API con pulsanti dedicati di connessione e disconnessione.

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

## 🛑 Arresto dei Container

Per arrestare i servizi conservando i dati nel volume PostgreSQL:
```bash
docker compose down
```

Per arrestare i servizi cancellando anche i volumi del database:
```bash
docker compose down -v
```
