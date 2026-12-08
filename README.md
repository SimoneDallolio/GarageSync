# GarageSync

GarageSync e un'applicazione web per la gestione condivisa di veicoli, gruppi, prenotazioni e posizione dei mezzi. La piattaforma consente a famiglie, coinquilini, associazioni e team aziendali di coordinare l'utilizzo di una flotta comune, prevenire sovrapposizioni orarie, visualizzare la posizione geografica in tempo reale e mantenere allineati i calendari personali.

---

## A. Obiettivo e Problema Risolto dall'Applicazione

### Problema Pratico
Nelle realta in cui piu persone condividono uno o piu veicoli (famiglie numerose, coinquilini, associazioni di volontariato o piccole imprese), la gestione quotidiana presenta criticita ricorrenti:
- **Prenotazioni sovrapposte e conflitti orari:** assenza di un sistema centralizzato che verifichi la disponibilita prima di occupare un mezzo, provocando sovrapposizioni e disservizi.
- **Tracciamento dell'utilizzo e disponibilita dei conducenti:** difficolta nel sapere chi sta utilizzando un mezzo in un dato momento o se un autista designato e gia occupato per un altro tragitto.
- **Localizzazione del veicolo:** perdita di tempo nel localizzare dove e stato parcheggiato il veicolo dall'ultimo utilizzatore.
- **Scadenze manutentive disordinate:** difficolta nel monitorare scadenze di revisione, tagliandi, cambio pneumatici e permessi ZTL tra diversi utilizzatori.

### Soluzione Implementata in GarageSync
GarageSync risolve queste problematiche mediante:
- **Gestione Gruppi e Ruoli Granulari:** creazione di gruppi con codici di invito univoci e gestione accessi basata su ruoli (`Admin`, `Membro` e `Driver`/autista), con permessi specifici per l'aggiunta o la rimozione di veicoli.
- **Calendario Condiviso con Controllo Conflitti:** bacheca turni e griglia mensile interattiva con validazione vincolante lato server che impedisce sovrapposizioni orarie sia sul veicolo sia sul conducente selezionato.
- **Sincronizzazione Automatica con Google Calendar:** esportazione e allineamento bidirezionale degli eventi sul calendario personale dell'utente e inserimento dei membri del gruppo come partecipanti.
- **Notifiche Email di Gruppo:** avviso asincrono ai membri del gruppo all'inserimento o modifica di una prenotazione, con preferenze attivabili a livello di singolo profilo.
- **Localizzazione e Telemetria in Tempo Reale:** registrazione delle coordinate GPS dell'ultimo parcheggio su cartografia interattiva e streaming continuo dei movimenti del mezzo tramite Server-Sent Events (SSE).

---

## B. Architettura e Stack Tecnologico Scelto

Il sistema adotta un'architettura client-server disaccoppiata:
- **Frontend Single Page Application (SPA):** interfaccia utente modulare per la navigazione fluida e l'aggiornamento dinamico dello stato.
- **Backend REST API:** server asincrono ad alte prestazioni responsabile dell'autenticazione, della logica di business e della validazione dei dati.
- **Canale Unidirezionale Server-Sent Events (SSE):** connessione persistente per lo streaming in tempo reale delle coordinate geografiche dai dispositivi di bordo al browser.
- **Database Relazionale:** persistenza con vincoli di integrita referenziale per garantire la coerenza tra utenti, gruppi, veicoli e intervalli temporali.

### Stack Tecnologico e Motivazioni Tecniche

