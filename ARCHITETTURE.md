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

---

## 2. Sicurezza e Gestione delle Sessioni

* **Autenticazione via Cookie HttpOnly:** I token JWT non vengono memorizzati nel `localStorage` del browser (vulnerabile ad attacchi XSS), ma inviati dal server tramite Cookie con flag `HttpOnly`, `Secure` e `SameSite=Lax`.
* **Persistenza al Refresh:** All'avvio dell'app React, una richiesta automatica a `/api/v1/auth/me` valida il cookie della sessione mantenendo l'utente autenticato senza richiedere nuovamente le credenziali.
* **Controllo Ruoli e Permessi (RBAC):** La verifica dei permessi per le operazioni nei gruppi (aggiunta/eliminazione veicoli) è applicata direttamente nei middleware/dependencies di FastAPI.