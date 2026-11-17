# Integrazioni Esterne: Google Calendar, Email Transazionali e Mappe

[Torna al README principale](../README.md)

---

GarageSync si integra con servizi esterni per estendere le funzionalita di pianificazione temporale, comunicazione ai membri e localizzazione geografica.

---

## 1. Integrazione Google Calendar via OAuth 2.0

GarageSync consente agli utenti di sincronizzare automaticamente le prenotazioni effettuate sulla piattaforma con il proprio calendario Google.

### Flusso di Autorizzazione OAuth 2.0
1. **Richiesta URL di Autorizzazione:**
   Il client invoca `GET /api/v1/auth/google/connect?service=calendar`. Il backend genera l'URL di consenso Google associando uno stato firmato crittograficamente con l'identificativo utente.
   - Ambiti richiesti (Scopes): `https://www.googleapis.com/auth/calendar.events`
   - Modalita di accesso: `access_type=offline` per ottenere il `refresh_token`.
2. **Redirect e Consenso:**
   L'utente viene reindirizzato sui server Google, concede l'autorizzazione e viene rediretto alla callback locale:
   `http://localhost:5173/calendar?code=4/0AX4X...`
3. **Scambio del Codice (`POST /api/v1/auth/google/exchange-token`):**
   Il frontend intercetta il codice dalla query string ed effettua una POST al backend. Il server scambia il codice con le API Google, estrae i token e li memorizza nella colonna `google_tokens` dell'utente nel database PostgreSQL.
4. **Rinnovo Automatico:**
   Il modulo `google_client.py` verifica la scadenza del token prima di ogni operazione; se scaduto, esegue il refresh trasparente mediante le credenziali salvate prima di procedere.

### Sincronizzazione degli Eventi sul Calendario
- **Creazione Evento:** All'atto della creazione di una prenotazione (`POST /api/v1/bookings`), se l'utente ha collegato Google Calendar, il backend crea l'evento remoto:
  - **Titolo:** `Prenotazione <Marca> <Modello> (<Targa>)`
  - **Descrizione:** Dettagli del veicolo, nominativo del conducente e note applicative.
  - **Intervallo:** Data e ora di inizio e fine in formato ISO-8601 UTC.
  - **Partecipanti (Attendees):** Se la prenotazione riguarda un veicolo di gruppo, vengono aggiunti come invitati tutti i membri del gruppo aventi notifica attiva.
  - **Memorizzazione ID:** L'ID restituito da Google viene salvato in `bookings.google_event_id`.
- **Cancellazione Evento:** Se una prenotazione viene eliminata (`DELETE /api/v1/bookings/{id}`), il server interroga l'API di Google Calendar e cancella l'evento remoto corrispondente.

---

## 2. Servizio di Notifiche Email Transazionali

Le notifiche via email informano tempestivamente i membri del gruppo in merito a nuove prenotazioni o variazioni.

### Architettura di Invio (Cloudflare Worker Mailer & Resend)
L'invio delle email e orchestrato in modo asincrono per non rallentare il tempo di risposta HTTP dell'API principale:

1. **Esecuzione in Background:** In `POST /api/v1/bookings`, la funzione di notifica viene accodata tramite `fastapi.BackgroundTasks` invocando `notify_group_members_on_booking`.
2. **Sessione Database Indipendente:** Il task apre una sessione autonoma `SessionLocal()` garantendo l'accesso coerente al database anche dopo la chiusura della richiesta HTTP.
3. **Filtro dei Destinatari:** Vengono selezionati esclusivamente i membri del gruppo con `notify_on_booking == True` e preferenza globale utente `email_notifications_enabled == True`, escludendo il creatore della prenotazione.
4. **Trasmissione via Cloudflare Worker Mailer:**
   - Il servizio `email_service.py` formatta il corpo del messaggio in formato HTML responsive.
   - Esegue una richiesta HTTP POST verso l'endpoint `https://garagesync-mailer.simo-dallolio.workers.dev` includendo l'header di autenticazione `X-Api-Key: <MAILER_SECRET_KEY>`.
   - Il payload JSON inviato rispetta la struttura `{ "to": "...", "subject": "...", "html": "..." }`.
   - Il Cloudflare Worker riceve la richiesta e provvede all'inoltro affidabile tramite le API di Resend (con dominio mittente verificato `garagesync.it`).
   - L'approccio basato su chiamate HTTPS verso un Worker elimina i problemi di latenza, handshake TLS e blocco delle porte SMTP (25/465/587) sia in locale sia su server di produzione containerizzati.

---

## 3. Mappe Interattive con Leaflet e OpenStreetMap

La visualizzazione e l'aggiornamento della posizione geografica dei veicoli avvengono tramite librerie open source che non richiedono piani a pagamento ne token proprietari:

- **Cartografia OpenStreetMap:** Le mappe caricano i tile grafici direttamente dai server di OpenStreetMap (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`), garantendo copertura cartografica globale senza costi di licenza.
- **Libreria Leaflet e React-Leaflet:**
  - `MapContainer`, `TileLayer`, `Marker`, `Popup` gestiscono il canvas cartografico all'interno dell'albero dei componenti React.
  - `MapViewport`: Componente helper che richiama programmaticamente `map.setView([lat, lon], zoom)` per centrare la vista quando arrivano nuove coordinate (manuali o da stream SSE).
- **Marker Dinamici:**
  - I marker sono generati tramite la funzione `divIcon` di Leaflet combinata con `renderToStaticMarkup` di React.
  - Il marker visualizza un badge circolare con lo sfondo nei colori del tema (`#194456`), racchiudendo l'icona specifica della categoria del veicolo (automobile, furgone, bicicletta/moto) ricavata da Lucide React.
- **Selettore di Posizione Interattivo (`VehicleLocationPicker`):**
  - Consente di aggiornare il parcheggio del mezzo sia tramite click diretto sulla mappa (catturato tramite l'hook `useMapEvents`), sia tramite geolocalizzazione del browser (`navigator.geolocation.getCurrentPosition`).
