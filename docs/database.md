# Modello Dati e Schema del Database

[Torna al README principale](../README.md)

---

GarageSync utilizza un database relazionale **PostgreSQL 15**, gestito a livello applicativo tramite l'ORM **SQLAlchemy 2.0** e versionato con **Alembic**.

La scelta del database relazionale e motivata dalla forte interdipendenza tra utenti, gruppi di condivisione, ruoli con permessi granulari, veicoli e intervalli temporali di prenotazione con vincoli di non sovrapposizione.

---

## 1. Diagramma Entita-Relazione (ERD)

```mermaid
erDiagram
    USERS ||--o{ GROUP_MEMBERS : "partecipa come"
    GROUPS ||--o{ GROUP_MEMBERS : "contiene"
    USERS ||--o{ VEHICLES : "possiede (personale)"
    GROUPS ||--o{ VEHICLES : "gestisce (condiviso)"
    USERS ||--o{ BOOKINGS : "prenota"
    USERS ||--o{ BOOKINGS : "assegnato come autista"
    VEHICLES ||--o{ BOOKINGS : "occupato da"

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
        boolean can_create_groups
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
        group_role role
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
        string notes
        string fuel_type
        datetime next_revision_date
        string tire_type
        json permissions
        int owner_id FK
        int group_id FK
        float latitude
        float longitude
        string location_name
        datetime location_updated_at
        string device_uid UK
        string device_api_key
    }

    BOOKINGS {
        int id PK
        int vehicle_id FK
        int user_id FK
        int driver_id FK
        datetime start_time
        datetime end_time
        datetime created_at
        string google_event_id
    }
```

---

## 2. Dettaglio delle Entita e dei Campi

### Tabella `users`
Rappresenta gli account registrati sulla piattaforma.

| Colonna | Tipo | Vincoli | Descrizione |
|---|---|---|---|
| `id` | `Integer` | Primary Key, Index | Identificativo univoco progressivo dell'utente. |
| `email` | `String(255)` | Unique, Index, Not Null | Indirizzo email normalizzato e validato per il login. |
| `hashed_password` | `String(255)` | Not Null | Hash crittografico della password (generato con bcrypt). |
| `full_name` | `String(255)` | Not Null | Nome e cognome visibili negli elenchi e nelle prenotazioni. |
| `created_at` | `DateTime` | Not Null, Default UTC | Data e ora di registrazione. |
| `google_tokens` | `Text` | Nullable | Serializzazione JSON dei token OAuth 2.0 (access, refresh, scopes). |
| `google_access_token` | `Text` | Nullable | Token di accesso Google per chiamate API Calendar. |
| `google_refresh_token` | `Text` | Nullable | Token di rinnovo a lungo termine per offline access Google. |
| `email_notifications_enabled` | `Boolean` | Not Null, Default `True` | Preferenza globale per la ricezione di email di notifica. |
| `can_create_groups` | `Boolean` | Not Null, Default `True` | Flag di abilitazione per la creazione di nuovi gruppi. |

### Tabella `groups`
Rappresenta un nucleo collaborativo (famiglia, coinquilini, associazione, team aziendale).

| Colonna | Tipo | Vincoli | Descrizione |
|---|---|---|---|
| `id` | `Integer` | Primary Key, Index | Identificativo univoco del gruppo. |
| `name` | `String(120)` | Not Null | Nome descrittivo assegnato al gruppo. |
| `invite_code` | `String(64)` | Unique, Index, Not Null | Codice alfanumerico generato casualmente per l'accesso dei membri. |
| `created_at` | `DateTime` | Not Null, Default UTC | Data e ora di creazione del gruppo. |

### Tabella `group_members`
Tabella di associazione molti-a-molti tra `users` e `groups`, arricchita con ruoli e permessi specifici.

| Colonna | Tipo | Vincoli | Descrizione |
|---|---|---|---|
| `user_id` | `Integer` | PK, FK -> `users.id` ON DELETE CASCADE | Riferimento all'utente membro. |
| `group_id` | `Integer` | PK, FK -> `groups.id` ON DELETE CASCADE | Riferimento al gruppo di appartenenza. |
| `role` | `Enum('ADMIN', 'MEMBER', 'DRIVER')` | Not Null, Default `MEMBER` | Ruolo operativo dell'utente nel gruppo. |
| `can_add_vehicle` | `Boolean` | Not Null, Default `False` | Permesso granulare di associare veicoli al gruppo. |
| `can_remove_vehicle` | `Boolean` | Not Null, Default `False` | Permesso granulare di disassociare veicoli dal gruppo. |
| `notify_on_booking` | `Boolean` | Default `True` | Preferenza di notifica per prenotazioni all'interno del gruppo. |
| `joined_at` | `DateTime` | Not Null, Default UTC | Data e ora di adesione al gruppo. |

### Tabella `vehicles`
Rappresenta i mezzi gestiti. Un veicolo puo essere personale (`group_id = NULL`, `owner_id` valorizzato) oppure assegnato a un gruppo (`group_id` valorizzato).