| Componente | Tecnologia Adottata | Motivazione Tecnica Concreta |
|---|---|---|
| **Frontend Framework** | React 18 | Architettura a componenti riutilizzabili, gestione dichiarativa dello stato e aggiornamento selettivo del DOM per interfacce dense di dati. |
| **Build Tool Frontend** | Vite 6 | Tempi di avvio e Hot Module Replacement (HMR) istantanei rispetto ai tradizionali bundler, con compilazione di produzione ottimizzata tramite Rollup. |
| **CSS & Styling** | Tailwind CSS 3 | Approccio utility-first che garantisce coerenza grafica, assenza di fogli di stile ridondanti e supporto nativo al responsive design per dispositivi mobili. |
| **Pianificazione Turni** | FullCalendar 6 | Gestione nativa di viste mensili, giornaliere e liste, ottimizzato per il rendering fluido di eventi multi-giorno con gestione fusi orari. |
| **Mappe e Cartografia** | Leaflet 1.9 & React-Leaflet 4 | Libreria di mapping leggera e performante basata su OpenStreetMap; evita costi di licenza o chiavi API proprietarie di terze parti. |
| **Iconografia** | Lucide React | Set di icone coerenti in formato SVG scalabile, senza impatto sulle prestazioni di caricamento. |
| **Client HTTP** | Axios 1.7 | Gestione uniforme delle chiamate asincrone con supporto nativo per l'invio automatico dei cookie HTTP (`withCredentials: true`). |
| **Backend Framework** | FastAPI (Python 3.11) | Framework moderno basato su standard OpenAPI, server ASGI asincrono Uvicorn e serializzazione dichiarativa con Pydantic v2. |
| **Database & ORM** | PostgreSQL 15 & SQLAlchemy 2.0 | Integrita referenziale solida, gestione transazionale delle prenotazioni e prevenzione nativa delle race condition su vincoli temporali. |
| **Migrazioni Schema** | Alembic 1.14 | Versionamento deterministico e tracciabile dello schema del database integrato nel ciclo di avvio del container. |
| **Autenticazione** | JWT (`PyJWT`) & Cookie `HttpOnly` | Token firmati con algoritmo HS256 e veicolati in cookie `HttpOnly` per proteggere la sessione contro attacchi XSS. |
| **Aggiornamenti Real-Time** | Server-Sent Events (SSE) | Scelta preferita a WebSocket o polling: il flusso dati GPS e unidirezionale (server-to-client), viaggia su HTTP standard e supporta nativamente la riconnessione automatica del browser. |
| **Integrazione Calendario** | Google Calendar API (OAuth 2.0) | Permette agli utenti di visualizzare i turni sui propri dispositivi personali senza installare applicazioni dedicate. |
| **Notifiche Email** | Resend REST API | Invio transazionale asincrono direttamente alle API REST di Resend con autenticazione `Bearer <RESEND_API_KEY>` e mittente verificato `GarageSync <notifiche@garagesync.it>`. |
| **Containerizzazione** | Docker & Docker Compose | Isolamento completo dei servizi con volumi nominati persistenti per un ambiente riproducibile. |

---

## C. Istruzioni di Installazione e Avvio

### Prerequisiti Software
- **Modalita Container (Consigliata):** Docker e Docker Compose installati sulla macchina host.
- **Modalita Locale (Sviluppo Diretto):**
  - Node.js (versione 18 LTS o superiore) con npm
  - Python (versione 3.11 o superiore)
  - Un'istanza attiva di PostgreSQL 15

### 1. Configurazione delle Variabili d'Ambiente
Prima di avviare il sistema, creare il file di configurazione `backend/.env` contenente le variabili d'ambiente necessarie:

```bash
# Creazione del file backend/.env
# Inserire i parametri indicati di seguito nel file backend/.env
```

Parametri configurabili in `backend/.env`:
- `DATABASE_URL`: stringa di connessione a PostgreSQL (`postgresql://postgres:abcd1234@db:5432/garagesync_db` per Docker, oppure `localhost:5432` per esecuzione diretta).
- `SECRET_KEY`: stringa alfanumerica sicura utilizzata per firmare i token JWT della sessione.
- `ACCESS_TOKEN_EXPIRE_MINUTES`: durata di validita del token di accesso in minuti (predefinito: `10080`, pari a 7 giorni).
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`: credenziali OAuth 2.0 generate nella Google Cloud Console per la sincronizzazione del calendario.
- `GOOGLE_REDIRECT_URI`: URL di callback OAuth impostato su `http://localhost:5173/calendar`.
- `RESEND_API_KEY`: chiave API di Resend (formato `re_...`) per l'invio delle notifiche email con mittente `GarageSync <notifiche@garagesync.it>`.

---

### 2. Avvio Rapido con Docker Compose (Metodo Consigliato)

Dalla cartella principale del repository:

```bash
# Avvio di tutti i container in background
docker compose up -d

# Visualizzazione dei log del backend
docker compose logs -f backend
```

All'avvio, il container backend esegue automaticamente lo script `entrypoint.sh` che attende la disponibilita del database PostgreSQL ed esegue le migrazioni Alembic (`alembic upgrade head`) prima di avviare Uvicorn.

