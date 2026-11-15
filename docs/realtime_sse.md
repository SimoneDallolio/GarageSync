# Aggiornamenti Real-Time tramite Server-Sent Events (SSE)

[Torna al README principale](../README.md)

---

GarageSync implementa un canale unidirezionale in tempo reale basato su **Server-Sent Events (SSE)** per propagare istantaneamente la posizione geografica dei veicoli dal backend ai client connessi.

---

## 1. Motivazione Architetturale: SSE vs WebSocket vs Polling

Per lo scenario applicativo di GarageSync (trasmissione di coordinate GPS e aggiornamenti di stato dal server al browser), la scelta tecnologica e ricaduta su **Server-Sent Events (SSE)** rispetto alle alternative:

- **Confronto con Polling Periodico:**
  Il polling a intervalli brevi (es. ogni 2-3 secondi) genera un elevato numero di richieste HTTP ridondanti, consumando banda e cicli CPU su server e client anche in assenza di nuove posizioni. SSE mantiene un'unica connessione HTTP persistente, trasferendo dati solo quando un nuovo punto GPS viene effettivamente ricevuto.
- **Confronto con WebSocket:**
  Il protocollo WebSocket e bidirezionale e full-duplex, richiedendo l'upgrade del protocollo, gestione complessa dell'handshake e heartbeat personalizzati. Nel contesto della geolocalizzazione dei veicoli, il flusso informativo verso il client e strettamente unidirezionale (server-to-client). SSE funziona su HTTP standard, beneficia nativamente del routing HTTP, e supporta per specifica la riconnessione automatica gestita direttamente dal browser.

---

## 2. Ingestione Telemetria Lato Server

I dispositivi GPS a bordo veicolo (o il componente di test `simulator/gps_simulator.py`) trasmettono i rilievi geografici all'endpoint HTTP dedicato:

- **Endpoint:** `POST /api/v1/telemetry`
- **Autenticazione Hardware:** Header obbligatorio `X-Device-Key`. Il server verifica che la chiave coincida con il campo `device_api_key` memorizzato per il veicolo con identificativo `device_uid`.
- **Payload Richiesto (`TelemetryIngestPayload`):**
  ```json
  {
    "device_uid": "GPS-TRACKER-001",
    "latitude": 44.6471,
    "longitude": 10.9252
  }
  ```
- **Elaborazione:**
  1. Verifica esistenza del veicolo tramite `device_uid` e validita dell'header `X-Device-Key`.
  2. Aggiornamento delle colonne `latitude`, `longitude` e `location_updated_at` sul database PostgreSQL.
  3. Costruzione del messaggio JSON e pubblicazione asincrona sul broker in memoria `telemetry_broker`.

---

## 3. Gestione del Broker in Memoria (`TelemetryBroker`)

Il modulo `backend/app/services/telemetry_broker.py` implementa il pattern Publish-Subscribe gestito all'interno del processo FastAPI:

- **Struttura Dati:**
  Un dizionario indicizzato per identificativo del veicolo (`vehicle_id: int`), contenente un set di code asincrone `asyncio.Queue`:
  ```python
  self._subscribers: dict[int, set[asyncio.Queue]] = {}
  ```
- **Concorrenza Thread-Safe:**
  L'accesso alla tabella dei sottoscrittori e protetto da un lock asincrono `asyncio.Lock()` per evitare race condition durante registrazioni e cancellazioni simultanee.
- **Metodi del Broker:**
  - `subscribe(vehicle_id)`: Alloca una nuova coda `asyncio.Queue`, la aggiunge all'elenco dei listener per quel veicolo e ne restituisce l'istanza.
  - `unsubscribe(vehicle_id, queue)`: Rimuove la coda dal set del veicolo alla chiusura della connessione client; se non rimangono altri listener, rimuove la voce dal dizionario per liberare memoria.
  - `publish(vehicle_id, data)`: Serializza il payload in JSON e lo recapita a tutte le code registrate per quel `vehicle_id` tramite `queue.put_nowait()`.

