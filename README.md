# GarageSync

GarageSync è una piattaforma web moderna per la gestione e prenotazione condivisa di veicoli aziendali, associativi o di gruppo. Offre controllo dei permessi basato su ruoli, posizionamento GPS su cartografia OpenStreetMap, prenotazioni con controllo dei conflitti in tempo reale, sincronizzazione bidirezionale con **Google Calendar API**, notifiche email tramite **Gmail API** e stack di osservabilità containerizzato **PLG (Promtail, Loki, Grafana)**.

---

## 🛠️ Tech Stack

- **Backend:** [FastAPI](https://fastapi.tiangolo.com/) (Python 3.11), Uvicorn, Pydantic v2.
- **Frontend:** [React 18](https://react.dev/), [Vite](https://vitejs.dev/), [Tailwind CSS](https://tailwindcss.com/), FullCalendar, Leaflet.
- **Database:** [PostgreSQL 15](https://www.postgresql.org/), [SQLAlchemy 2.0](https://www.sqlalchemy.org/).
- **Integrazioni Esterne:** Google Calendar API & Gmail API (OAuth 2.0).
- **Osservabilità & Logging:** Stack PLG ([Promtail](https://grafana.com/docs/loki/latest/send-data/promtail/) + [Loki](https://grafana.com/oss/loki/) + [Grafana](https://grafana.com/oss/grafana/)).
- **Infrastruttura:** [Docker Compose](https://docs.docker.com/compose/) con volumi nominati persistenti.

---

## 🚀 Quick Start

### 1. Avvio dei Servizi Docker
Dalla radice del progetto:
```bash
# Avvio di tutti i container in background
docker compose up -d
```

### 2. Porte e Indirizzi Locali

| Servizio | URL Locale | Descrizione | Credenziali Predefinite |
|---|---|---|---|
| **Frontend Web** | [http://localhost:5173](http://localhost:5173) | Interfaccia utente React SPA | — |
| **Backend REST API** | [http://localhost:8000](http://localhost:8000) | Server API FastAPI | — |
| **Swagger UI** | [http://localhost:8000/docs](http://localhost:8000/docs) | Documentazione OpenAPI interattiva | — |
| **Grafana Logs** | [http://localhost:3000](http://localhost:3000) | Dashboard e interrogazione log Loki | `admin` / `admin` |
| **pgAdmin 4** | [http://localhost:8080](http://localhost:8080) | Interfaccia grafica di gestione DB | `admin@garagesync.com` / `adminpassword` |
| **Loki Engine** | [http://localhost:3100](http://localhost:3100) | Ingestore e archivio log PLG | — |

### 3. Popolamento Dati Demo (Opzionale)
```bash
docker compose exec backend python -m app.db.seed
```
Dati di test creati:
- **Email:** `test@garagesync.com` | **Password:** `password123`
- **Gruppo:** `GarageSync Team` (Codice invito: `SYNC2026`)

---

## 📚 Indice della Documentazione

Approfondimenti tecnici e guide dettagliate disponibili nella cartella [`docs/`](docs/):

- 🏗️ **[Architettura e Tech Stack](docs/architecture.md):**  
  Panoramica strutturale del progetto, diagramma architetturale, design del backend asincrono FastAPI e dell'interfaccia React responsive multi-device.

- 🗄️ **[Database, Modelli & Migrazioni (Alembic)](docs/database.md):**  
  Schema Entity-Relationship, struttura delle tabelle PostgreSQL, metadati estesi dei veicoli, calcolo della disponibilità in tempo reale e gestione delle migrazioni con **Alembic** e `entrypoint.sh`.

- 📊 **[Logging & Monitoring (PLG)](docs/logging_plg.md):**  
  Guida all'integrazione di Promtail, Loki e Grafana per la raccolta in tempo reale dei log applicativi emessi su `stdout` ed esempi di query LogQL.

- 🐳 **[Infrastruttura Docker & Volumi](docs/docker_volumes.md):**  
  Configurazione dei 7 microservizi, mappatura delle porte e gestione dei named volumes persistenti (`postgres_data`, `grafana_data`, `pgadmin_data`, `frontend_node_modules`, `loki_data`).

- 🔌 **[Documentazione API & Flusso Google OAuth](docs/api.md):**  
  Specifiche degli endpoint REST e integrazione Google Calendar & Gmail API.

- ⚙️ **[Variabili d'Ambiente](docs/env.md):**  
  Dettaglio di tutti i parametri di configurazione e template `.env`.
