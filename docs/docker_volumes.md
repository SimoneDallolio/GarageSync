# 🐳 Infrastruttura Docker & Gestione Volumi

[← Torna al README principale](../README.md)

---

GarageSync viene distribuito e gestito tramite **Docker Compose**. Per evitare perdite di dati a seguito di aggiornamenti o riavvii dei container, tutti gli stati applicativi (dati relazionali, credenziali pgAdmin, chunk di log e dipendenze di build) sono salvati su **Named Volumes** dedicati.

---

## 📦 Tabella dei Servizi e Porte Container

| Servizio Docker | Container Name | Immagine / Build | Porta Host | Descrizione |
|---|---|---|---|---|
| **db** | `garagesync_db` | `postgres:15-alpine` | `5432:5432` | Database PostgreSQL persistente |
| **backend** | `garagesync_backend` | `./backend` (FastAPI) | `8000:8000` | REST API con Uvicorn e auto-reload |
| **frontend** | `garagesync_frontend` | `./frontend` (Vite) | `5173:5173` | Server di sviluppo React SPA |
| **pgadmin** | `garagesync_pgadmin` | `dpage/pgadmin4` | `8080:80` | Interfaccia web di gestione database |
| **loki** | `garagesync_loki` | `grafana/loki:latest` | `3100:3100` | Motore di ingestione e indicizzazione log |
| **promtail** | `garagesync_promtail`| `grafana/promtail:latest`| Host socket | Shipper di log dai container Docker a Loki |
| **grafana** | `garagesync_grafana` | `grafana/grafana:latest`| `3000:3000` | Dashboard web per visualizzazione log/metriche |

---

## 💾 Configurazione dei Named Volumes Persistenti

La sezione `volumes:` di `docker-compose.yml` dichiara i seguenti 5 volumi gestiti:

```yaml
volumes:
  postgres_data:
  grafana_data:
  pgadmin_data:
  frontend_node_modules:
  loki_data:
```

### Dettaglio dei Volumi

1. **`postgres_data` (`/var/lib/postgresql/data`):**
   - **Scopo:** Mantiene intatto l'intero archivio PostgreSQL (tabelle, sequenze, indici, utenti e record applicativi).
   - **Persistenza:** Anche distruggendo il container con `docker compose down`, i dati dei gruppi, dei veicoli e delle prenotazioni rimangono preservati al successivo avvio con `docker compose up -d`.

2. **`grafana_data` (`/var/lib/grafana`):**
   - **Scopo:** Conserva la configurazione di Grafana, dashboard create, preferenze utente e sessioni di visualizzazione dei log.

3. **`pgadmin_data` (`/var/lib/pgadmin`):**
   - **Scopo:** Memorizza le sessioni utente di pgAdmin, le connessioni ai server salvate e le preferenze grafiche.

4. **`frontend_node_modules` (`/app/node_modules`):**
   - **Scopo:** Isola le dipendenze npm all'interno del container Linux, evitando conflitti di architettura con la directory `node_modules` dell'host (es. Windows o macOS) e velocizzando il mount del codice sorgente (`./frontend:/app`).

5. **`loki_data` (`/loki`):**
   - **Scopo:** Salva i chunk di log compressi e gli indici TSDB generati da Loki per permettere query storiche anche dopo il riavvio del container.

---

## 🛠️ Comandi Utili per la Gestione dei Container

### Avvio e Monitoraggio
```bash
# Avvio di tutti i servizi in background
docker compose up -d

# Visualizzare lo stato dei container
docker compose ps

# Visualizzare i log aggregati in tempo reale
docker compose logs -f

# Ispezionare solo i log del backend
docker compose logs -f backend
```

### Esecuzione Comandi nei Container
```bash
# Seeding del database di test (utente, gruppo e veicoli demo)
docker compose exec backend python -m app.db.seed

# Accesso interattivo alla shell PostgreSQL (psql)
docker compose exec db psql -U postgres -d garagesync_db

# Shell all'interno del backend
docker compose exec backend sh
```

### Pulizia e Reset
```bash
# Arresto dei container mantenendo i dati dei volumi
docker compose down

# Arresto dei container con cancellazione COMPLETA di tutti i volumi nominati (Attenzione: azzera il DB)
docker compose down -v
```

---

[← Torna al README principale](../README.md)