---

## 4. Endpoint di Streaming SSE (`/api/v1/vehicles/{vehicle_id}/telemetry/stream`)

I client web autenticati aprono lo stream tramite richiesta HTTP standard:

```http
GET /api/v1/vehicles/1/telemetry/stream HTTP/1.1
Host: localhost:8000
Cookie: access_token="Bearer <JWT>"
Accept: text/event-stream
```

### Flusso di Esecuzione dell'Endpoint:
1. **Controllo Accessi:** Verifica che l'utente autenticato sia proprietario del veicolo o membro del relativo gruppo. In assenza di autorizzazione, risponde con `403 Forbidden`.
2. **Sottoscrizione:** Invoca `await telemetry_broker.subscribe(vehicle_id)`.
3. **Generatore di Eventi (`event_generator`):**
   - Emette un flusso con media type `text/event-stream`.
   - Attende messaggi dalla coda del broker con un timeout di 15 secondi.
   - **Keep-Alive Heartbeat:** Se entro 15 secondi non vengono pubblicate nuove posizioni, invia un commento SSE (`: ping\n\n`) per mantenere attiva la connessione attraverso firewall, proxy e reverse proxy ed evitare timeout HTTP.
   - **Formato Evento SSE:**
     ```text
     data: {"vehicle_id": 1, "device_uid": "GPS-TRACKER-001", "latitude": 44.6471, "longitude": 10.9252, "location_name": "Parcheggio Centrale", "location_updated_at": "2026-11-15T16:30:00Z"}
     
     ```
4. **Pulizia delle Risorse:** Il blocco `finally` rileva la chiusura della connessione tramite `request.is_disconnected()` e richiama `unsubscribe(vehicle_id, queue)` per evitare memory leak.

---

## 5. Sottoscrizione e Gestione nel Frontend React

Nel client frontend, la ricezione dei dati in tempo reale e incapsulata nel componente `VehicleCard.jsx`:

- **Inizializzazione con API Nativa del Browser:**
  ```javascript
  useEffect(() => {
    if (!vehicle.id) return;

    const streamUrl = `/api/v1/vehicles/${vehicle.id}/telemetry/stream`;
    const eventSource = new EventSource(streamUrl, { withCredentials: true });

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setTelemetry({
          latitude: data.latitude,
          longitude: data.longitude,
          locationName: data.location_name || vehicle.location_name,
          locationUpdatedAt: data.location_updated_at,
          isLive: true,
        });
      } catch (err) {
        console.error("Errore parsing evento SSE telemetria:", err);
      }
    };

    eventSource.onerror = () => {
      // In caso di temporanea perdita di connessione,
      // l'oggetto EventSource gestisce automaticamente la riconnessione esponenziale.
    };

    return () => {
      eventSource.close();
    };
  }, [vehicle.id, vehicle.location_name]);
  ```
- **Riconnessione Automatica:** L'implementazione standard di `EventSource` tenta autonomamente la riconnessione al server in caso di caduta temporanea della rete, senza necessitare di librerie esterne.
- **Aggiornamento Dinamico dell'Interfaccia:** All'arrivo di ogni evento, le coordinate nello stato locale del veicolo vengono aggiornate e riflesse istantaneamente sul componente `VehicleMap.jsx`, muovendo il marker sulla mappa senza ricaricare la vista.

---

## 6. Collaudo Tramite Simulatore GPS

Per simulare l'attivita di un tracker reale senza hardware dedicato, e disponibile lo script:
```bash
python simulator/gps_simulator.py --url http://localhost:8000/api/v1 --uid GPS-TRACKER-001 --key CHIAVE_SEGRETA
```
Lo script percorre ciclicamente un tragitto predefinito con interpolazione di punti intermedi, inviando una nuova coordinata ogni 5 secondi e consentendo la verifica visiva dello spostamento live sulla mappa del frontend.