Per popolare il database con un profilo e un gruppo di test predefiniti:
```bash
docker compose exec backend python -m app.db.seed
```
Credenziali demo create:
- **Email:** `test@garagesync.com`
- **Password:** `password123`
- **Gruppo:** `GarageSync Team` (Codice invito: `SYNC2026`)

#### Indirizzi dei Servizi Locali:
- **Applicazione Web Frontend:** [http://localhost:5173](http://localhost:5173)
- **Documentazione Swagger UI Backend:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Gestione Database (pgAdmin 4):** [http://localhost:8080](http://localhost:8080) (credenziali: `admin@garagesync.com` / `adminpassword`)
- **Dashboard Log Grafana:** [http://localhost:3000](http://localhost:3000) (credenziali: `admin` / `admin`)

---

### 3. Avvio in Ambiente Locale (Senza Docker)

#### Avvio del Backend:
```bash
cd backend

# Creazione e attivazione virtual environment
python -m venv venv
# Su Windows:
.\venv\Scripts\activate
# Su Linux/macOS:
source venv/bin/activate

# Installazione dipendenze
pip install -r requirements.txt

# Esecuzione migrazioni del database
alembic upgrade head

# Avvio del server FastAPI con auto-reload
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

#### Avvio del Frontend:
```bash
cd frontend

# Installazione dipendenze
npm install

# Avvio server di sviluppo Vite
npm run dev
```

Per compilare la versione ottimizzata di produzione del frontend:
```bash
npm run build
```

---

## D. Indice della Documentazione Tecnica

La documentazione dettagliata di ciascun modulo e consultabile nella cartella `docs/`:

1. [Architettura del Sistema e Struttura del Repository](docs/architecture.md)
   Descrizione dei livelli software, flusso delle richieste, pattern architetturali e mappatura dei file.
2. [Modello Dati e Schema del Database](docs/database.md)
   Diagramma Entity-Relationship, tabelle, chiavi, vincoli di integrita e migrazioni con Alembic.
3. [API REST e Autenticazione](docs/api.md)
   Elenco delle rotte REST, autenticazione JWT su cookie HttpOnly, controllo degli accessi RBAC e logica di prevenzione conflitti.
4. [Aggiornamenti Real-Time tramite Server-Sent Events (SSE)](docs/realtime_sse.md)
   Funzionamento dell'endpoint SSE, gestione delle code broadcast con TelemetryBroker e integrazione del client React.
5. [Integrazioni Esterne](docs/integrations.md)
   Dettagli sull'integrazione Google Calendar (OAuth 2.0), notifiche email dirette via Resend API e mappe interattive con Leaflet.
6. [Interfaccia Utente e Organizzazione Responsive](docs/ui_ux.md)
   Struttura delle pagine, componenti modali con React Portals, navigazione mobile-first e design system Tailwind.
7. [Infrastruttura Docker e Gestione Volumi](docs/docker_volumes.md)
   Configurazione dei servizi multi-container e persistenza dei dati con named volumes.
8. [Variabili d'Ambiente e Configurazione](docs/env.md)
   Specifiche dettagliate di tutte le variabili d'ambiente per il backend e i servizi di supporto.
9. [Logging e Osservabilita con Stack PLG](docs/logging_plg.md)
   Architettura di raccolta log con Promtail, indicizzazione con Loki e dashboard di consultazione in Grafana.

---

### Dichiarazione uso di AI
Dichiaro che per la realizzazione del presente progetto software mi sono avvalso dell'ausilio dei seguenti strumenti di Intelligenza Artificiale Generativa:
- **Antigravity**: utilizzato come affiancamento per ricevere spiegazioni tecniche sul codice, suggerimenti mirati durante il coding e supporto nella fase di redesign grafico dell'interfaccia utente del frontend.

L'architettura del software, l'implementazione della logica di business, la modellazione del database e le scelte progettuali (tra cui il sistema di telemetria live tramite SSE, la gestione dei permessi RBAC, i flussi di autenticazione JWT/OAuth 2.0 e l'infrastruttura di monitoring) rimangono interamente frutto del mio lavoro e della mia elaborazione originale.

Dichiaro di aver compreso, verificato e testato personalmente ogni parte del codice integrato nel progetto, assumendomi la piena e personale responsabilità dell'opera presentata.