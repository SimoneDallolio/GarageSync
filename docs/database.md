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

[← Torna al README principale](../README.md)
