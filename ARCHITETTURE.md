# Specifiche Architetturali e Scelte Tecnologiche

Questo documento illustra le motivazioni tecniche alla base dell'architettura scelta per la piattaforma di gestione veicoli.

---

## 1. Scelta dello Stack Tecnologico

### Database: PostgreSQL (vs NoSQL / SQLite)
* **Perché PostgreSQL:** Il dominio applicativo si basa su **relazioni stringenti e vincoli di integrità referenziale** (Utenti <-> Gruppi <-> Permessi <-> Veicoli <-> Prenotazioni).
* **Gestione Concorrenza Calendario:** PostgreSQL supporta i vincoli di esclusione nativi (`EXCLUDE constraint` su tipi `TSRANGE`). Questo garantisce a livello di DB che lo stesso veicolo non possa essere sovrapprenotato nello stesso intervallo di tempo, evitando *race condition*.
* **Perché non MongoDB/NoSQL:** La struttura dei dati è fortemente strutturata e relazionale; un database NoSQL avrebbe richiesto una complessa gestione manuale dell'integrità dei dati a livello di applicazione.
* **Perché non SQLite in produzione:** SQLite è stato usato solo in fase iniziale di prototipazione rapida. Per l'ambiente containerizzato si usa PostgreSQL per supportare la concorrenza multi-utente e la persistenza transazionale completa.

### Backend API: FastAPI - Python (vs Node.js/Express)
* **Documentazione Automatica:** Genera nativamente le specifiche OpenAPI e l'interfaccia **Swagger UI** (`/docs`), facilitando il collaudo delle API e la presentazione del progetto.
* **Validazione Dati Integrata:** Sfrutta **Pydantic** per la validazione automatica dei dati in ingresso, rifiutando payload errati prima che raggiungano la logica di business.
* **Prestazioni e Asincronia:** Basato su ASGI (Uvicorn/Starlette), FastAPI offre prestazioni elevate ed è nativamente predisposto per operazioni asincrone.

### Frontend: React con Vite (vs Jinja2 / Server-Side Rendering)
* **Separazione delle Responsabilità (Decoupling):** L'architettura separa nettamente il Backend (API Stateless) dal Frontend (Single Page Application).
* **Perché NON Jinja2 (Server-Side Rendering):**
  * Jinja2 ricarica l'intera pagina HTML a ogni interazione, rendendo l'esperienza utente lenta ed farraginoso la gestione di interfacce dinamiche (come la vista a calendario delle occupazioni dei mezzi).
  * Con React, l'interfaccia aggiorna solo i componenti necessari in tempo reale tramite chiamate JSON asincrone (`fetch`/`axios`).
  * Con Jinja2, la logica di presentazione e quella di backend si sovrappongono. Con React, la logica di business risiede al 100% nel backend via API RESTful.

### Frontend mobile-first e comunicazione API
* **Interfaccia:** React usa componenti separati per autenticazione, Home, Gruppi e Profilo; Tailwind applica una palette derivata dal logo (`garage.primary`, `garage.accent`, `garage.accentDark`, `garage.background`).
* **Sessione browser:** Axios è configurato con `withCredentials: true`. Il JWT rimane nel cookie `HttpOnly`, quindi JavaScript non può leggerlo; il frontend recupera l'utente tramite `GET /api/v1/auth/me`.
* **Navigazione:** la dashboard usa una bottom navigation fissa, mobile-first, con quattro sezioni: **Home**, **Gruppi**, **Veicoli** e **Calendario**. Il contenuto ha padding inferiore per non venire coperto dalla barra. Il Profilo è raggiungibile dall'header sticky della Home, che mostra il saluto personalizzato usando il primo nome dell'utente.
* **Gruppi:** la relativa dashboard mostra membri, ruoli, codice invito copiabile e veicoli associati. Gli ADMIN possono promuovere o rimuovere membri e gestire le associazioni dei veicoli; MEMBER e VIEWER ricevono solo i permessi esplicitamente assegnati.
* **Regola sui veicoli:** l'assegnazione di un veicolo personale a un gruppo aggiunge `group_id` senza rimuovere `owner_id`. La rimozione dal gruppo è non distruttiva: aggiorna `group_id` a `null` e il veicolo torna personale. La cancellazione del record è un'operazione separata, soggetta a permessi.

---

## 2. Sicurezza e Gestione delle Sessioni

* **Autenticazione via Cookie HttpOnly:** I token JWT non vengono memorizzati nel `localStorage` del browser (vulnerabile ad attacchi XSS), ma inviati dal server tramite Cookie con flag `HttpOnly` e `SameSite=Lax`. In produzione il cookie deve inoltre usare `Secure=True`, quindi essere trasmesso esclusivamente via HTTPS.
* **Persistenza al Refresh:** All'avvio dell'app React, una richiesta automatica a `/api/v1/auth/me` valida il cookie della sessione mantenendo l'utente autenticato senza richiedere nuovamente le credenziali.
* **Controllo Ruoli e Permessi (RBAC):** La verifica dei permessi per le operazioni nei gruppi (aggiunta/eliminazione veicoli) è applicata direttamente nei middleware/dependencies di FastAPI.

---

## 3. Schema delle API REST

