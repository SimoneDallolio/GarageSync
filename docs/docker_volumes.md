# Infrastruttura Docker e Gestione dei Volumi

[Torna al README principale](../README.md)

---

GarageSync e completamente containerizzato mediante **Docker Compose**. Questa configurazione garantisce un ambiente di sviluppo e produzione omogeneo e riproducibile, isolando i servizi e preservando la persistenza dei dati tramite **Named Volumes**.

---

## 1. Mappatura dei Servizi e delle Porte

| Servizio Docker | Container Name | Immagine / Build | Porta Host | Descrizione |
|---|---|---|---|---|
| `db` | `garagesync_db` | `postgres:15-alpine` | `5432:5432` | Database relazionale PostgreSQL. |
| `backend` | `garagesync_backend` | `./backend` (FastAPI) | `8000:8000` | REST API e streaming SSE con Uvicorn e auto-reload. |
| `frontend` | `garagesync_frontend` | `./frontend` (Vite) | `5173:5173` | Server di sviluppo React Single Page Application. |
| `pgadmin` | `garagesync_pgadmin` | `dpage/pgadmin4` | `8080:80` | Interfaccia web per la gestione di PostgreSQL. |
| `loki` | `garagesync_loki` | `grafana/loki:latest` | `3100:3100` | Motore di ingestione e indicizzazione dei log applicativi. |
| `promtail` | `garagesync_promtail` | `grafana/promtail:latest` | Host socket | Agente di raccolta log da Docker socket verso Loki. |
| `grafana` | `garagesync_grafana` | `grafana/grafana:latest` | `3000:3000` | Dashboard web per visualizzazione e analisi log/metriche. |

---

## 2. Named Volumes Persistenti

Per evitare perdite di stato tra i riavvii dei container, `docker-compose.yml` definisce cinque volumi denominati:

1. `postgres_data` (`/var/lib/postgresql/data`): Mantiene l'intero storage di PostgreSQL (tabelle, indici, utenti, sequenze). I dati sopravvivono ai comandi `docker compose down`.
2. `grafana_data` (`/var/lib/grafana`): Conserva le dashboard, le preferenze utente e i datasource configurati in Grafana.
3. `pgadmin_data` (`/var/lib/pgadmin`): Memorizza le sessioni e le connessioni ai server salvate in pgAdmin.
4. `frontend_node_modules` (`/app/node_modules`): Isola le dipendenze npm all'interno del container Linux, evitando sovrascritture o incompatibilita con il filesystem dell'host.
5. `loki_data` (`/loki`): Conserva gli indici TSDB e i chunk di log compressi per le interrogazioni storiche.

---

## 3. Comandi Operativi

```bash
# Avvio di tutti i servizi in background
docker compose up -d

# Visualizzazione dello stato dei container
docker compose ps

# Monitoraggio dei log in streaming per tutti i servizi
docker compose logs -f

# Monitoraggio dei soli log del backend
docker compose logs -f backend

# Esecuzione del seed del database con dati dimostrativi
docker compose exec backend python -m app.db.seed

# Arresto dei container con conservazione dei volumi
docker compose down

# Arresto dei container e azzeramento completo dei volumi (ATTENZIONE: cancella il DB)
docker compose down -v
```
