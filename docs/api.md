# Documentazione API e Integrazione Google (Calendar & Gmail)

Questo documento approfondisce le API REST di GarageSync, con particolare focus sui flussi di autenticazione OAuth 2.0 per Google Calendar, le notifiche tramite Gmail API, la gestione veicoli per tipologia e le preferenze utente.

Tutte le API REST sono versionate con il prefisso `/api/v1` ed è possibile consultarle in formato interattivo su Swagger UI all'indirizzo [http://localhost:8000/docs](http://localhost:8000/docs).

---

## 1. Flusso OAuth 2.0 e Google APIs (Calendar & Gmail)

GarageSync integra Google Workspace con autorizzazioni granulari per sincronizzare automaticamente i turni sul calendario e inviare notifiche email di gruppo.

### Ambiti (Scopes) OAuth 2.0
- `https://www.googleapis.com/auth/calendar.events`: Consente la creazione, aggiornamento e cancellazione degli eventi sul calendario e l'aggiunta di invitati.
- `https://www.googleapis.com/auth/gmail.send`: Consente l'invio asincrono di notifiche email per le prenotazioni ai membri del gruppo.

### Architettura del Flusso OAuth

1. **Richiesta URL di Autorizzazione (`GET /api/v1/auth/google/connect`):**
   - Accetta parametro query opzionale `service` (`calendar` o `gmail`). In base al parametro, richiede unicamente lo scope pertinente o l'insieme completo.
   - Genera uno stato crittografico firmato contenente l'ID utente (`state`).
   - Restituisce l'URL `accounts.google.com/o/oauth2/auth` configurato con:
     * `access_type=offline` (richiede il `refresh_token` per sincronizzazioni a lungo termine).
     * `prompt=consent` (forza il rilascio del refresh token).
     * `scope`: `https://www.googleapis.com/auth/calendar.events` e/o `https://www.googleapis.com/auth/gmail.send`.

2. **Redirect & Consenso Utente:**
   - L'utente effettua l'autorizzazione e Google lo reindirizza all'URI configurato:
     `http://localhost:5173/calendar?code=4/0AX4X...`

3. **Scambio del Token (`POST /api/v1/auth/google/exchange-token`):**
   - Il frontend intercetta il parametro `?code=` via `useEffect` (con guard `useRef` anti-doppia esecuzione).
   - Invia il payload JSON `{ "code": "4/0AX4X..." }` al backend.
   - Il backend scambia il codice con Google tramite `flow.fetch_token(code=code)`.
   - Rileva gli ambiti effettivi concessi (`granted_scopes`) e li unisce a quelli già salvati nel DB, salvando `access_token`, `refresh_token` e `scopes` nella colonna `google_tokens` dell'utente.
   - I flag dinamici `is_calendar_connected` e `is_gmail_connected` riflettono immediatamente i permessi effettivi.

4. **Scollegamento e Revoca:**
   - `POST /api/v1/auth/google/disconnect-calendar`: Rimuove il permesso Calendar dai token salvati.
   - `POST /api/v1/auth/google/disconnect-gmail`: Rimuove il permesso Gmail dai token salvati.
   - `POST` o `DELETE /api/v1/auth/google/disconnect`: Rimuove completamente tutti i token Google dell'utente.

---

## 2. Endpoint Autenticazione e OAuth (`/api/v1/auth`)

