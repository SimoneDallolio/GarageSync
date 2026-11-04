import { useEffect, useRef, useState } from "react";

import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { authApi, bookingsApi, vehiclesApi } from "../services/api";

const INPUT_STYLE =
  "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

function formatDateTime(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Calendar() {
  const { user, isGoogleConnected, refreshUser } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  // Modale creazione prenotazione
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [syncToGoogle, setSyncToGoogle] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Guard per prevenire la doppia esecuzione dello scambio del code OAuth
  const exchangeExecuted = useRef(false);

  // Filtro
  const [filterVehicleId, setFilterVehicleId] = useState("all");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [bookingsRes, vehiclesRes] = await Promise.all([
        bookingsApi.list(),
        vehiclesApi.list(),
      ]);
      setBookings(bookingsRes.data);
      setVehicles(vehiclesRes.data);
      setSyncToGoogle(isGoogleConnected);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Impossibile caricare i dati del calendario."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const oauthError = params.get("error");

    if (code) {
      if (exchangeExecuted.current) return;
      exchangeExecuted.current = true;

      // Pulisci subito l'URL
      window.history.replaceState({}, document.title, window.location.pathname);

      authApi
        .exchangeGoogleCode(code)
        .then(async () => {
          setActionNotice("Google Calendar collegato con successo!");
          await refreshUser();
          loadData();
        })
        .catch((err) => {
          setError(
            err.response?.data?.detail ||
              "Errore durante lo scambio dell'autorizzazione Google."
          );
          loadData();
        });
      return;
    }

    if (oauthError || params.get("google_calendar") === "error") {
      setError("Autorizzazione Google Calendar negata o annullata.");
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get("google_calendar") === "success") {
      setActionNotice("Google Calendar collegato con successo!");
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    loadData();
  }, []);

  const handleConnectGoogle = async () => {
    setError("");
    try {
      const res = await authApi.getGoogleConnectUrl();
      if (res.data?.authorization_url) {
        window.location.href = res.data.authorization_url;
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Impossibile avviare il collegamento con Google Calendar."
      );
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!window.confirm("Sei sicuro di voler scollegare Google Calendar?")) return;
    setError("");
    try {
      await authApi.disconnectGoogleCalendar();
      setActionNotice("Google Calendar scollegato.");
      await refreshUser();
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Errore durante lo scollegamento di Google Calendar."
      );
    }
  };

  const handleOpenModal = () => {
    setError("");
    setSelectedVehicleId(vehicles.length > 0 ? String(vehicles[0].id) : "");

    // Preimposta date di default: da ora prossima a ora successiva
    const now = new Date();
    now.setMinutes(0, 0, 0);
    now.setHours(now.getHours() + 1);
    const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    const toLocalISO = (d) => {
      const pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
        d.getHours()
      )}:${pad(d.getMinutes())}`;
    };

    setStartTime(toLocalISO(now));
    setEndTime(toLocalISO(inTwoHours));
    setSyncToGoogle(isGoogleConnected);
    setIsModalOpen(true);
  };

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    if (!selectedVehicleId) {
      setError("Seleziona un veicolo.");
      return;
    }
    if (!startTime || !endTime) {
      setError("Inserisci data e ora di inizio e fine.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await bookingsApi.create({
        vehicle_id: parseInt(selectedVehicleId, 10),
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString(),
        sync_to_google_calendar: syncToGoogle,
      });
      setIsModalOpen(false);
      setActionNotice("Prenotazione creata! Notifiche inviate ai membri del gruppo.");
      await loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Errore nella creazione della prenotazione.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBooking = async (bookingId) => {
    if (!window.confirm("Confermi di voler cancellare questa prenotazione?")) return;
    try {
      await bookingsApi.remove(bookingId);
      setActionNotice("Prenotazione rimossa.");
      await loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Impossibile eliminare la prenotazione.");
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (filterVehicleId === "all") return true;
    return String(b.vehicle_id) === filterVehicleId;
  });

  return (
    <main className="min-h-screen bg-garage-background px-4 pb-24 pt-6">
      <div className="mx-auto max-w-lg space-y-6">
        {/* Banner Google Calendar */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-garage-accent">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <rect x="3.5" y="5" width="17" height="15" rx="2" />
                  <path strokeLinecap="round" d="M7.5 3v4M16.5 3v4M3.5 10h17" />
                </svg>
              </div>
              <div>
                <h2 className="text-sm font-bold text-garage-primary">
                  Google Calendar
                </h2>
                <p className="text-xs text-slate-500">
                  {isGoogleConnected
                    ? "Account Google collegato: le prenotazioni possono essere sincronizzate sul tuo calendario."
                    : "Sincronizza automaticamente le tue prenotazioni su Google Calendar."}
                </p>
              </div>
            </div>

            {isGoogleConnected ? (
              <button
                type="button"
                onClick={handleDisconnectGoogle}
                className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
              >
                Scollega
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                className="shrink-0 flex items-center gap-1.5 rounded-xl bg-garage-primary px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent"
              >
                <span>Collega Google Calendar</span>
              </button>
            )}
          </div>
        </section>

        {/* Notifiche ed Errori */}
        {actionNotice && (
          <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <span>{actionNotice}</span>
            <button
              type="button"
              onClick={() => setActionNotice("")}
              className="font-bold"
            >
              ×
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              className="font-bold"
            >
              ×
            </button>
          </div>
        )}

        {/* Intestazione e Azione Crea */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-garage-primary">Calendario Prenotazioni</h1>
            <p className="text-xs text-slate-500">Gestisci i turni e i veicoli condivisi</p>
          </div>
          <button
            type="button"
            onClick={handleOpenModal}
            disabled={vehicles.length === 0}
            className="rounded-xl bg-garage-primary px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent disabled:opacity-50"
          >
            + Nuova Prenotazione
          </button>
        </div>

        {/* Filtro veicolo */}
        {vehicles.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="vehicle-filter" className="text-xs font-semibold text-slate-600">
              Filtra:
            </label>
            <select
              id="vehicle-filter"
              value={filterVehicleId}
              onChange={(e) => setFilterVehicleId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none"
            >
              <option value="all">Tutti i veicoli</option>
              {vehicles.map((v) => (
                <option key={v.id} value={String(v.id)}>
                  {v.brand} {v.model} ({v.license_plate})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Lista Prenotazioni */}
        {loading ? (
          <div className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            Caricamento prenotazioni…
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
            <p className="font-semibold text-garage-primary">Nessuna prenotazione trovata</p>
            <p className="mt-1 text-xs text-slate-500">
              Non ci sono prenotazioni attive per i criteri selezionati.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBookings.map((b) => {
              const isOwner = b.user_id === user?.id;
              const hasGoogleSync = Boolean(b.google_event_id);

              return (
                <article
                  key={b.id}
                  className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-garage-primary">
                          {b.vehicle_name || "Veicolo"}
                        </h3>
                        {hasGoogleSync && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                            Sincronizzato con Google Calendar
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Prenotato da: <span className="font-medium text-slate-700">{b.user_full_name || "Utente"}</span>
                      </p>
                    </div>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBooking(b.id)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                        title="Cancella prenotazione"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-400">Inizio</span>
                      <span className="font-medium text-slate-700">{formatDateTime(b.start_time)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-400">Fine</span>
                      <span className="font-medium text-slate-700">{formatDateTime(b.end_time)}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Modale Creazione Prenotazione */}
      {isModalOpen && (
        <Modal title="Nuova Prenotazione" onClose={() => setIsModalOpen(false)}>
          <form onSubmit={handleCreateBooking} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Seleziona Veicolo
              </label>
              <select
                className={INPUT_STYLE}
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                required
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    {v.brand} {v.model} ({v.license_plate})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Inizio prenotazione
              </label>
              <input
                type="datetime-local"
                className={INPUT_STYLE}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Fine prenotazione
              </label>
              <input
                type="datetime-local"
                className={INPUT_STYLE}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>

            {/* Checkbox o invito connessione Google Calendar */}
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              {isGoogleConnected ? (
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToGoogle}
                    onChange={(e) => setSyncToGoogle(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-garage-accent focus:ring-garage-accent/20"
                  />
                  <div className="flex-1">
                    <span className="block text-xs font-bold text-garage-primary">
                      Sincronizza su Google Calendar
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Attivo di default: l'evento verrà inserito automaticamente nel tuo calendario personale.
                    </span>
                  </div>
                </label>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1">
                    <span className="block text-xs font-bold text-slate-700">
                      Sincronizzazione Google Calendar disattivata
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Collega il tuo account Google per inserire automaticamente i turni nel tuo calendario.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectGoogle}
                    className="shrink-0 rounded-lg bg-garage-primary px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent"
                  >
                    Collega Google
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-garage-primary px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent disabled:opacity-50"
              >
                {submitting ? "Salvataggio…" : "Conferma Prenotazione"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </main>
  );
}
