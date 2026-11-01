# GarageSync

GarageSync è una piattaforma web per la gestione di veicoli personali e di gruppo. Supporta ruoli e permessi per i membri, prenotazioni dei mezzi e una base dati relazionale per organizzare la flotta.

## Architettura

L'ambiente di sviluppo è composto da servizi Docker collegati sulla stessa rete:

- **FastAPI**: espone l'API REST e usa SQLAlchemy per l'accesso ai dati.
- **PostgreSQL 15**: conserva utenti, gruppi, veicoli e prenotazioni in un volume Docker persistente.
- **pgAdmin 4**: interfaccia web per amministrare e ispezionare PostgreSQL.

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
