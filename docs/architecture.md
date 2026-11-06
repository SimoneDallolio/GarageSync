# 🏗️ Architettura & Tech Stack

[← Torna al README principale](../README.md)

---

GarageSync adotta un'architettura a microservizi leggeri interamente containerizzata tramite Docker Compose, strutturata su due livelli principali: un backend asincrono in Python (FastAPI) e una Single Page Application reattiva in JavaScript (React + Vite + Tailwind CSS).

```
+-------------------------------------------------------------------------+
|                              CLIENT BROWSER                             |
|       React 18 + Vite SPA (Desktop Sidebar / Mobile BottomNav)          |
+------------------------------------+------------------------------------+
                                     |
               HTTP REST API (JSON)  |  Cookie HttpOnly (JWT)
                                     v
+------------------------------------+------------------------------------+
|                         BACKEND FASTAPI                                 |
|   - Uvicorn ASGI Server                                                 |
|   - Pydantic v2 (Validazione e serializzazione schemi)                  |
|   - Dependency Injection (Session DB, Security/Auth)                    |
|   - Moduli Domain: Auth, Users, Groups, Vehicles, Bookings              |
|   - BackgroundTasks: Invio notifiche Gmail & Google Calendar Sync       |
+------------------+-----------------+-------------------+----------------+
                   |                 |                   |
                   v                 v                   v
            +--------------+  +--------------+   +---------------+
            |  POSTGRESQL  |  | GOOGLE CLOUD |   | STACK PLG     |
            |   Database   |  |  Calendar &  |   | Promtail ->   |
            |  Relazionale |  |  Gmail API   |   | Loki ->       |
            |  SQLAlchemy  |  |  OAuth 2.0   |   | Grafana       |
            +--------------+  +--------------+   +---------------+
```

---

## ⚙️ Backend (FastAPI & Python 3.11)

Il backend è organizzato secondo il pattern **API Layer / Domain / Core**:

- **Framework:** [FastAPI](https://fastapi.tiangolo.com/) con server ASGI [Uvicorn](https://www.uvicorn.org/).
- **Validazione & Schemi:** [Pydantic v2](https://docs.pydantic.dev/) garantisce type-safety e validazione dichiarativa degli input/output.
- **ORM & DB Layer:** [SQLAlchemy 2.0](https://www.sqlalchemy.org/) con pooling connessioni verso PostgreSQL e driver `psycopg2-binary`.
- **Autenticazione & Sicurezza:**
  * Algoritmo `HS256` per la firma dei JSON Web Token (JWT).
  * Gestione dei token tramite cookie **HttpOnly, SameSite=Lax** per massima protezione contro attacchi XSS.
  * Hashing delle password con `passlib[bcrypt]`.
- **Integrazioni Esterne (Google Workspace APIs):**
  * **OAuth 2.0 Flow:** Autorizzazione granulare per sincronizzazione su Google Calendar e invio notifiche RFC 2822 tramite Gmail API.
  * Gestione e rinnovo automatico dei token di accesso via `refresh_token`.

### Struttura Directory Backend
```
backend/
├── app/
│   ├── api/v1/endpoints/  # Controller REST (auth, users, groups, vehicles, bookings)
│   ├── core/              # Configurazione Pydantic Settings, Security, Logging
│   ├── db/                # Session factory SQLAlchemy e script di seed
│   ├── models/            # Modelli ORM (domain.py)
│   ├── schemas/           # Schemi Pydantic per DTO e risposte API
│   └── services/          # Client API Google Calendar e Gmail
├── main.py                # Entrypoint applicativo FastAPI e CORS middleware
└── Dockerfile             # Immagine container Python 3.11-slim
```

---

## 🎨 Frontend (React 18, Vite & Tailwind CSS)

Il frontend è un'applicazione reattiva Single Page Application (SPA):

- **Build Tool:** [Vite](https://vitejs.dev/) con Hot Module Replacement (HMR) istantaneo.
- **UI Framework & Styling:** [Tailwind CSS](https://tailwindcss.com/) per un design system pulito basato sulla palette istituzionale *GarageSync* (blu petrolio, accenti ciano, sfondi slate).
- **Design Responsive & Multi-Device:**
  * **Mobile (< 768px):** Navigazione fissa inferiore (`BottomNav`) a 5 tab (`Home`, `Gruppi`, `Veicoli`, `Calendario`, `Profilo`).
  * **Desktop & Tablet (≥ 768px):** Barra laterale fissa (`DesktopSidebar`) con visualizzazione estesa e layout multi-colonna.
- **Componenti Interattivi Principali:**
  * **FullCalendar:** Calendario mensile interattivo per la pianificazione dei turni con filtri colore deterministici per veicolo.
  * **Leaflet & React-Leaflet:** Mappe interattive basate su cartografia libera OpenStreetMap per la geolocalizzazione GPS e la selezione del punto di parcheggio.
  * **Modal Portal:** Modali renderizzati direttamente a livello di root (`createPortal`) con backdrop `backdrop-blur-sm`, blocco dello scroll del body (`overflow-hidden`) e chiusura con tasto ESC o click esterno.

### Struttura Directory Frontend
```
frontend/
├── src/
│   ├── assets/            # Loghi e risorse statiche
│   ├── components/        # Modale, Navbar, Sidebar, Mappa Leaflet, Icone
│   ├── context/           # AuthContext per stato utente globale e refresh token
│   ├── pages/             # Viste applicative (Home, Groups, Vehicles, Calendar, Profile, Auth)
│   ├── services/          # Client Axios configurato con intercettori
│   ├── App.jsx            # Routing logico e gestione sessione
│   └── main.jsx           # Mount React nel DOM
└── Dockerfile             # Container Node.js per sviluppo e build
```

---

[← Torna al README principale](../README.md)