| Metodo | Rotta | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/register` | No | Registra un nuovo utente con password hash bcrypt. |
| `POST` | `/login` | No | Autentica l'utente e invia il JWT nel cookie `access_token` HttpOnly. |
| `POST` | `/logout` | No | Cancella il cookie di sessione. |
| `GET` | `/me` | Sì | Restituisce il profilo dell'utente loggato con i flag `is_calendar_connected` e `is_gmail_connected`. |
| `PATCH` | `/me` | Sì | Aggiorna nome completo o password dell'utente. |
| `GET` | `/google/connect` | Sì | Genera l'URL OAuth2 (supporta parametro `service=calendar` o `service=gmail`). |
| `POST` | `/google/exchange-token` | Sì | Scambia il codice OAuth, effettua il merge degli scope e salva i token. |
| `POST` | `/google/disconnect-calendar` | Sì | Scollega selettivamente Google Calendar. |
| `POST` | `/google/disconnect-gmail` | Sì | Scollega selettivamente l'integrazione Gmail. |
| `POST` / `DELETE` | `/google/disconnect` | Sì | Rimuove tutti i token Google dal profilo utente (disconnessione completa). |

### Esempio Payload `/google/exchange-token`
```json
{
  "code": "4/0AY0e-xxxx..."
}
```

---

## 3. Endpoint Utenti e Preferenze (`/api/v1/users`)

| Metodo | Rotta | Auth | Descrizione |
|---|---|---|---|
| `GET` | `/me/preferences` | Sì | Restituisce le preferenze dell'utente loggato (`email_notifications_enabled`). |
| `PATCH` | `/me/preferences` | Sì | Aggiorna le preferenze utente (es. abilitazione o disattivazione notifiche email). |

### Esempio Richiesta `PATCH /api/v1/users/me/preferences`
```json
{
  "email_notifications_enabled": false
}
```

### Risposta Successo
```json
{
  "id": 1,
  "email": "mario.rossi@example.com",
  "full_name": "Mario Rossi",
  "role": "member",
  "email_notifications_enabled": false,
  "is_calendar_connected": true,
  "is_gmail_connected": true,
  "created_at": "2026-11-04T10:00:00Z"
}
```

---

## 4. Endpoint Prenotazioni / Calendario (`/api/v1/bookings`)

| Metodo | Rotta | Auth | Descrizione |
|---|---|---|---|
| `GET` | `/` | Sì | Elenca le prenotazioni dell'utente e dei gruppi a cui appartiene (supporta filtri `start_date` e `end_date`). |
| `POST` | `/` | Sì | Crea una nuova prenotazione, sincronizza con Google Calendar e notifica via Gmail. |
| `GET` | `/vehicle/{vehicle_id}` | Sì | Restituisce lo storico prenotazioni di uno specifico veicolo. |
| `DELETE` | `/{booking_id}` | Sì | Cancella una prenotazione (rimuovendo l'evento corrispondente su Google Calendar). |

### Logica di Sincronizzazione e Notifiche

Quando viene invocato `POST /api/v1/bookings/`:
1. **Verifica anti-collisione:** controlla che non ci siano turni sovrapposti sullo stesso mezzo.
2. **Google Calendar con Invitati:** se `sync_to_google_calendar == true`, crea l'evento su Google Calendar includendo come `attendees` tutti i membri del gruppo e inviando gli aggiornamenti con `sendUpdates='all'`.
3. **Notifiche Asincrone via Gmail API:** tramite `BackgroundTasks`, individua i membri del gruppo con `email_notifications_enabled == true` e invia un'email formattata RFC 2822 tramite `gmail.users().messages().send()`.

---

## 5. Endpoint Veicoli (`/api/v1/vehicles`)

| Metodo | Rotta | Auth | Descrizione |
|---|---|---|---|
| `GET` | `/` | Sì | Elenca tutti i veicoli con coordinate geografiche e tipologia. |
| `POST` | `/` | Sì | Registra un veicolo con `brand`, `model`, `license_plate`, `vehicle_type` (`auto`, `furgone`, `biciclo`) e opzionale `group_id`. |
| `GET` | `/{vehicle_id}` | Sì | Restituisce il dettaglio del veicolo. |
| `PATCH` | `/{vehicle_id}` | Sì | Modifica le proprietà di un veicolo, inclusa la tipologia (`vehicle_type`). |
| `PATCH` | `/{vehicle_id}/location` | Sì | Aggiorna posizione GPS (`latitude`, `longitude`, `location_name`). |
| `DELETE` | `/{vehicle_id}` | Sì | Elimina un veicolo (soggetto a permessi). |

### Esempio Payload Creazione Veicolo
```json
{
  "brand": "Fiat",
  "model": "Ducato",
  "license_plate": "AA123BB",
  "vehicle_type": "furgone",
  "notes": "Mezzo commerciale per trasporto materiali",
  "group_id": 1
}
```

---

## 6. Layout UI & Componenti Frontend

- **Schermata Calendario (`Calendar.jsx`):**
  - Header standardizzato con titolo e pulsante primario `+ Nuova Prenotazione`.
  - Banner discreto con link al Profilo se Google Calendar non è collegato.
  - Card Legenda interattiva che funge da selettore di filtro per visualizzare solo le prenotazioni del mezzo selezionato (con conteggio turni).
  - Visualizzazione verticale unificata: griglia mensile interattiva FullCalendar in alto e Bacheca / Agenda cronologica dettagliata sotto.
- **Schermata Profilo (`Profile.jsx`):**
  - Card Notifiche Email con interruttore per `email_notifications_enabled`.
  - Card dedicate separate per Google Calendar e Gmail API con badge di stato e pulsanti specifici di connessione e disconnessione.
- **Barra di Navigazione Mobile (`BottomNav.jsx`):**
  - Include 5 tab: Home, Gruppi, Veicoli, Calendario e Profilo.
