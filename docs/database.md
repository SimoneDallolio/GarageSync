# 🗄️ Database & Modelli di Dominio

[← Torna al README principale](../README.md)

---

Il database relazionale di GarageSync è basato su **PostgreSQL 15**. L'interazione con il database avviene tramite l'ORM **SQLAlchemy 2.0**, con schemi di validazione bidirezionali gestiti da **Pydantic v2**.

---

## 🏛️ Schema Entity-Relationship (ERD)

```mermaid
erDiagram
    USERS ||--o{ GROUP_MEMBERS : "partecipa"
    GROUPS ||--o{ GROUP_MEMBERS : "include"
    USERS ||--o{ VEHICLES : "possiede (personale)"
    GROUPS ||--o{ VEHICLES : "possiede (condiviso)"
    USERS ||--o{ BOOKINGS : "effettua"
    VEHICLES ||--o{ BOOKINGS : "riservato in"

    USERS {
        int id PK
        string email UK
        string hashed_password
        string full_name
        datetime created_at
        text google_tokens
        text google_access_token
        text google_refresh_token
        boolean email_notifications_enabled
    }

    GROUPS {
        int id PK
        string name
        string invite_code UK
        datetime created_at
    }

    GROUP_MEMBERS {
        int user_id PK, FK
        int group_id PK, FK
        enum role
        boolean can_add_vehicle
        boolean can_remove_vehicle
        boolean notify_on_booking
        datetime joined_at
    }

    VEHICLES {
        int id PK
        string brand
        string model
        string license_plate UK
        string vehicle_type
        string fuel_type
        date next_revision_date
        string tire_type
        json permissions
        text notes
        int owner_id FK
        int group_id FK
        float latitude
        float longitude
        string location_name
        datetime location_updated_at
    }

    BOOKINGS {
        int id PK
        int vehicle_id FK
        int user_id FK
        datetime start_time
        datetime end_time
        datetime created_at
        string google_event_id
    }
```

---

## 🚘 Modello `Vehicle` & Metadati Avanzati

Il modello `Vehicle` supporta sia veicoli personali (con `group_id = NULL` e `owner_id` valorizzato) sia veicoli assegnati a un gruppo condiviso (con `group_id` valorizzato).

### Campi Principali e Metadati Estesi
| Campo | Tipo | Descrizione | Default / Valori Ammessi |
|---|---|---|---|
| `id` | `Integer` | Identificativo univoco (PK) | Autoincrement |
| `brand` | `String(100)` | Casa automobilistica (es. Fiat, Volkswagen) | Obbligatorio |
| `model` | `String(120)` | Modello del veicolo (es. Panda, Golf) | Obbligatorio |
| `license_plate` | `String(20)` | Targa normalizzata (maiuscola, senza spazi) | Univoco, Obbligatorio |
| `vehicle_type` | `String(20)` | Categoria del mezzo | `'auto'`, `'furgone'`, `'biciclo'` |
| `fuel_type` | `String(50)` | Tipologia di alimentazione | `'benzina'`, `'diesel'`, `'gpl'`, `'metano'`, `'elettrica'`, `'ibrida'` |
| `next_revision_date` | `Date` / `DateTime` | Data programmata della prossima revisione o tagliando | Nullable (`YYYY-MM-DD`) |
| `tire_type` | `String(50)` | Dotazione pneumatici montata | `'estive'`, `'invernali'`, `'quattro_stagioni'` |
| `permissions` | `JSON` / `JSONB` | Lista permessi speciali, ZTL, contrassegni | Array di stringhe (es. `["ZTL Centro", "Area C"]`) |
| `notes` | `Text` | Informazioni e istruzioni per i membri | Nullable |
| `owner_id` | `Integer` (FK) | Utente proprietario originale | Nullable |
| `group_id` | `Integer` (FK) | Gruppo a cui il veicolo è associato | Nullable |
| `latitude` / `longitude` | `Float` | Coordinate GPS dell'ultimo parcheggio | Nullable |
| `location_name` | `String(255)` | Indirizzo o nome del luogo di parcheggio | Nullable |
| `location_updated_at` | `DateTime` | Timestamp dell'ultimo aggiornamento posizione | Nullable |

---

## ⚡ Calcolo Disponibilità Globale in Tempo Reale

Per visualizzare con precisione e senza disallineamenti di fuso orario lo stato di ogni mezzo, il backend arricchisce dinamicamente i dati del veicolo (`VehicleOut`) al momento della risposta API:

```python
class VehicleOut(BaseModel):
    # ... campi base veicolo ...
    is_available: bool = True
    current_booking: CurrentBookingInfo | None = None
    booked_by_me: bool = False
```

