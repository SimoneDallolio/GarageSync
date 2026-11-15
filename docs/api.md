# API REST e Controllo degli Accessi

[Torna al README principale](../README.md)

---

Le API di GarageSync sono esposte con prefisso `/api/v1` e documentate interattivamente tramite Swagger UI all'indirizzo `http://localhost:8000/docs`.

Tutte le richieste e le risposte adottano il formato JSON con codifica UTF-8. La validazione dei payload in ingresso e la serializzazione delle risposte sono interamente gestite tramite schemi Pydantic v2.

---

## 1. Meccanismo di Autenticazione e Sicurezza

L'autenticazione si basa su **JSON Web Token (JWT)** firmati con algoritmo crittografico `HS256`.

- **Trasmissione e Storage dei Token:** All'atto del login, il server genera il token e lo imposta nell'intestazione di risposta tramite un cookie HTTP:
  ```http
  Set-Cookie: access_token="Bearer <JWT_TOKEN>"; HttpOnly; Path=/; SameSite=Lax
  ```
- **Protezione XSS:** Poiche il cookie e contrassegnato con la direttiva `HttpOnly`, non e accessibile da codice JavaScript nel browser, azzerando il rischio di furto del token tramite vulnerabilita di Cross-Site Scripting.
- **Validazione Automatica delle Sessioni:** Il frontend invia le chiamate con `withCredentials: true`. La dependency FastAPI `get_current_user` estrae il token dal cookie (o in alternativa dall'header `Authorization: Bearer <token>`), verifica la firma, decodifica il subject (`sub = user_id`) e carica l'istanza dell'utente dal database. Se il token e scaduto o non valido, viene restituito lo stato `401 Unauthorized`.

---

## 2. Controllo degli Accessi Basato sui Ruoli (RBAC)

All'interno di ciascun gruppo, i membri possiedono uno dei seguenti ruoli definiti nell'enum `GroupRole`:

1. **ADMIN:**
   - Gestione completa del gruppo (rinomina, cancellazione).
   - Aggiunta e rimozione dei membri.
   - Modifica dei ruoli e dei permessi specifici (`can_add_vehicle`, `can_remove_vehicle`).
   - Associazione e disassociazione di veicoli.
   - Creazione, modifica e cancellazione di qualunque prenotazione del gruppo.
2. **MEMBER:**
   - Visualizzazione dei veicoli e del calendario condiviso del gruppo.
   - Creazione delle proprie prenotazioni e cancellazione esclusiva delle prenotazioni create da se stesso.
   - Aggiunta o rimozione di veicoli solo se esplicitamente autorizzato dai flag booleani `can_add_vehicle` o `can_remove_vehicle`.
3. **DRIVER:**
   - Profilo dedicato ai conducenti (es. autisti designati).
   - Puo essere selezionato e assegnato come conducente (`driver_id`) in fase di prenotazione.
   - Non puo creare prenotazioni per proprio conto (blocco applicato in `POST /api/v1/bookings`).
   - Visualizza nel calendario i turni in cui e designato come conducente.

---

## 3. Prevenzione dei Conflitti nelle Prenotazioni

Il servizio `booking_service.py` esegue una doppia verifica vincolante prima di persistere una prenotazione in `POST /api/v1/bookings` e in `PATCH /api/v1/bookings/{id}`:

1. **Conflitto sul Veicolo:**
   Verifica che non esistano prenotazioni gia confermate per lo stesso `vehicle_id` il cui intervallo si sovrapponga a quello richiesto:
   $$\text{inizio\_esistente} < \text{fine\_nuova} \quad \land \quad \text{fine\_esistente} > \text{inizio\_nuova}$$
   In presenza di sovrapposizione, l'API solleva un'eccezione HTTP `409 Conflict` con messaggio esplicito.
2. **Conflitto sull'Autista:**
   Se la prenotazione prevede un autista designato (`driver_id`), il sistema verifica su scala globale (anche attraverso gruppi differenti) che l'utente non sia gia impegnato in un altro turno contemporaneo. In caso di collisione, viene restituito lo stato HTTP `409 Conflict`.
3. **Validita Temporale dell'Intervallo:**
   Viene verificato che la data di fine sia strettamente successiva alla data di inizio e che l'intervallo non sia posizionato nel passato rispetto all'orario UTC corrente (`400 Bad Request`).

---

## 4. Elenco degli Endpoint REST Principali

### Autenticazione e Account (`/api/v1/auth`)

| Metodo | Percorso | Autenticazione | Descrizione |
|---|---|---|---|
| `POST` | `/auth/register` | No | Registra un nuovo utente. Richiede `email`, `password` (minimo 8 caratteri) e `full_name`. |
| `POST` | `/auth/login` | No | Autentica con credenziali e rilascia il cookie `access_token`. |
| `POST` | `/auth/logout` | No | Cancella il cookie di sessione invalidando l'accesso locale. |
| `GET` | `/auth/me` | Si | Restituisce il profilo dell'utente autenticato e lo stato di connessione a Google Calendar. |
| `PATCH` | `/auth/me` | Si | Aggiorna `full_name` o `password` dell'utente autenticato. |
| `GET` | `/auth/google/connect` | Si | Genera l'URL di autorizzazione per il flusso Google OAuth 2.0. |
| `POST` | `/auth/google/exchange-token` | Si | Scambia il codice temporaneo OAuth con i token di accesso e rinnovo Google. |
| `POST` / `DELETE` | `/auth/google/disconnect` | Si | Rimuove i token Google dal profilo utente disattivando la sincronizzazione esterna. |

### Gruppi di Condivisione (`/api/v1/groups`)

| Metodo | Percorso | Autenticazione | Descrizione |
|---|---|---|---|
| `GET` | `/groups/` | Si | Elenca tutti i gruppi a cui l'utente appartiene, con membri, ruoli e veicoli. |
| `POST` | `/groups/` | Si | Crea un nuovo gruppo. L'utente creatore assume automaticamente il ruolo `ADMIN`. |
| `POST` | `/groups/join` | Si | Consente l'adesione a un gruppo esistente tramite `invite_code`. |
| `DELETE` | `/groups/{group_id}` | Si | Elimina il gruppo (riservato agli `ADMIN`). |
| `POST` | `/groups/{group_id}/members` | Si | Aggiunge un membro specificandone email, ruolo e permessi veicoli. |
| `PATCH` | `/groups/{group_id}/members/{user_id}` | Si | Modifica ruolo o permessi di un membro esistente. |
| `DELETE` | `/groups/{group_id}/members/{user_id}` | Si | Rimuove un utente dal gruppo o permette l'uscita spontanea. |
| `GET` | `/groups/{group_id}/available-drivers` | Si | Elenca gli autisti con ruolo `DRIVER` disponibili in un dato intervallo orario. |
| `POST` | `/groups/{group_id}/vehicles/{vehicle_id}` | Si | Assegna un veicolo personale al gruppo. |

### Gestione Veicoli (`/api/v1/vehicles`)

| Metodo | Percorso | Autenticazione | Descrizione |
|---|---|---|---|
| `GET` | `/vehicles/` | Si | Elenca i veicoli personali e quelli di tutti i gruppi di cui l'utente e membro. |
| `POST` | `/vehicles/` | Si | Crea un veicolo personale o di gruppo (verificando il permesso `can_add_vehicle`). |
| `GET` | `/vehicles/{vehicle_id}` | Si | Restituisce i dettagli completi del veicolo e l'ultima posizione registrata. |
| `PUT` / `PATCH` | `/vehicles/{vehicle_id}` | Si | Aggiorna le caratteristiche anagrafiche, tecniche o le note del veicolo. |
| `PATCH` | `/vehicles/{vehicle_id}/location` | Si | Aggiorna manualmente coordinate (`latitude`, `longitude`) e nome della posizione. |
| `DELETE` | `/vehicles/{vehicle_id}` | Si | Elimina o disassocia il veicolo in base ai privilegi del richiedente. |

### Prenotazioni e Calendario (`/api/v1/bookings`)

| Metodo | Percorso | Autenticazione | Descrizione |
|---|---|---|---|
| `GET` | `/bookings/` | Si | Recupera le prenotazioni visibili all'utente. Supporta i filtri query `start_date`, `end_date` e `vehicle_id`. |
| `POST` | `/bookings/` | Si | Crea una prenotazione dopo validazione anti-conflitto, sincronizza Google Calendar e avvia l'invio delle notifiche email. |
| `GET` | `/bookings/{booking_id}` | Si | Restituisce il dettaglio di una specifica prenotazione. |
| `PATCH` | `/bookings/{booking_id}` | Si | Modifica orari, note o autista di una prenotazione esistente (con rivalutazione conflitti). |
| `DELETE` | `/bookings/{booking_id}` | Si | Cancella la prenotazione e rimuove il corrispondente evento su Google Calendar. |
| `GET` | `/bookings/vehicle/{vehicle_id}` | Si | Restituisce lo storico completo delle prenotazioni per un singolo veicolo. |

### Preferenze Utente (`/api/v1/users`)

| Metodo | Percorso | Autenticazione | Descrizione |
|---|---|---|---|
| `GET` | `/users/me/preferences` | Si | Restituisce le preferenze di notifica email dell'utente. |
| `PATCH` | `/users/me/preferences` | Si | Abilita o disabilita il flag `email_notifications_enabled`. |

### Telemetria e Posizione Live (`/api/v1/telemetry`)

| Metodo | Percorso | Autenticazione | Descrizione |
|---|---|---|---|
| `POST` | `/telemetry` | Header `X-Device-Key` | Riceve le coordinate GPS dal dispositivo/tracker remoto, aggiorna il database e pubblica l'evento sul broker SSE. |
| `GET` | `/vehicles/{vehicle_id}/telemetry/stream` | Cookie JWT | Apre una connessione persistente SSE (Server-Sent Events) per ricevere in tempo reale le coordinate del veicolo. |
