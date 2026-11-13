import { useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import itLocale from "@fullcalendar/core/locales/it.js";

import Modal from "../components/Modal";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import { useAuth } from "../context/AuthContext";
import { authApi, bookingsApi, vehiclesApi } from "../services/api";

const INPUT_STYLE =
  "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

// Palette colori deterministici per differenziare i veicoli
const VEHICLE_PALETTES = [
  { bg: "#2563eb", border: "#1d4ed8", text: "#ffffff", badgeBg: "#eff6ff", badgeText: "#1e40af", dot: "bg-blue-600" },
  { bg: "#059669", border: "#047857", text: "#ffffff", badgeBg: "#ecfdf5", badgeText: "#065f46", dot: "bg-emerald-600" },
  { bg: "#d97706", border: "#b45309", text: "#ffffff", badgeBg: "#fffbeb", badgeText: "#92400e", dot: "bg-amber-600" },
  { bg: "#7c3aed", border: "#6d28d9", text: "#ffffff", badgeBg: "#f5f3ff", badgeText: "#5b21b6", dot: "bg-purple-600" },
  { bg: "#db2777", border: "#be185d", text: "#ffffff", badgeBg: "#fdf2f8", badgeText: "#9d174d", dot: "bg-pink-600" },
  { bg: "#0891b2", border: "#0e7490", text: "#ffffff", badgeBg: "#ecfeff", badgeText: "#155e75", dot: "bg-cyan-600" },
  { bg: "#ea580c", border: "#c2410c", text: "#ffffff", badgeBg: "#fff7ed", badgeText: "#9a3412", dot: "bg-orange-600" },
  { bg: "#4f46e5", border: "#4338ca", text: "#ffffff", badgeBg: "#eef2ff", badgeText: "#3730a3", dot: "bg-indigo-600" },
  { bg: "#0d9488", border: "#0f766e", text: "#ffffff", badgeBg: "#f0fdfa", badgeText: "#115e59", dot: "bg-teal-600" },
  { bg: "#dc2626", border: "#b91c1c", text: "#ffffff", badgeBg: "#fef2f2", badgeText: "#991b1b", dot: "bg-red-600" },
];

function getVehicleColor(vehicleId, vehiclesList = []) {
  if (!vehicleId) return VEHICLE_PALETTES[0];
  const idx = vehiclesList.findIndex((v) => v.id === vehicleId);
  const colorIndex =
    idx >= 0
      ? idx % VEHICLE_PALETTES.length
      : Math.abs(Number(vehicleId) || 0) % VEHICLE_PALETTES.length;
  return VEHICLE_PALETTES[colorIndex];
}

function formatDateTime(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleString("it-IT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toLocalISOString(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default function Calendar({ onNavigate }) {
  const { user, isGoogleConnected, isCalendarConnected, refreshUser } = useAuth();
  const isCalConnected = Boolean(user?.is_calendar_connected ?? isCalendarConnected);
  const [bookings, setBookings] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  // Riferimento calendario
  const calendarRef = useRef(null);

  // Filtro veicolo
  const [filterVehicleId, setFilterVehicleId] = useState("all");
  // Toggle per visualizzare lo storico delle prenotazioni passate nell'Agenda
  const [showHistory, setShowHistory] = useState(false);

  // Modale creazione prenotazione
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [syncToGoogle, setSyncToGoogle] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Modale dettaglio prenotazione
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [deletingBooking, setDeletingBooking] = useState(false);

  // Guard per prevenire la doppia esecuzione dello scambio del code OAuth
  const exchangeExecuted = useRef(false);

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
      setSyncToGoogle(isCalConnected);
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

  // Apertura modale creazione da pulsante principale
  const handleOpenModal = () => {
    setError("");
    const defaultVehicle =
      filterVehicleId !== "all"
        ? filterVehicleId
        : vehicles.length > 0
        ? String(vehicles[0].id)
        : "";
    setSelectedVehicleId(defaultVehicle);

    const now = new Date();
    now.setMinutes(0, 0, 0);
    now.setHours(now.getHours() + 1);
    const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    setStartTime(toLocalISOString(now));
    setEndTime(toLocalISOString(inTwoHours));
    setSyncToGoogle(isCalConnected);
    setIsModalOpen(true);
  };

  // Apertura modale creazione cliccando su uno slot o trascinando sul calendario
  const handleDateSelect = (selectInfo) => {
    setError("");
    const defaultVehicle =
      filterVehicleId !== "all"
        ? filterVehicleId
        : vehicles.length > 0
        ? String(vehicles[0].id)
        : "";
    setSelectedVehicleId(defaultVehicle);

    const startDate = new Date(selectInfo.startStr);
    let endDate = new Date(selectInfo.endStr);

    // Se l'evento è a giornata intera (clic in Month view senza ora), imposta orari comodi
    if (selectInfo.allDay) {
      startDate.setHours(9, 0, 0, 0);
      endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
    }

    setStartTime(toLocalISOString(startDate));
    setEndTime(toLocalISOString(endDate));
    setSyncToGoogle(isCalConnected);
    setIsModalOpen(true);
  };

  // Creazione effettiva della prenotazione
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

  // Eliminazione della prenotazione
  const handleDeleteBooking = async (bookingId) => {
    if (!window.confirm("Confermi di voler cancellare questa prenotazione?")) return;
    setDeletingBooking(true);
    try {
      await bookingsApi.remove(bookingId);
      setActionNotice("Prenotazione rimossa con successo.");
      setSelectedBooking(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Impossibile eliminare la prenotazione.");
    } finally {
      setDeletingBooking(false);
    }
  };


  // Gestione clic su un evento del calendario
  const handleEventClick = (clickInfo) => {
    const booking = clickInfo.event.extendedProps.booking;
    const vehicle = clickInfo.event.extendedProps.vehicle;
    const colorObj = clickInfo.event.extendedProps.colorObj;
    setSelectedBooking({
      ...booking,
      vehicle,
      colorObj,
    });
  };

  // Filtro prenotazioni
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (filterVehicleId === "all") return true;
      return String(b.vehicle_id) === filterVehicleId;
    });
  }, [bookings, filterVehicleId]);

  // Conversione prenotazioni in formato eventi FullCalendar
  const events = useMemo(() => {
    return filteredBookings.map((b) => {
      const vehicle = vehicles.find((v) => v.id === b.vehicle_id);
      const vehicleName =
        b.vehicle_name || (vehicle ? `${vehicle.brand} ${vehicle.model}` : `Veicolo #${b.vehicle_id}`);
      const colorObj = getVehicleColor(b.vehicle_id, vehicles);
      const hasGoogleSync = Boolean(b.google_event_id);

      return {
        id: String(b.id),
        title: `${vehicleName} - ${b.user_full_name || "Utente"}`,
        start: b.start_time,
        end: b.end_time,
        backgroundColor: colorObj.bg,
        borderColor: colorObj.border,
        textColor: colorObj.text,
        extendedProps: {
          booking: b,
          vehicle,
          vehicleName,
          userName: b.user_full_name || "Utente",
          licensePlate: vehicle?.license_plate || "",
          hasGoogleSync,
          isOwner: b.user_id === user?.id,
          colorObj,
        },
      };
    });
  }, [filteredBookings, vehicles, user?.id]);

  // Rendering personalizzato del contenuto dell'evento nel calendario mensile
  const renderEventContent = (eventInfo) => {
    const { extendedProps } = eventInfo.event;
    const hasGoogleSync = extendedProps.hasGoogleSync;

    // Vista Mensile DayGrid: barra/linea colorata minimalista (senza testo di dettagli)
    const tooltipText = `${extendedProps.vehicleName} • ${extendedProps.userName} (${formatDateTime(
      extendedProps.booking?.start_time
    )} - ${formatDateTime(extendedProps.booking?.end_time)})`;

    return (
      <div
        className="group relative flex h-2.5 w-full items-center justify-end rounded-full px-1 shadow-xs transition-all duration-150 hover:h-3.5 hover:shadow-sm"
        style={{
          backgroundColor: extendedProps.colorObj?.bg || "#2563eb",
        }}
        title={tooltipText}
      >
        {hasGoogleSync && (
          <span
            title="Sincronizzato con Google Calendar"
            className="h-1.5 w-1.5 rounded-full bg-white ring-1 ring-black/20"
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Notifiche ed Errori */}
        {actionNotice && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-sm">
            <div className="flex items-center gap-2">
              <svg className="h-5 w-5 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="font-medium">{actionNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionNotice("")}
              className="text-lg font-bold leading-none text-emerald-700 hover:text-emerald-900"
            >
              ×
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
            <div className="flex items-center gap-2">
              <svg className="h-5 w-5 text-red-600" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="font-medium">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError("")}
              className="text-lg font-bold leading-none text-red-700 hover:text-red-900"
            >
              ×
            </button>
          </div>
        )}

        {/* Intestazione Standard */}
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-garage-primary">Calendario</h1>
            <p className="mt-1 text-sm text-slate-500">
              Pianifica i turni e consulta le prenotazioni.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenModal}
            disabled={vehicles.length === 0}
            className="shrink-0 rounded-xl bg-garage-primary px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-garage-accent disabled:opacity-50"
          >
            + Nuova Prenotazione
          </button>
        </header>

        {/* Banner / Avviso Discreto UX sincronizzazione Google Calendar */}
        {!isCalConnected && (
          <div className="flex flex-col items-start justify-between gap-2.5 rounded-2xl border border-sky-100 bg-sky-50/70 px-4 py-2.5 text-xs text-slate-600 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <svg
                className="h-4 w-4 shrink-0 text-garage-accent"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <rect x="3.5" y="5" width="17" height="15" rx="2" />
                <path strokeLinecap="round" d="M7.5 3v4M16.5 3v4M3.5 10h17" />
              </svg>
              <span>
                Sincronizzazione Google Calendar disattivata. Puoi collegarla in qualsiasi momento dalle impostazioni del tuo Profilo.
              </span>
            </div>
            <button
              type="button"
              onClick={() => (onNavigate ? onNavigate("profile") : (window.location.href = "/profile"))}
              className="inline-flex shrink-0 items-center font-bold text-garage-accent hover:underline"
            >
              Vai al Profilo →
            </button>
          </div>
        )}

        {/* Legenda Veicoli e Colori Assegnati (Filtro Unico) */}
        {vehicles.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Legenda:
            </span>
            <button
              type="button"
              onClick={() => setFilterVehicleId("all")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                filterVehicleId === "all"
                  ? "bg-slate-800 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Tutti ({filteredBookings.length})
            </button>
            {vehicles.map((v) => {
              const colorObj = getVehicleColor(v.id, vehicles);
              const isSelected = filterVehicleId === String(v.id);
              const vehicleBookingsCount = bookings.filter((b) => b.vehicle_id === v.id).length;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    setFilterVehicleId(isSelected ? "all" : String(v.id))
                  }
                  className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    isSelected
                      ? "border-slate-800 bg-slate-800 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: colorObj.bg }}
                  ></span>
                  <VehicleTypeIcon type={v.vehicle_type} className="h-3.5 w-3.5 text-current opacity-80" />
                  <span>
                    {v.brand} {v.model}
                  </span>
                  <span
                    className={`font-mono text-[10px] ${
                      isSelected ? "text-slate-300" : "text-slate-400"
                    }`}
                  >
                    {v.license_plate}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      isSelected ? "bg-slate-700 text-slate-200" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {vehicleBookingsCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Griglia Calendario + Agenda: In colonna su tablet/mobile, Affiancati (2:1) su desktop (lg:) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 items-start">
          {/* 1. Calendario Mensile (2/3 su desktop) */}
          <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6 lg:col-span-2">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-garage-primary">Mese</h2>
            <span className="text-xs text-slate-400">
              Clicca su un giorno o trascina per prenotare
            </span>
          </div>

          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/70 backdrop-blur-xs">
              <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 shadow-md border border-slate-100 text-xs font-semibold text-garage-primary">
                <svg className="h-4 w-4 animate-spin text-garage-accent" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                </svg>
                Caricamento prenotazioni…
              </div>
            </div>
          )}

          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            locale={itLocale}
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "",
            }}
            buttonText={{
              today: "Oggi",
            }}
            selectable={true}
            selectMirror={true}
            dayMaxEvents={4}
            events={events}
            eventContent={renderEventContent}
            eventClick={handleEventClick}
            select={handleDateSelect}
            height="auto"
          />
        </section>

        {/* 2. Bacheca / Agenda Prenotazioni */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          <div className="mb-4 flex flex-col items-start gap-2.5 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-garage-primary">Bacheca / Agenda</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {showHistory
                  ? "Tutte le prenotazioni (in corso, future e concluse)"
                  : "Lista delle prenotazioni in corso e programmate"}
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                className={`whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition shadow-2xs ${
                  showHistory
                    ? "border-garage-accent bg-sky-50 text-garage-accent hover:bg-sky-100"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {showHistory ? "Nascondi storico" : "Mostra storico prenotazioni"}
              </button>

              {filterVehicleId !== "all" && (
                <button
                  type="button"
                  onClick={() => setFilterVehicleId("all")}
                  className="text-xs font-medium text-garage-accent hover:underline"
                >
                  Azzera filtro
                </button>
              )}
            </div>
          </div>

          {(() => {
            const now = new Date();
            const displayedBookings = filteredBookings
              .filter((b) => (showHistory ? true : new Date(b.end_time) >= now))
              .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

            if (displayedBookings.length === 0) {
              return (
                <div className="py-8 text-center">
                  <p className="text-sm text-slate-500">
                    {filterVehicleId !== "all"
                      ? "Nessuna prenotazione attiva o futura trovata per il veicolo selezionato."
                      : "Nessuna prenotazione attiva o futura in programma."}
                  </p>
                  {!showHistory && (
                    <button
                      type="button"
                      onClick={() => setShowHistory(true)}
                      className="mt-2 text-xs font-bold text-garage-accent hover:underline"
                    >
                      Mostra lo storico passato per verificare i turni conclusi
                    </button>
                  )}
                </div>
              );
            }

            return (
              <div className="divide-y divide-slate-100">
                {displayedBookings.map((booking) => {
                  const vehicle = vehicles.find((v) => v.id === booking.vehicle_id);
                  const colorObj = getVehicleColor(booking.vehicle_id, vehicles);
                  const isOwner = booking.user_id === user?.id;
                  const hasGoogleSync = Boolean(booking.google_event_id);
                  const isPast = new Date(booking.end_time) < now;

                  return (
                    <div
                      key={booking.id}
                      onClick={() =>
                        setSelectedBooking({
                          ...booking,
                          vehicle,
                          colorObj,
                        })
                      }
                      className={`group flex cursor-pointer flex-col gap-2 py-3.5 transition px-2 rounded-xl sm:flex-row sm:items-center sm:justify-between ${
                        isPast
                          ? "opacity-60 bg-slate-50/50 hover:opacity-100 hover:bg-slate-50"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`h-3 w-3 shrink-0 rounded-full ring-2 ring-white shadow-xs ${
                            isPast ? "grayscale" : ""
                          }`}
                          style={{ backgroundColor: colorObj.bg }}
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-800 group-hover:text-garage-primary">
                              {booking.vehicle_name || (vehicle ? `${vehicle.brand} ${vehicle.model}` : `Veicolo #${booking.vehicle_id}`)}
                            </span>
                            {vehicle?.license_plate && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                {vehicle.license_plate}
                              </span>
                            )}
                            {isPast && (
                              <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                Conclusa
                              </span>
                            )}
                            {hasGoogleSync && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                  <path
                                    fillRule="evenodd"
                                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                                Google Calendar
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Prenotato da <span className="font-medium text-slate-700">{booking.user_full_name || "Utente"}</span>
                            {isOwner && <span className="ml-1 font-semibold text-garage-accent">(Tu)</span>}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 text-xs pl-6 sm:pl-0">
                        <div className="text-slate-600 sm:text-right">
                          <span className="font-medium">{formatDateTime(booking.start_time)}</span>
                          <span className="mx-1 text-slate-400">→</span>
                          <span className="font-medium">{formatDateTime(booking.end_time)}</span>
                        </div>
                        <svg
                          className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-600"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                        </svg>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </section>
      </div>

      {/* Modale Dettaglio Prenotazione */}
      {selectedBooking && (
        <Modal
          title="Dettaglio Prenotazione"
          onClose={() => setSelectedBooking(null)}
        >
          <div className="space-y-4">
            {/* Header Veicolo con colore distintivo */}
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-3">
                <span
                  className="h-4 w-4 rounded-full ring-2 ring-white shadow-xs"
                  style={{ backgroundColor: selectedBooking.colorObj?.bg || "#2563eb" }}
                ></span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <VehicleTypeIcon type={selectedBooking.vehicle?.vehicle_type} className="h-4 w-4 text-garage-accent" />
                    <h3 className="font-bold text-garage-primary">
                      {selectedBooking.vehicle?.brand} {selectedBooking.vehicle?.model}
                    </h3>
                  </div>
                  <p className="font-mono text-xs text-slate-500">
                    Targa: {selectedBooking.vehicle?.license_plate || "N/D"} • {VEHICLE_TYPE_CONFIG[selectedBooking.vehicle?.vehicle_type]?.label || "Auto"}
                  </p>
                </div>
              </div>

              {selectedBooking.google_event_id ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                  <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Sincronizzato Google
                </span>
              ) : (
                <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600">
                  Solo locale
                </span>
              )}
            </div>

            {/* Dettagli Prenotazione */}
            <div className="space-y-2 rounded-xl border border-slate-100 p-3 text-xs">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Prenotato da:</span>
                <span className="font-semibold text-slate-800">
                  {selectedBooking.user_full_name || "Utente"}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Inizio:</span>
                <span className="font-medium text-slate-800">
                  {formatDateTime(selectedBooking.start_time)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fine:</span>
                <span className="font-medium text-slate-800">
                  {formatDateTime(selectedBooking.end_time)}
                </span>
              </div>
            </div>

            {/* Azioni Modale Dettagli */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Chiudi
              </button>

              {(selectedBooking.user_id === user?.id || user?.role === "admin") && (
                <button
                  type="button"
                  disabled={deletingBooking}
                  onClick={() => handleDeleteBooking(selectedBooking.id)}
                  className="flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                  <span>{deletingBooking ? "Cancellazione…" : "Elimina Prenotazione"}</span>
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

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
                    {v.brand} {v.model} ({v.license_plate}) [{VEHICLE_TYPE_CONFIG[v.vehicle_type]?.label || "Auto"}]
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
              {isCalConnected ? (
                <label className="flex cursor-pointer items-center gap-3">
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
                      Attivo: l'evento verrà inserito automaticamente sul tuo calendario personale e condiviso con gli altri membri del gruppo.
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
                      Collega Google Calendar nelle impostazioni del tuo Profilo per sincronizzare i turni.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => (onNavigate ? onNavigate("profile") : handleConnectGoogle())}
                    className="shrink-0 rounded-lg bg-garage-primary px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent"
                  >
                    Vai al Profilo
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
    </div>
  );
}