1. **Rilevamento Evento Attivo:** Il backend valuta le prenotazioni che intersecano l'istante attuale:
   $$\text{start\_time} \le \text{now} \le \text{end\_time}$$
2. **Resilienza ai Fusi Orari:** La query supporta sia timestamp in UTC sia in orario locale (`Europe/Rome`), evitando che la differenza tra l'ora del container e l'ora del client falsifichi la disponibilità.
3. **Esperienza Utente nei Badge:**
   - **`Disponibile`** (Verde): Nessun turno attivo.
   - **`Prenotato da te`** (Arancione): Il turno attivo appartiene all'utente loggato.
   - **`Occupato (da Nome Utente)`** (Rosso/Giallo): Il turno appartiene a un altro membro del gruppo.

---

## 🔄 Gestione Database & Migrazioni (Alembic)

GarageSync utilizza **[Alembic](https://alembic.sqlalchemy.org/)** come framework ufficiale per il versionamento e l'evoluzione dello schema relazionale su PostgreSQL. Questo approccio sostituisce interamente script DDL manuali o patch SQL inline, garantendo migrazioni tracciate, riproducibili e sicure tra ambienti di sviluppo, test e produzione.

### 1. Architettura e Integrazione
- **Pydantic Settings (`DATABASE_URL`):** In `backend/alembic/env.py`, la stringa di connessione viene letta a runtime direttamente da `app.core.config.settings.DATABASE_URL`. Non esistono credenziali o URL cablati staticamente in `alembic.ini`.
- **Rilevamento Modelli (`Base.metadata`):** `env.py` carica l'istanza `Base.metadata` da `app.models.domain`, permettendo il confronto automatico (*autogenerate*) tra lo stato dei modelli Python e lo schema effettivo del database PostgreSQL.
- **Orchestrazione Docker (`entrypoint.sh`):** All'avvio del container `garagesync_backend`, lo script di bootstrap `entrypoint.sh` garantisce la corretta sequenza di inizializzazione.

### 2. Diagramma del Ciclo di Avvio

```mermaid
sequenceDiagram
    autonumber
    actor Docker as Docker Compose
    participant Entry as entrypoint.sh
    participant DB as PostgreSQL (Port 5432)
    participant Alembic as Alembic Engine
    participant Uvicorn as Uvicorn (FastAPI)

    Docker->>Entry: Avvio Container (garagesync_backend)
    activate Entry

    loop Polling Connessione (fino a 30 tentativi)
        Entry->>DB: Handshake socket / psycopg2.connect()
        alt DB non pronto
            DB-->>Entry: Errore connessione (attesa 1s)
        else DB pronto (Healthy)
            DB-->>Entry: Connessione riuscita
        end
    end

    Note over Entry,Alembic: Applicazione Migrazioni Schema
    Entry->>Alembic: alembic upgrade head
    activate Alembic
    Alembic->>DB: Verifica tabella alembic_version
    Alembic->>DB: Esecuzione DDL revisioni pendenti
    DB-->>Alembic: Schema sincronizzato
    deactivate Alembic

    Note over Entry,Uvicorn: Avvio Server Applicativo
    Entry->>Uvicorn: exec uvicorn main:app --host 0.0.0.0 --port 8000
    deactivate Entry
    activate Uvicorn
    Uvicorn-->>Docker: API attiva e pronta (Port 8000)
```

### 3. Guida Operativa per Sviluppatori (CLI Cheatsheet)

Tutti i comandi di migrazione possono essere eseguiti direttamente tramite Docker Compose senza installare dipendenze Python sull'host:

#### Generare una nuova migrazione dopo aver modificato i modelli SQLAlchemy
Quando modifichi un modello in `backend/app/models/domain.py`, genera lo script di migrazione automatico con:
```bash
docker compose exec backend alembic revision --autogenerate -m "descrizione_della_modifica"
```
Lo script generato sarà visibile e modificabile in `backend/alembic/versions/`.

#### Applicare le migrazioni al database
Allinea il database all'ultima revisione disponibile:
```bash
docker compose exec backend alembic upgrade head
```
*(Nota: questo comando viene eseguito automaticamente da `entrypoint.sh` ad ogni riavvio del container backend).*

#### Rollback / Downgrade di una revisione
Per annullare l'ultima migrazione applicata:
```bash
docker compose exec backend alembic downgrade -1
```
Per tornare a una revisione specifica tramite hash:
```bash
docker compose exec backend alembic downgrade <revision_id>
```

#### Verificare lo stato corrente e la cronologia
Per visualizzare la revisione attualmente applicata sul database:
```bash
docker compose exec backend alembic current
```
Per visualizzare l'intera cronologia delle revisioni:
```bash
docker compose exec backend alembic history --verbose
```

---

[← Torna al README principale](../README.md)
