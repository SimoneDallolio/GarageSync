# GarageSync

GarageSync è una piattaforma web per la gestione di veicoli personali e di gruppo. Supporta ruoli e permessi per i membri, prenotazioni dei mezzi e una base dati relazionale per organizzare la flotta.

## Architettura

L'ambiente di sviluppo è composto da servizi Docker collegati sulla stessa rete:

- **FastAPI**: espone l'API REST versionata e usa SQLAlchemy per l'accesso ai dati.
- **PostgreSQL 15**: conserva utenti, gruppi, veicoli e prenotazioni in un volume Docker persistente.
- **pgAdmin 4**: interfaccia web per amministrare e ispezionare PostgreSQL.
- **Frontend React + Vite + Tailwind CSS**: interfaccia mobile-first per autenticazione, Home, gruppi, veicoli e profilo; Axios invia i cookie con `withCredentials`.
- **Docker Compose**: orchestra frontend, backend, database e pgAdmin nell'ambiente locale.
- **Logging centralizzato**: risultati delle richieste HTTP ed eccezioni inattese sono scritti in `backend/app/logs/app.log`, con rotazione automatica dei file.

Il frontend React/Vite verrà collegato all'API FastAPI. Le credenziali e la stringa di connessione tra backend e database sono gestite dalle variabili d'ambiente del file `docker-compose.yml`; non vanno inserite nel codice client.

## Avvio con Docker Compose

