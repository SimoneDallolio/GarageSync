# Interfaccia Utente e Organizzazione Responsive

[Torna al README principale](../README.md)

---

L'interfaccia utente di GarageSync e sviluppata come Single Page Application (SPA) reattiva mediante **React 18**, **Vite** e **Tailwind CSS**. Il design e concepito secondo l'approccio mobile-first per garantire una consultazione rapida da smartphone durante l'utilizzo dei veicoli sul campo, affiancata da un layout ottimizzato per schermi desktop.

---

## 1. Struttura delle Viste Principali

L'applicazione e organizzata in sei viste principali gestite all'interno della cartella `frontend/src/pages/`:

1. **Autenticazione (`Auth.jsx`):**
   - Schermata di accesso e registrazione integrata con commutazione di tab.
   - Form di validazione per email, password (minimo 8 caratteri) e nome completo.
   - Feedback visivo per credenziali errate o indirizzi email duplicati.
2. **Panoramica / Home (`Home.jsx`):**
   - Riepilogo sintetico dei gruppi di appartenenza e dei veicoli immediatamente disponibili.
   - Visualizzazione dei prossimi turni prenotati dall'utente e dei turni attivi nella giornata.
   - Header superiore con saluto contestuale e accesso rapido al profilo.
3. **Gestione Gruppi (`Groups.jsx`):**
   - Creazione di nuovi gruppi e rilascio immediato del codice invito univoco.
   - Aderenza a gruppi esistenti mediante inserimento manuale del codice invito.
   - Gestione avanzata dei membri per gli amministratori: assegnazione ruoli (`ADMIN`, `MEMBER`, `DRIVER`) e concessione dei permessi di gestione veicoli.
4. **Parco Veicoli (`Vehicles.jsx`):**
   - Elenco a card di tutti i mezzi personali e condivisi con indicazione di targa, modello, tipo alimentazione e data di prossima revisione.
   - Visualizzazione dell'ultima posizione nota su mappa Leaflet integrata.
   - Scheda veicolo (`VehicleCard.jsx`) con ascolto in tempo reale dello stream SSE per la telemetria GPS.
   - Modale di modifica anagrafica e modale interattivo di selezione posizione di parcheggio.
5. **Calendario Prenotazioni (`Calendar.jsx`):**
   - Integrazione completa con **FullCalendar** (`@fullcalendar/react`).
   - Selettore filtri per veicolo con conteggio turni e associazione cromatica univoca.
   - Sezione superiore con vista mensile interattiva per pianificare e visualizzare i periodi di occupazione.
   - Sezione inferiore con bacheca cronologica (agenda dettagliata) dei turni imminenti, indicando conducente assegnato, orari e note.
   - Modale di creazione prenotazione (`BookingFormModal.jsx`) con selettore automatico degli autisti disponibili (`useAvailableDrivers`).
6. **Profilo Utente (`Profile.jsx`):**
   - Modifica delle informazioni personali (nome visualizzato e aggiornamento password).
   - Gestione preferenze di notifica (interruttore per abilitazione/disabilitazione email).
   - Sezione dedicata alla connessione e disconnessione dell'account Google OAuth per la sincronizzazione con Google Calendar.

---

## 2. Navigazione Responsiva: Desktop vs Mobile

Il sistema adotta due layout di navigazione distinti in base al breakpoint CSS (`md: 768px`):

```text
[Layout Mobile: < 768px]
+-------------------------------------------------+
| Header compatto con logo e avatar               |
+-------------------------------------------------+
|                                                 |
| Area di Contenuto Scorrevole                    |
| (con padding-bottom: pb-24 per non coprire      |
| gli elementi interattivi inferiori)             |
|                                                 |
+-------------------------------------------------+
| BottomNav fissa: Home | Gruppi | Veicoli | ...  |
+-------------------------------------------------+

[Layout Desktop: >= 768px]
+-------------------+-----------------------------+
| DesktopSidebar    | Header desktop              |
| fissa laterale:   +-----------------------------+
| - Logo            |                             |
| - Navigazione     | Area di Contenuto Principale|
| - Info Utente     | (griglie a colonne multiple,|
| - Logout          |  calendario esteso)         |
|                   |                             |
+-------------------+-----------------------------+
```

- **Dispositivi Mobili (`BottomNav.jsx`):**
  La barra di navigazione e posizionata sul fondo dello schermo con `fixed bottom-0 left-0 right-0 z-40`, sfondo bianco con bordo superiore sottile e icone touch-friendly ad alta visibilita.
- **Dispositivi Desktop (`DesktopSidebar.jsx`):**
  Su schermi con larghezza pari o superiore a 768px, la barra inferiore viene nascosta e subentra una barra laterale verticale a larghezza fissa (64 unità Tailwind), con evidenziazione grafica della rotta attiva.

---

## 3. Gestione Modali con React Portals

I componenti modali (`Modal.jsx`, `BookingFormModal.jsx`, `VehicleFormModal.jsx`, `AddMemberModal.jsx`) sono realizzati tramite `createPortal` montato direttamente su `document.body`:

- **Isolamento dell'Albero DOM:** Evita problemi di sovrapposizione z-index o overflow con i container genitori.
- **Esperienza Utente:**
  - Blocco dello scorrimento del corpo pagina (`document.body.classList.add("overflow-hidden")`) per l'intera durata di apertura del modale.
  - Backdrop semitrasparente con effetto sfocatura (`backdrop-blur-sm`).
  - Chiusura rapida tramite pressione del tasto `Escape` o click sullo sfondo esterno.

---

## 4. Coerenza Cromatica e Tipografica

La configurazione stilistica in `tailwind.config.js` definisce un set di colori istituzionali derivati dall'identita visiva di GarageSync:

| Nome Token | Valore Esadecimale | Utilizzo Principale |
|---|---|---|
| `garage.primary` | `#0D1B2A` | Sfondi scuri, intestazioni principali, contrasti elevati. |
| `garage.accent` | `#194456` | Elementi attivi, pulsanti primari, badge veicoli, marker mappa. |
| `garage.accentDark` | `#0f2a36` | Stati hover dei pulsanti primari e accenti scuri. |
| `garage.background` | `#F4F6F8` | Sfondo generale dell'applicazione per ridurre l'affaticamento visivo. |

Ogni tipologia di veicolo (`auto`, `furgone`, `biciclo`) viene renderizzata attraverso il componente deterministico `VehicleTypeIcon.jsx`, assicurando coerenza visiva su tutte le schermate del portale.
