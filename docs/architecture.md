# Architettura del Sistema e Struttura del Repository

[Torna al README principale](../README.md)

---

GarageSync adotta un'architettura client-server disaccoppiata in cui il frontend Single Page Application (SPA) e il backend REST/SSE operano in modo indipendente, integrando un database relazionale per la persistenza transazionale e servizi esterni per calendari e notifiche.

```text
+-----------------------------------------------------------------------------------+
|                                  CLIENT BROWSER                                   |
|             React 18 + Vite SPA (Desktop Sidebar / Mobile BottomNav)              |
+-----------------------------------------+-----------------------------------------+
                                          |
                    Richieste HTTP (REST) |  Cookie HttpOnly (JWT)
                    Streaming SSE (GPS)   |
                                          v
+-----------------------------------------------------------------------------------+
|                                 BACKEND FASTAPI                                   |
|   - Server ASGI Uvicorn (concorrenza asincrona)                                  |
|   - Pydantic v2 (Validazione automatica payload e serializzazione DTO)           |
|   - Dependency Injection (Sessioni DB scoped, estrazione utente JWT)             |
|   - API Routers: Auth, Users, Groups, Vehicles, Bookings, Telemetry              |
|   - TelemetryBroker: Gestione in-memory delle code SSE per ogni veicolo           |
|   - BackgroundTasks: Sincronizzazione Google Calendar e invio email              |
+--------------------+--------------------+--------------------+--------------------+
                     |                    |                    |
                     v                    v                    v
              +--------------+     +--------------+     +--------------+
              |  POSTGRESQL  |     | GOOGLE CLOUD |     | RESEND API   |
              |   Database   |     |   Calendar   |     |  Notifiche   |
              |  SQLAlchemy  |     |   OAuth 2.0  |     |  Email REST  |
              +--------------+     +--------------+     +--------------+
```

---

## 1. Motivazioni delle Scelte Tecnologiche (Trade-Off Architetturali)

In fase di progettazione, sono state valutate e confrontate diverse alternative tecnologiche per ciascun livello del sistema:

### Database: PostgreSQL vs NoSQL (MongoDB) vs SQLite
- **Perché PostgreSQL:** Il dominio di GarageSync si fonda su forti vincoli relazionali e integrità referenziale (`Utenti <-> Gruppi <-> Membri <-> Veicoli <-> Prenotazioni`). PostgreSQL garantisce consistenza ACID nativa, supporto per vincoli complessi e gestione affidabile della concorrenza multi-utente.
- **Perché non MongoDB / NoSQL:** Un database a documenti NoSQL avrebbe richiesto di gestire manualmente a livello applicativo l'integrità dei dati, i controlli sui vincoli di unicità (es. targhe, codici invito) e la prevenzione dei conflitti temporali, con alto rischio di disallineamento.
- **Perché non SQLite in produzione:** SQLite è stato impiegato unicamente per rapidi test di prototipazione locale. In un'architettura multi-container con scritture concorrenti su prenotazioni e telemetria GPS in tempo reale, SQLite presenta limiti di lock a livello di intero file database (`database is locked`), mentre PostgreSQL gestisce concorrenza a grana fine a livello di riga.

### Backend: FastAPI & Python vs Node.js / Express
- **Documentazione OpenAPI e Swagger UI automatica:** FastAPI genera nativamente lo standard OpenAPI e l'interfaccia interattiva `/docs` a partire dal codice e dai modelli Pydantic, semplificando il collaudo e l'ispezione delle API.
- **Validazione tipizzata con Pydantic:** I payload in ingresso e i dati di uscita sono validati a livello di tipo prima di entrare nella logica di business, azzerando errori da dati mancanti o malformati.
- **Ecosistema asincrono ASGI:** Grazie a Uvicorn e Starlette, FastAPI combina la sintassi pulita di Python con prestazioni di I/O asincrono competitive, ideali per lo streaming Server-Sent Events (SSE) e la gestione di Background Tasks.