| Colonna | Tipo | Vincoli | Descrizione |
|---|---|---|---|
| `id` | `Integer` | Primary Key, Index | Identificativo univoco del veicolo. |
| `brand` | `String(100)` | Not Null | Marca del costruttore (es. Fiat, Volkswagen, Toyota). |
| `model` | `String(120)` | Not Null | Modello del mezzo (es. Panda, Golf, Yaris). |
| `license_plate` | `String(20)` | Unique, Index, Not Null | Targa normalizzata in maiuscolo. |
| `vehicle_type` | `String(20)` | Not Null, Default `'auto'` | Categoria: `'auto'`, `'furgone'`, `'biciclo'`. |
| `notes` | `Text` | Nullable | Informazioni operative per chi utilizza il mezzo. |
| `fuel_type` | `String(50)` | Nullable | Alimentazione (`benzina`, `diesel`, `gpl`, `metano`, `elettrica`, `ibrida`). |
| `next_revision_date` | `DateTime` | Nullable | Scadenza programmata della revisione o manutenzione. |
| `tire_type` | `String(50)` | Nullable | Equipaggiamento pneumatici (`estive`, `invernali`, `quattro_stagioni`). |
| `permissions` | `JSON` | Nullable | Permessi speciali o accessi ZTL memorizzati in JSON. |
| `owner_id` | `Integer` | FK -> `users.id` ON DELETE SET NULL, Nullable | Proprietario originario del veicolo. |
| `group_id` | `Integer` | FK -> `groups.id` ON DELETE CASCADE, Nullable | Gruppo a cui il veicolo e attualmente condiviso. |
| `latitude` | `Float` | Nullable | Ultima coordinata di latitudine registrata. |
| `longitude` | `Float` | Nullable | Ultima coordinata di longitudine registrata. |
| `location_name` | `String(255)` | Nullable | Denominazione dell'indirizzo o luogo di parcheggio. |
| `location_updated_at` | `DateTime` | Nullable | Timestamp dell'ultimo aggiornamento della posizione. |
| `device_uid` | `String(100)` | Unique, Index, Nullable | Identificativo hardware univoco del tracker GPS associato. |
| `device_api_key` | `String(100)` | Nullable | Chiave di autenticazione per l'ingestione della telemetria dal tracker. |

### Tabella `bookings`
Rappresenta l'intervallo orario in cui un veicolo e riservato per l'utilizzo.

| Colonna | Tipo | Vincoli | Descrizione |
|---|---|---|---|
| `id` | `Integer` | Primary Key, Index | Identificativo progressivo della prenotazione. |
| `vehicle_id` | `Integer` | FK -> `vehicles.id` ON DELETE CASCADE, Not Null | Mezzo occupato durante il turno. |
| `user_id` | `Integer` | FK -> `users.id` ON DELETE CASCADE, Not Null | Utente che ha creato la prenotazione. |
| `driver_id` | `Integer` | FK -> `users.id` ON DELETE SET NULL, Index, Nullable | Membro del gruppo designato come conducente (ruolo `DRIVER`). |
| `start_time` | `DateTime` | Not Null | Data e ora di inizio dell'utilizzo (normalizzata in UTC). |
| `end_time` | `DateTime` | Not Null | Data e ora di restituzione prevista (normalizzata in UTC). |
| `created_at` | `DateTime` | Not Null, Default UTC | Data e ora di registrazione della prenotazione. |
| `google_event_id` | `String(255)` | Index, Nullable | Identificativo dell'evento sincronizzato su Google Calendar. |

---

## 3. Relazioni e Regole di Integrita

- **Disassociazione Veicolo vs Eliminazione:** Quando un veicolo personale viene associato a un gruppo, il campo `group_id` viene valorizzato mantenendo intatto l'originale `owner_id`. Se il veicolo viene rimosso dal gruppo, `group_id` viene impostato a `NULL`: il veicolo ritorna nella disponibilita personale del proprietario senza cancellare lo storico o le prenotazioni.
- **Assegnazione Conducente (`driver_id`):** L'assegnazione di un autista e consentita esclusivamente per veicoli di gruppo. L'autista deve essere membro attivo del gruppo con ruolo `DRIVER`.
- **Prevenzione delle Collisioni (Overlap):**
  1. **Conflitto Veicolo:** Due prenotazioni sullo stesso `vehicle_id` non possono sovrapporsi temporalmente. La condizione di conflitto verificata e:
     `existing.start_time < new.end_time AND existing.end_time > new.start_time`.
  2. **Conflitto Autista:** Un utente assegnato come `driver_id` non puo essere assegnato contemporaneamente ad altre corse nel medesimo intervallo, garantendo la disponibilita fisica del guidatore.

---

## 4. Gestione delle Migrazioni con Alembic

Le modifiche allo schema del database sono gestite tramite **Alembic**, assicurando l'evoluzione coerente della base dati sia in ambiente di sviluppo che di produzione:

- File di configurazione principale: `backend/alembic.ini`.
- Ambiente di esecuzione migrazioni: `backend/alembic/env.py`.
- Cronologia migrazioni presenti in `backend/alembic/versions/`:
  1. `2026_11_08_1548-a671d622653b_initial_schema.py`: Creazione dello schema iniziale (utenti, gruppi, membri, veicoli, prenotazioni).
  2. `2026_11_13_1220-b7c3d19f8e21_add_telemetry_device_fields.py`: Aggiunta delle colonne `device_uid` e `device_api_key` alla tabella `vehicles`.
  3. `2026_11_14_1006-c8d4e2a1b9f3_add_driver_role_and_booking_driver_id.py`: Estensione dell'enum `group_role` con il valore `DRIVER` e aggiunta della colonna `driver_id` in `bookings`.
  4. `2026_11_14_1020-d9e5f3c2b1a0_remove_viewer_from_group_role_enum.py`: Allineamento dell'enum `group_role` rimuovendo ruoli obsoleti.
  5. `2026_11_14_1045-e1f2a3b4c5d6_add_can_create_groups_to_users.py`: Aggiunta del campo `can_create_groups` alla tabella `users`.

All'avvio dei container tramite Docker Compose, lo script `entrypoint.sh` esegue automaticamente:
```bash
alembic upgrade head
```
applicando tutti gli aggiornamenti prima di avviare il server Uvicorn.
