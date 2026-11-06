# 📊 Logging & Osservabilità: Stack PLG (Promtail + Loki + Grafana)

[← Torna al README principale](../README.md)

---

GarageSync adotta lo stack moderno di osservabilità **PLG (Promtail, Loki, Grafana)** in sostituzione del logging tradizionale su file rotativo locale.

Tutti i log applicativi dei container Docker vengono emessi su standard output (`stdout`), raccolti automaticamente dall'agente **Promtail**, indicizzati da **Loki** e resi consultabili in tempo reale tramite dashboard interattive in **Grafana**.

```
+-------------------------------------------------------------+
|                      DOCKER ENGINE                          |
|                                                             |
|   +--------------------+         +-----------------------+  |
|   | garagesync_backend |         |  garagesync_frontend  |  |
|   |  (FastAPI/Uvicorn) |         |     (React/Vite)      |  |
|   +---------+----------+         +-----------+-----------+  |
|             |                                |              |
|             +-------------- stdout ----------+              |
|                               |                             |
|                               v                             |
|              +--------------------------------+             |
|              |  /var/run/docker.sock          |             |
|              |  /var/lib/docker/containers/*  |             |
|              +----------------+---------------+             |
+-------------------------------|-----------------------------+
                                |
                                v
                   +----------------------------+
                   |  PROMTAIL (Log Collector)  |
                   |  Filtra container:         |
                   |  garagesync_*              |
                   +-------------+--------------+
                                 | HTTP POST (/loki/api/v1/push)
                                 v
                   +----------------------------+
                   |    LOKI (Log Indexer)      |
                   |  Porta 3100                |
                   |  TSDB + Filesystem chunks  |
                   +-------------+--------------+
                                 | DataSource Proxy
                                 v
                   +----------------------------+
                   |    GRAFANA (Dashboard)     |
                   |  Porta 3000                |
                   |  Query LogQL interattive   |
                   +----------------------------+
```

---

## 🛠️ Componenti dello Stack

### 1. Backend FastAPI: Emissione Log su `stdout`
Nel modulo `backend/app/core/logging_config.py`, il logging dell'applicazione è configurato per inviare record formattati direttamente verso `sys.stdout`:

```python
LOG_FORMAT = "%(asctime)s - [%(levelname)s] - %(name)s - %(message)s"

def setup_logging() -> logging.Logger:
    app_logger = logging.getLogger("garagesync")
    app_logger.setLevel(logging.INFO)
    app_logger.propagate = False

    if not app_logger.handlers:
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(logging.Formatter(LOG_FORMAT))
        app_logger.addHandler(stream_handler)
    return app_logger
```
I log di SQLAlchemy engine vengono impostati a livello `WARNING` per evitare verbosità non necessaria nelle dashboard operative.

---

### 2. Promtail (`promtail-config.yaml`)
Promtail è configurato con `docker_sd_configs` per collegarsi all'API di Docker tramite il socket UNIX montato in sola lettura (`/var/run/docker.sock`).
Filtra ed etichetta automaticamente solo i container appartenenti all'ecosistema GarageSync:

```yaml
clients:
  - url: http://loki:3100/loki/api/v1/push

scrape_configs:
  - job_name: docker
    docker_sd_configs:
      - host: unix:///var/run/docker.sock
        refresh_interval: 5s
    relabel_configs:
      - source_labels: ['__meta_docker_container_name']
        regex: '/(.*)'
        target_label: 'container'
      - source_labels: ['__meta_docker_container_name']
        regex: '/(garagesync_backend|garagesync_frontend|garagesync_db|garagesync_pgadmin)'
        action: keep
      - source_labels: ['__meta_docker_container_name']
        regex: '/(.*)'
        target_label: 'job'
```

---

### 3. Loki (`loki-config.yaml`)
Loki opera come aggregatore leggero a basso consumo di risorse:
- Porta HTTP: `3100`.
- Memorizzazione indici con schema **TSDB** e persistenza dei chunks sul volume nominato `loki_data`.
- Autenticazione multi-tenant disabilitata (`auth_enabled: false`) per uso in ambiente di sviluppo locale.

---

### 4. Grafana (`grafana-datasources.yaml`)
All'avvio, Grafana esegue il provisioning automatico della datasource Loki senza richiedere passaggi manuali dall'interfaccia:

```yaml
apiVersion: 1

datasources:
  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100
    isDefault: true
    jsonData:
      maxLines: 1000
```

---

## 🔍 Come Consultare i Log su Grafana

1. Apri [http://localhost:3000](http://localhost:3000) nel browser.
2. Inserisci le credenziali predefinite:
   - **Username:** `admin`
   - **Password:** `admin`
3. Nel menu laterale, seleziona **Explore** (icona bussola) oppure vai all'indirizzo [http://localhost:3000/explore](http://localhost:3000/explore).
4. Assicurati che sia selezionata la sorgente dati **Loki**.
5. Esempi di query **LogQL**:
   - Visualizzare tutti i log del backend:
     ```logql
     {container="garagesync_backend"}
     ```
   - Filtrare solo gli errori o avvisi del backend:
     ```logql
     {container="garagesync_backend"} |= "ERROR"
     ```
   - Monitorare le chiamate API di prenotazione veicoli:
     ```logql
     {container="garagesync_backend"} |= "garagesync.bookings"
     ```

---

[← Torna al README principale](../README.md)
