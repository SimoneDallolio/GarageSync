# Logging e Osservabilita: Stack PLG (Promtail, Loki, Grafana)

[Torna al README principale](../README.md)

---

GarageSync integra lo stack di osservabilita **PLG (Promtail, Loki, Grafana)** per la centralizzazione, indicizzazione e visualizzazione in tempo reale dei log applicativi emessi dai vari container.

---

## 1. Architettura del Flusso di Log

```text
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

## 2. Configurazione dei Componenti

### Backend: Emissione su `stdout`
Nel file `backend/app/core/logging_config.py`, i log applicativi vengono formattati con data, livello, nome modulo e messaggio, venendo indirizzati direttamente verso `sys.stdout`. Questo approccio rispetta le best practice cloud-native (Twelve-Factor App), delegando la cattura e la rotazione dei file al demone Docker.

### Promtail: Raccolta dai Socket Docker
Promtail e configurato in `promtail-config.yaml` con `docker_sd_configs` collegato al socket UNIX `/var/run/docker.sock`. Filtra automaticamente i container il cui nome corrisponde ai prefissi di GarageSync (`garagesync_backend`, `garagesync_frontend`, `garagesync_db`), applicando i label di indicizzazione e inoltrando i record a Loki sulla porta 3100.

### Loki e Grafana: Archiviazione e Consultazione
- **Loki:** Riceve i log in formato compresso e memorizza indici temporali e chunk nel volume persistente `loki_data`.
- **Grafana:** Si avvia sulla porta 3000 con il datasource Loki gia pre-configurato via `grafana-datasources.yaml`. Permette di esplorare i log tramite sintassi **LogQL**, ad esempio:
  ```logql
  {container="garagesync_backend"} |= "ERROR"
  ```