### Frontend: React (SPA) con Vite vs Server-Side Rendering (Jinja2)
- **Disaccoppiamento Backend/Frontend:** L'architettura separa nettamente il backend (API stateless REST/SSE) dal frontend (Single Page Application reattiva).
- **Perché non Jinja2 (SSR monolitico):** Jinja2 impone il ricaricamento dell'intera pagina HTML a ogni interazione, rendendo l'esperienza utente frammentata e ostacolando funzionalità interattive avanzate (come il calendario interattivo FullCalendar, la mappa Leaflet con posizionamento dinamico e l'ascolto dello stream SSE di telemetria senza refresh).
- **Esperienza utente fluida:** Con React e Vite, il client scarica l'interfaccia statica una sola volta e dialoga asincronamente con il backend tramite chiamate JSON (`axios`), aggiornando solo i componenti interessati nel Virtual DOM.

---

## 2. Architettura del Backend

Il backend e implementato con FastAPI su Python 3.11 ed e progettato secondo il pattern a livelli (API Endpoints, Domain Models, Pydantic Schemas, Business Services e Core Settings):

- **Framework Web e Server ASGI:** FastAPI e Uvicorn gestiscono richieste sincrone e asincrone con elevata concorrenza e basso overhead.
- **Validazione dei Dati:** Pydantic v2 valida rigorosamente ogni payload in ingresso (date, formati email, targa, coordinate, enum), rigettando dati inconsistenti con codice 422 Unprocessable Entity prima dell'accesso alla business logic.
- **Accesso ai Dati e Connessioni:** SQLAlchemy 2.0 gestisce le sessioni di database tramite il pattern Dependency Injection (`get_db`), garantendo commit esplicito o rollback in caso di errore.
- **Autenticazione e Sicurezza:** 
  - Token JWT firmati con algoritmo HS256 (`PyJWT`).
  - Il token viene incapsulato in un cookie HTTP `access_token` con flag `HttpOnly`, `SameSite=Lax` (e `Secure=True` in ambienti di produzione HTTPS), impedendo qualsiasi lettura o furto tramite script JavaScript lato client (XSS).
  - Hashing delle password con `passlib[bcrypt]`.
- **Emissione Eventi Real-Time (SSE):** Il modulo `telemetry_broker.py` implementa un broker publish-subscribe in memoria basato su code `asyncio.Queue` per lo streaming di coordinate GPS ai client connessi.

---

## 3. Architettura del Frontend

Il frontend e una Single Page Application (SPA) realizzata con React 18 e pacchettizzata tramite Vite:

- **Build Tool:** Vite offre un ambiente di sviluppo rapido con Hot Module Replacement (HMR) e ottimizzazione dei bundle di produzione.
- **Sistema di Stile:** Tailwind CSS organizza l'interfaccia con classi atomiche e una palette coerente personalizzata (`garage.primary`, `garage.accent`, `garage.accentDark`, `garage.background`).
- **Gestione dello Stato e Sessione:**
  - `AuthContext`: Conserva i dati dell'utente autenticato e orchestra le operazioni di login, registrazione, logout e refresh automatico del profilo tramite `GET /api/v1/auth/me`.
  - Comunicazione HTTP: Axios istanziato con `withCredentials: true` per l'invio trasparente dei cookie JWT nelle chiamate asincrone.
- **Layout Responsivo Adattivo:**
  - **Mobile (< 768px):** Navigazione fissa inferiore (`BottomNav.jsx`) a 5 sezioni (Home, Gruppi, Veicoli, Calendario, Profilo) con padding inferiore calibrato.
  - **Desktop (>= 768px):** Barra laterale fissa (`DesktopSidebar.jsx`) per una fruizione confortevole su schermi ampi.
- **Componenti Specialistici:**
  - `FullCalendar`: Rendering interattivo del calendario multi-vista (griglia mensile, vista a lista) per la gestione temporale delle prenotazioni.
  - `Leaflet` / `React-Leaflet`: Mappa vettoriale basata su tile OpenStreetMap con marker personalizzati per stato e tipologia veicolo.
  - `EventSource`: Interfaccia nativa del browser per l'ascolto persistente dello stream SSE di telemetria.

---

## 4. Struttura del Repository

L'organizzazione dei file e delle cartelle all'interno del progetto e la seguente:

```text
GarageSync/
├── backend/
│   ├── alembic/                      # Script e versioni di migrazione del database
│   │   ├── versions/                 # File di migrazione progressivi
│   │   └── env.py                    # Configurazione runtime di Alembic
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py               # Dependency injection FastAPI (permessi, ruoli, utente)
│   │   │   └── endpoints/            # Router HTTP suddivisi per dominio
│   │   │       ├── auth.py           # Login, registrazione, profilo e Google OAuth
│   │   │       ├── bookings.py       # Gestione calendario e prenotazioni
│   │   │       ├── groups.py         # Creazione gruppi, inviti e gestione membri
│   │   │       ├── telemetry.py      # Ingestione GPS tracker e stream SSE
│   │   │       ├── users.py          # Preferenze utente (notifiche)
│   │   │       └── vehicles.py       # Gestione parco mezzi e geolocalizzazione
│   │   ├── core/
│   │   │   ├── config.py             # Configurazione centralizzata Pydantic Settings (.env)
│   │   │   ├── logging_config.py     # Setup logging strutturato su stdout
│   │   │   └── security.py           # Gestione JWT, hash bcrypt e dependency get_current_user
│   │   ├── db/
│   │   │   ├── init_db.py            # Inizializzazione tabelle di base
│   │   │   ├── seed.py               # Dati di test e popolamento iniziale
│   │   │   └── session.py            # Engine SQLAlchemy e SessionLocal
│   │   ├── models/
│   │   │   └── domain.py             # Modelli ORM SQLAlchemy (User, Group, Vehicle, Booking, GroupMember)
│   │   ├── schemas/                  # Modelli Pydantic di validazione richiesta e risposta (DTO)
│   │   │   ├── booking.py
│   │   │   ├── group.py
│   │   │   ├── telemetry.py
│   │   │   ├── user.py
│   │   │   └── vehicle.py
│   │   ├── services/                 # Servizi applicativi e integrazioni terze parti
│   │   │   ├── booking_service.py    # Logica di validazione conflitti orari e autisti
│   │   │   ├── email_service.py      # Invio email di notifica direttamente via Resend API REST
│   │   │   ├── google_calendar.py    # Sincronizzazione eventi Google Calendar API
│   │   │   ├── google_client.py      # Gestione credenziali e refresh token Google OAuth
│   │   │   └── telemetry_broker.py   # Broker publish-subscribe in memoria per SSE
│   │   └── utils/
│   │       └── datetime.py           # Utility per normalizzazione fusi orari UTC
│   ├── alembic.ini                   # File di configurazione Alembic
│   ├── Dockerfile                    # Definizione immagine Docker per il backend
│   ├── entrypoint.sh                 # Script di avvio container (attesa DB, migrazioni, Uvicorn)
│   ├── main.py                       # Applicazione FastAPI, middleware CORS, logging e rotte
│   └── requirements.txt              # Dipendenze Python del backend
├── frontend/
│   ├── public/
│   │   └── logo.png                  # Asset grafici pubblici
│   ├── src/
│   │   ├── assets/                   # Icone e risorse grafiche compilate
│   │   ├── components/               # Componenti riutilizzabili dell'interfaccia
│   │   │   ├── modals/               # Modali specializzati (prenotazione, gruppo, veicolo)
│   │   │   ├── BottomNav.jsx         # Barra di navigazione fissa inferiore per mobile
│   │   │   ├── DesktopSidebar.jsx    # Barra di navigazione laterale per desktop
│   │   │   ├── Modal.jsx             # Shell generica per modali con portal
│   │   │   ├── VehicleCard.jsx       # Scheda veicolo con ricezione telemetria SSE
│   │   │   ├── VehicleMap.jsx        # Componente mappa Leaflet e selettore posizione
│   │   │   └── VehicleTypeIcon.jsx   # Iconografia deterministica tipologia mezzo
│   │   ├── context/
│   │   │   └── AuthContext.jsx       # React Context per stato di autenticazione
│   │   ├── hooks/
│   │   │   ├── useAvailableDrivers.js# Hook per il recupero asincrono autisti disponibili
│   │   │   └── useGroupPermissions.js# Hook per verifica dei permessi utente nel gruppo
│   │   ├── pages/                    # Pagine principali dell'applicazione
│   │   │   ├── Auth.jsx              # Vista di login e registrazione
│   │   │   ├── Calendar.jsx          # Vista calendario con FullCalendar e bacheca turni
│   │   │   ├── Dashboard.jsx         # Dashboard riassuntiva
│   │   │   ├── Groups.jsx            # Gestione gruppi, membri, ruoli e codici invito
│   │   │   ├── Home.jsx              # Schermata principale con panoramica stato e veicoli
│   │   │   ├── Profile.jsx           # Gestione profilo utente, notifiche e Google OAuth
│   │   │   └── Vehicles.jsx          # Gestione veicoli personali e di gruppo
│   │   ├── services/
│   │   │   └── api.js                # Modulo Axios centralizzato con funzioni per endpoint
│   │   ├── App.jsx                   # Componente radice con routing condizionale
│   │   ├── index.css                 # Direttive Tailwind CSS e stili globali
│   │   └── main.jsx                  # Entry point React
│   ├── Dockerfile                    # Definizione immagine Docker per il frontend
│   ├── package.json                  # Dipendenze e script npm del frontend
│   ├── tailwind.config.js            # Configurazione estensioni tema e colori Tailwind
│   └── vite.config.js                # Configurazione server Vite e proxy API
├── docs/                             # Documentazione tecnica approfondita
├── simulator/
│   └── gps_simulator.py              # Script di simulazione dispositivo GPS hardware
├── docker-compose.yml                # Configurazione Docker Compose multi-servizio
└── README.md                         # Documentazione generale e guida all'avvio
```
