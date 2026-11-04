# Documentazione API e Integrazione Google Calendar

Questo documento approfondisce le API REST di GarageSync, con particolare focus sui flussi di autenticazione OAuth 2.0 per Google Calendar e la gestione delle prenotazioni/calendario.

Tutte le API REST sono versionate con il prefisso `/api/v1` ed è possibile consultarle in formato interattivo su Swagger UI all'indirizzo [http://localhost:8000/docs](http://localhost:8000/docs).

---

## 1. Flusso OAuth 2.0 e Google Calendar API

GarageSync integra Google Calendar per sincronizzare automaticamente i turni di prenotazione dei veicoli sul calendario personale dell'utente.

### Architettura del Flusso OAuth

1. **Richiesta URL di Autorizzazione (`GET /api/v1/auth/google/connect`):**
   - L'utente clicca su *"Collega Google Calendar"* nella vista Calendario.
   - Il backend genera un token di stato firmato contenente l'ID utente (`state`).
   - Viene restituito un URL `accounts.google.com/o/oauth2/auth` configurato con:
     * `access_type=offline` (richiede il `refresh_token` per sincronizzazioni future a lungo termine).
     * `prompt=consent` (forza la visualizzazione del consenso per garantire il rilascio del refresh token).
     * `scope`: `https://www.googleapis.com/auth/calendar.events` e `https://www.googleapis.com/auth/gmail.send` (gestione degli eventi calendario e invio email di notifica).
     * `autogenerate_code_verifier=False` e `code_verifier=None` (flusso web server-side confidenziale con `client_secret`, senza vincolo PKCE che causerebbe l'errore `invalid_grant: Missing code verifier`).

2. **Redirect & Consenso Utente:**
   - L'utente effettua il login su Google, accetta i permessi richiesti e Google lo reindirizza a:
     `http://localhost:5173/calendar?code=4/0AX4X...`

3. **Scambio del Token (`POST /api/v1/auth/google/exchange-token`):**
   - Il frontend intercetta il parametro `?code=` via `useEffect` (con guard `useRef` anti-doppia esecuzione su React Strict Mode).
   - Invia il payload JSON `{ "code": "4/0AX4X..." }` al backend.
   - Il backend scambia il codice con Google tramite `flow.fetch_token(code=code)`.
   - I token risultanti (`access_token` e `refresh_token`) vengono salvati in PostgreSQL sulla tabella `users`.
   - L'utente risulta collegato (`is_google_connected = true`).

4. **Scollegamento (`DELETE /api/v1/auth/google/disconnect`):**
   - Rimuove i token salvati su PostgreSQL per l'utente loggato, disattivando la sincronizzazione automatica.

---

## 2. Endpoint Autenticazione e OAuth (`/api/v1/auth`)

| Metodo | Rotta | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/register` | No | Registra un nuovo utente con password hash bcrypt. |
| `POST` | `/login` | No | Autentica l'utente e invia il JWT nel cookie `access_token` HttpOnly. |
| `POST` | `/logout` | No | Cancella il cookie di sessione. |
| `GET` | `/me` | Sì | Restituisce il profilo dell'utente loggato con flag `is_google_connected`. |
| `PATCH` | `/me` | Sì | Aggiorna nome completo o password dell'utente. |
| `GET` | `/google/connect` | Sì | Genera l'URL OAuth2 per connettere Google Calendar. |
| `POST` | `/google/exchange-token` | Sì | Scambia il codice OAuth ricevuto dal frontend e salva i token sul DB. |
| `GET` | `/google/callback` | Opz. | Endpoint callback alternativo per reindirizzamento server diretto. |
| `DELETE` | `/google/disconnect` | Sì | Rimuove i token di Google Calendar dal profilo utente. |

### Esempio Payload `/google/exchange-token`
```json
{
  "code": "4/0AY0e-xxxx..."
}
```

### Risposta Successo
```json
{
  "message": "Google Calendar collegato con successo.",
  "is_google_connected": true
}
```

---

## 3. Endpoint Prenotazioni / Calendario (`/api/v1/bookings`)

| Metodo | Rotta | Auth | Descrizione |
|---|---|---|---|
| `GET` | `/` | Sì | Elenca le prenotazioni dell'utente e dei gruppi a cui appartiene (supporta filtri `start_date` e `end_date`). |
| `POST` | `/` | Sì | Crea una nuova prenotazione e, se richiesto, la sincronizza su Google Calendar. |
| `GET` | `/vehicle/{vehicle_id}` | Sì | Restituisce lo storico prenotazioni di uno specifico veicolo. |
| `DELETE` | `/{booking_id}` | Sì | Cancella una prenotazione (e rimuove l'evento associato su Google Calendar). |

---

## 4. Logica di Sincronizzazione Google Calendar

Quando un utente effettua una prenotazione (`POST /api/v1/bookings/`):

1. **Validazione Temporale:**
   - Verifica che `end_time > start_time`.
   - Verifica che `start_time` non sia nel passato.
2. **Controllo Anti-Sovrapposizione:**
   - Esegue la query su PostgreSQL:
     ```sql
     SELECT id FROM bookings
     WHERE vehicle_id = :vehicle_id
       AND start_time < :payload_end_time
       AND end_time > :payload_start_time
     ```
   - Se viene trovata una sovrapposizione, solleva `400 Bad Request` (`"Il veicolo è già prenotato nell'intervallo selezionato."`).
3. **Persistenza su PostgreSQL:**
   - La prenotazione viene inserita nella tabella `bookings`.
4. **Sincronizzazione su Google Calendar:**
   - Se `current_user.google_tokens` è presente e `payload.sync_to_google_calendar` è `true`:
     * Viene istanziato il client Google Calendar API (`calendar.events()`).
     * Se l'access token è scaduto, viene automaticamente rinnovato con il `refresh_token` e salvato su DB.
     * Viene invocata la chiamata `events().insert(calendarId="primary", body={...})`:
       - **Titolo:** `"Prenotazione [Marca Modello] - [Nome Utente]"`
       - **Descrizione:** dettagli sul mezzo, utente e note.
       - **Start / End:** date in formato ISO 8601 UTC.
     * L'ID univoco restituito da Google viene salvato nella colonna `bookings.google_event_id`.
5. **Invio Notifiche Email via Gmail API (Background Task):**
   - Se il veicolo appartiene a un gruppo (`vehicle.group_id` non nullo):
     * Vengono recuperati tutti i membri del gruppo con preferenza attiva `email_notifications_enabled == True` (escludendo l'utente che effettua la prenotazione).
     * Se sono presenti destinatari, viene accodata una `BackgroundTask` per l'invio asincrono delle email tramite `send_booking_notification_emails`.
     * Il messaggio RFC 2822 include Oggetto formattato `[GarageSync] Nuova Prenotazione: [Veicolo] - [Data/Ora]`, dettagli formattati e viene codificato in Base64 URL-safe prima della chiamata a `gmail.users().messages().send(userId='me', body={'raw': ...})`.
     * Le credenziali per l'invio prioritizzano l'utente prenotante se ha collegato Google, con fallback sul proprietario del mezzo o sugli amministratori.
6. **Cancellazione Prenotazione (`DELETE /api/v1/bookings/{id}`):**
   - Se la prenotazione ha un `google_event_id` associato, viene invocata la chiamata `events().delete(calendarId="primary", eventId=google_event_id)`.
   - Se l'evento è già stato cancellato manualmente su Google Calendar (status HTTP 404 o 410), l'eccezione viene gestita silenziosamente senza bloccare la cancellazione locale.
   - Il record viene rimosso dal DB locale.

---

## 5. Endpoint Utenti e Preferenze (`/api/v1/users`)

| Metodo | Rotta | Auth | Descrizione |
|---|---|---|---|
| `GET` | `/me/preferences` | Sì | Restituisce le preferenze dell'utente loggato (`email_notifications_enabled`). |
| `PATCH` | `/me/preferences` | Sì | Aggiorna le preferenze utente (es. abilitazione o disabilitazione notifiche email). |

### Esempio Payload `PATCH /api/v1/users/me/preferences`
```json
{
  "email_notifications_enabled": false
}
```

### Risposta Successo
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "utente@garagesync.com",
  "full_name": "Mario Rossi",
  "role": "member",
  "email_notifications_enabled": false,
  "is_google_connected": true,
  "created_at": "2026-11-04T10:00:00Z"
}
```