L'API è esposta da FastAPI all'indirizzo `http://localhost:8000`. La documentazione interattiva generata automaticamente è disponibile in Swagger UI: `http://localhost:8000/docs`.

Gli endpoint della prima versione usano il prefisso comune `/api/v1`. I payload sono in JSON e le risposte rispettano i modelli Pydantic definiti dal backend.

### Schema generale delle richieste

```text
React / client HTTP
        |
        | richiesta JSON + credentials: "include"
        v
FastAPI router (/api/v1/...)
        |
        +--> validazione Pydantic
        |
        +--> dependency get_db() ---> PostgreSQL
        |
        +--> get_current_user() ---> JWT nel cookie / header
        v
Risposta JSON + eventuale Set-Cookie HttpOnly
```

### API di sistema

| Metodo | Endpoint | Autenticazione | Cosa fa | Risposta principale |
| --- | --- | --- | --- | --- |
| `GET` | `/` | No | Reindirizza alla documentazione Swagger. | Redirect `307` verso `/docs` |
| `GET` | `/health` | No | Verifica che il servizio FastAPI sia in esecuzione. | `200` — `{ "status": "ok" }` |
| `GET` | `/docs` | No | Espone Swagger UI per provare e consultare le API. | `200` — pagina HTML |

### API di autenticazione

| Metodo | Endpoint | Auth | Cosa fa | Esiti |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | No | Crea un account, dopo aver verificato che l'email non sia già registrata. La password viene salvata solo come hash bcrypt. | `201`, `400`, `422` |
| `POST` | `/api/v1/auth/login` | No | Verifica email e password. Se valide, genera un JWT e lo invia nel cookie `access_token`. | `200`, `401`, `422` |
| `POST` | `/api/v1/auth/logout` | No | Elimina il cookie `access_token` dal browser, terminando la sessione locale. | `200` |
| `GET` | `/api/v1/auth/me` | Sì | Legge e verifica il JWT, quindi restituisce il profilo dell'utente autenticato. | `200`, `401` |
| `PATCH` | `/api/v1/auth/me` | Sì | Aggiorna `full_name` e/o password dell'utente autenticato; l'email rimane immutabile. | `200`, `401`, `422` |

#### Registrazione — `POST /api/v1/auth/register`

**Payload richiesto**

```json
{
  "email": "mario.rossi@example.com",
  "password": "una-password-di-almeno-8-caratteri",
  "full_name": "Mario Rossi"
}
```

**Risposta `201 Created`**

```json
{
  "id": 1,
  "email": "mario.rossi@example.com",
  "full_name": "Mario Rossi",
  "created_at": "2026-11-01T19:00:00"
}
```

Se l'email esiste già, il server restituisce `400 Bad Request`. Un payload non valido (ad esempio email errata o password troppo breve) produce `422 Unprocessable Entity`.

#### Login — `POST /api/v1/auth/login`

**Payload richiesto**

```json
{
  "email": "mario.rossi@example.com",
  "password": "una-password-di-almeno-8-caratteri"
}
```

**Risposta `200 OK`**

```json
{
  "message": "Accesso effettuato con successo.",
  "user_id": 1
}
```

Inoltre FastAPI invia l'header `Set-Cookie` con `access_token=Bearer <JWT>`, `HttpOnly` e `SameSite=Lax`. Il token non è incluso nel corpo JSON e non deve essere salvato dal frontend in `localStorage`.

#### Utente corrente — `GET /api/v1/auth/me`

Non richiede un body. Il browser invia automaticamente il cookie quando il client HTTP usa `credentials: "include"`; per test tecnici è accettato anche l'header:

```text
Authorization: Bearer <JWT>
```

**Risposta `200 OK`**

```json
{
  "id": 1,
  "email": "mario.rossi@example.com",
  "full_name": "Mario Rossi",
  "created_at": "2026-11-01T19:00:00"
}
```

In assenza di token, con token scaduto, firma non valida o utente non più esistente, la risposta è `401 Unauthorized`.

#### Aggiornamento profilo — `PATCH /api/v1/auth/me`

Richiede una sessione JWT valida. È possibile inviare uno o entrambi i campi:

```json
{
  "full_name": "Mario Rossi",
  "password": "nuova-password-di-almeno-8-caratteri"
}
```

La password, quando presente, viene nuovamente cifrata con bcrypt. L'email è in sola lettura in questa versione per evitare modifiche non verificate dell'identità di accesso.

### Flusso della sessione

```text
1. Registrazione
   Client -- POST /auth/register --> API -- hash bcrypt --> users

2. Login
   Client -- POST /auth/login --> API -- verifica hash --> users
   Client <-- Set-Cookie: access_token=Bearer JWT -- API

3. Richiesta protetta / ripristino dopo refresh
   Client -- GET /auth/me + cookie --> API -- verifica JWT --> users
   Client <-- UserOut ------------------ API

4. Logout
   Client -- POST /auth/logout --> API
   Client <-- Set-Cookie che elimina access_token -- API
```

Il JWT contiene l'identificativo dell'utente nel claim `sub`, ha firma `HS256` e una durata configurabile tramite `ACCESS_TOKEN_EXPIRE_MINUTES` (60 minuti per impostazione predefinita). La chiave di firma è fornita dalla variabile d'ambiente `SECRET_KEY` e deve essere impostata con un valore lungo e segreto prima della distribuzione in produzione.