Prerequisito: [Docker Desktop](https://www.docker.com/products/docker-desktop/) avviato.

Dalla root del repository esegui:

```bash
docker compose up -d --build
```

Per verificare lo stato dei servizi:

```bash
docker compose ps
```

Per arrestarli senza rimuovere i dati del database:

```bash
docker compose down
```

## Servizi locali

| Servizio | Indirizzo |
| --- | --- |
| Backend FastAPI | [http://localhost:8000](http://localhost:8000) |
| Swagger UI | [http://localhost:8000/docs](http://localhost:8000/docs) |
| Frontend React/Vite | [http://localhost:5173](http://localhost:5173) |
| Database PostgreSQL | `localhost:5432` |
| pgAdmin 4 | [http://localhost:8080](http://localhost:8080) oppure [http://127.0.0.1:8080](http://127.0.0.1:8080) |

## Schema relazionale

```text
users 1 ───< group_members >─── 1 groups
  │                                  │
  ├───< bookings >─── 1 vehicles ────┤
  │                       │          │
  └──── owner_id ─────────┘          └── group_id
```

- `users`: account utente e dati di autenticazione.
- `groups`: gruppi condivisi, identificati da un codice di invito.
- `group_members`: tabella pivot tra utenti e gruppi con ruolo e permessi sui veicoli.
- `vehicles`: veicoli personali (`owner_id`) o assegnati a un gruppo (`group_id`).
- `bookings`: intervalli temporali di prenotazione di un veicolo effettuati da un utente.

## API RESTful

Tutte le API sono versionate con il prefisso `/api/v1` e sono consultabili/provabili in [Swagger UI](http://localhost:8000/docs). Le rotte protette richiedono il cookie di sessione; dal frontend le richieste devono usare `credentials: "include"`.

### Auth — `/api/v1/auth`

| Metodo | Rotta | Descrizione |
| --- | --- | --- |
| `POST` | `/register` | Crea un nuovo account con password cifrata bcrypt. |
| `POST` | `/login` | Verifica le credenziali e imposta il cookie JWT HttpOnly. |
| `POST` | `/logout` | Elimina il cookie di sessione dal browser. |
| `GET` | `/me` | Restituisce il profilo dell'utente autenticato. |
| `PATCH` | `/me` | Aggiorna nome completo e, facoltativamente, password dell'utente autenticato. |

### Groups — `/api/v1/groups`

| Metodo | Rotta | Descrizione |
| --- | --- | --- |
| `POST` | `/` | Crea un gruppo e assegna al creatore il ruolo ADMIN. |
| `GET` | `/` | Elenca i gruppi di cui l'utente è membro. |
| `POST` | `/join` | Entra in un gruppo tramite codice di invito. |
| `GET` | `/{group_id}` | Restituisce dettagli e membri di un gruppo accessibile. |
| `PATCH` | `/{group_id}/members/{user_id}` | Modifica ruolo e permessi di un membro; solo ADMIN. |
| `DELETE` | `/{group_id}/members/{user_id}` | Rimuove un membro; ADMIN oppure uscita autonoma. |
| `POST` | `/{group_id}/vehicles/{vehicle_id}` | Assegna a un gruppo un veicolo personale dell'utente, mantenendone la proprietà. |
| `DELETE` | `/{group_id}/vehicles/{vehicle_id}` | Disassocia un veicolo personale dal gruppo senza eliminare il record. |

### Vehicles — `/api/v1/vehicles`

| Metodo | Rotta | Descrizione |
| --- | --- | --- |
| `POST` | `/` | Crea un veicolo personale o di gruppo, con verifica permessi. |
| `GET` | `/` | Elenca veicoli personali e dei gruppi accessibili. |
| `GET` | `/{vehicle_id}` | Restituisce un veicolo accessibile. |
| `PUT` | `/{vehicle_id}` | Modifica un veicolo; proprietario o ADMIN del gruppo. |
| `DELETE` | `/{vehicle_id}` | Elimina un veicolo; proprietario, ADMIN o membro autorizzato. |

### Bookings — `/api/v1/bookings`

| Metodo | Rotta | Descrizione |
| --- | --- | --- |
| `POST` | `/` | Crea una prenotazione futura su un veicolo accessibile. |
| `GET` | `/` | Restituisce il calendario personale e dei gruppi; accetta `start_date` e `end_date`. |
| `GET` | `/vehicle/{vehicle_id}` | Restituisce il calendario di un veicolo accessibile. |
| `DELETE` | `/{booking_id}` | Elimina la propria prenotazione o quella di un gruppo, se ADMIN. |

## Funzionalità chiave

- **Sessione sicura:** dopo il login il backend invia un JWT firmato nel cookie `access_token` con flag `HttpOnly` e `SameSite=Lax`. Il token non viene salvato in `localStorage`; `/api/v1/auth/me` permette di ripristinare la sessione dopo un refresh.
- **Frontend mobile-first:** la bottom navigation fissa offre quattro sezioni: **Home**, **Gruppi**, **Veicoli** e **Calendario**. La pagina Home ha un header sticky con il saluto dinamico ottenuto dal primo nome dell'utente e un accesso diretto al Profilo; il contenuto mantiene spazio inferiore per non essere coperto dalla barra.
- **Gestione gruppi:** ogni card mostra membri, ruolo, codice di invito copiabile e veicoli associati. Gli ADMIN possono promuovere membri, rimuoverli e gestire le associazioni dei veicoli; ogni associazione utente-gruppo ha un ruolo (`ADMIN`, `MEMBER`, `VIEWER`) e permessi granulari per aggiungere, rimuovere veicoli e ricevere notifiche.
- **Veicoli personali e gruppi:** un veicolo personale può essere assegnato a un gruppo senza perdere `owner_id`. L'azione **Rimuovi dal gruppo** esegue un aggiornamento con `group_id = null`: il veicolo torna personale e non viene eliminato dal database. L'eliminazione definitiva resta un'azione distinta e autorizzata.
- **Prenotazioni anti-sovrapposizione:** prima del salvataggio il backend rifiuta un intervallo che si sovrappone a una prenotazione esistente dello stesso veicolo: `start < end_esistente` e `end > start_esistente`.

## Roadmap

- Integrazione Gmail API per notifiche relative a prenotazioni e attività dei gruppi.
- OpenStreetMap e Leaflet per geolocalizzazione e visualizzazione dei veicoli.
- Integrazione Google Calendar ed export iCalendar (`.ics`).
- Completamento delle viste dedicate Veicoli e Calendario con i relativi endpoint e filtri.
