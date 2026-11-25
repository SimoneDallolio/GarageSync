import { useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import itLocale from "@fullcalendar/core/locales/it.js";

import Modal from "../components/Modal";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import BookingFormModal from "../components/modals/BookingFormModal";
import { useAuth } from "../context/AuthContext";
import { useGroupPermissions } from "../hooks/useGroupPermissions";
import { authApi, bookingsApi, groupsApi, vehiclesApi } from "../services/api";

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

// Funzione per ottenere un colore deterministico per un veicolo in base al suo ID e alla lista dei veicoli
function getVehicleColor(vehicleId, vehiclesList = []) {
  if (!vehicleId) return VEHICLE_PALETTES[0];
  const idx = vehiclesList.findIndex((v) => v.id === vehicleId);
  const colorIndex =
    idx >= 0
      ? idx % VEHICLE_PALETTES.length
      : Math.abs(Number(vehicleId) || 0) % VEHICLE_PALETTES.length;
  return VEHICLE_PALETTES[colorIndex];
}

// Funzione per formattare le date in formato leggibile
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

// Funzione per convertire una data in formato locale ISO (senza secondi e millisecondi)
function toLocalISOString(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

// Componente principale della pagina Calendario
export default function Calendar({ onNavigate }) {
  const { user, isCalendarConnected, refreshUser } = useAuth();
  const isCalConnected = Boolean(user?.is_calendar_connected ?? isCalendarConnected);

  const [bookings, setBookings] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  // Riferimento calendario
  const calendarRef = useRef(null);

  // Rilevamento responsive del breakpoint desktop (>= 1024px)
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== "undefined" ? window.innerWidth >= 1024 : false
  );
  // Aggiorna lo stato isDesktop quando la finestra cambia dimensione
  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const handleMediaChange = (e) => setIsDesktop(e.matches);

    setIsDesktop(mediaQuery.matches);
    mediaQuery.addEventListener("change", handleMediaChange);
    return () => mediaQuery.removeEventListener("change", handleMediaChange);
  }, []);

  // Filtro veicolo e storico
  const [filterVehicleId, setFilterVehicleId] = useState("all");
  const [showHistory, setShowHistory] = useState(false);

  // Modale unificata prenotazione (creazione / modifica)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalInitialBooking, setModalInitialBooking] = useState(null);
  const [modalDefaultVehicleId, setModalDefaultVehicleId] = useState("");
  const [modalInitialStartTime, setModalInitialStartTime] = useState("");
  const [modalInitialEndTime, setModalInitialEndTime] = useState("");

  // Modale dettaglio turno
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [deletingBooking, setDeletingBooking] = useState(false);

  // Permessi RBAC centralizzati
  const { groupsById, isGlobalDriver, canManageBooking } = useGroupPermissions(groups);

  // Guard per prevenire la doppia esecuzione dello scambio del code OAuth
  const exchangeExecuted = useRef(false);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [bookingsRes, vehiclesRes, groupsRes] = await Promise.all([
        bookingsApi.list(),
        vehiclesApi.list(),
        groupsApi.list().catch(() => ({ data: [] })),
      ]);
      setBookings(bookingsRes.data);
      setVehicles(vehiclesRes.data);
      setGroups(groupsRes.data || []);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Impossibile caricare i dati del calendario."
      );
    } finally {
      setLoading(false);
    }
  };

  // Effettua lo scambio del code OAuth di Google Calendar se presente nell'URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");

    if (code) {
      if (exchangeExecuted.current) return;
      exchangeExecuted.current = true;

      window.history.replaceState({}, document.title, window.location.pathname); //pulisce il code nell'url senza ricaricare la pagina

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
    } else {
      loadData();
    }
  }, []);

  // Funzione per avviare il collegamento con Google Calendar
  const handleConnectGoogle = async () => {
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

  // Apertura modale di creazione da pulsante principale
  const handleOpenCreateModal = () => {
    if (isGlobalDriver) return;
    setError("");
    setModalInitialBooking(null);
    setModalDefaultVehicleId(
      filterVehicleId !== "all"
        ? filterVehicleId
        : vehicles.length > 0
        ? String(vehicles[0].id)
        : ""
    );
    setModalInitialStartTime("");
    setModalInitialEndTime("");
    setIsModalOpen(true);
  };

  // Apertura modale di creazione cliccando su uno slot o trascinando sul calendario
  const handleDateSelect = (selectInfo) => {
    if (isGlobalDriver) return;
    setError("");
    setModalInitialBooking(null);
    setModalDefaultVehicleId(
      filterVehicleId !== "all"
        ? filterVehicleId
        : vehicles.length > 0
        ? String(vehicles[0].id)
        : ""
    );

    const startDate = new Date(selectInfo.startStr);
    let endDate = new Date(selectInfo.endStr);

    if (selectInfo.allDay) {
      startDate.setHours(9, 0, 0, 0);
      endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
    }

    setModalInitialStartTime(toLocalISOString(startDate));
    setModalInitialEndTime(toLocalISOString(endDate));
    setIsModalOpen(true);
  };

  // Apertura modale di modifica
  const handleOpenEditModal = (booking) => {
    if (!booking) return;
    setError("");
    setModalInitialBooking(booking);
    setSelectedBooking(null); // Chiudi la modale dettaglio
    setIsModalOpen(true);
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
    if (booking) {
      const vehicle = vehicles.find((v) => v.id === booking.vehicle_id);
      const colorObj = getVehicleColor(booking.vehicle_id, vehicles);
      setSelectedBooking({
        ...booking,
        vehicle,
        colorObj,
      });
    }
  };

  // Prenotazioni filtrate per veicolo
  const filteredBookings = useMemo(() => {
    if (filterVehicleId === "all") return bookings;
    return bookings.filter((b) => String(b.vehicle_id) === String(filterVehicleId));
  }, [bookings, filterVehicleId]);

  // Eventi formattati per FullCalendar
  const calendarEvents = useMemo(() => {
    return filteredBookings.map((b) => {
      const vehicle = vehicles.find((v) => v.id === b.vehicle_id);
      const colorObj = getVehicleColor(b.vehicle_id, vehicles);
      const vehicleName = b.vehicle_name || (vehicle ? `${vehicle.brand} ${vehicle.model}` : "Veicolo");
      const title = `${vehicleName} - ${b.user_full_name || "Prenotazione"}`;

      return {
        id: String(b.id),
        title,
        start: b.start_time,
        end: b.end_time,
        backgroundColor: colorObj.bg,
        borderColor: colorObj.border,
        textColor: colorObj.text,
        extendedProps: {
          booking: b,
          vehicleName,
          userName: b.user_full_name,
          hasGoogleSync: Boolean(b.google_event_id),
          isOwner: b.user_id === user?.id,
          colorObj,
        },
      };
    });
  }, [filteredBookings, vehicles, user?.id]);

  // Render personalizzato del contenuto dell'evento
  const renderEventContent = (eventInfo) => {
    const { extendedProps } = eventInfo.event;
    const hasGoogleSync = extendedProps.hasGoogleSync;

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
    <div className="w-full min-h-screen lg:min-h-0 lg:h-full lg:overflow-hidden flex flex-col pb-24 lg:pb-0 gap-5">
      {/* Notifiche ed Errori */}
      {actionNotice && (
        <div className="shrink-0 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-sm">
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
        <div className="shrink-0 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-sm">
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

      {/* Intestazione */}
      <header className="shrink-0 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] lg:text-[28px] font-bold tracking-[-0.02em] leading-tight text-[#0D0D0D]">Calendario</h1>
          <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">
            {isGlobalDriver
              ? "Consulta i tuoi turni assegnati come autista."
              : "Pianifica i turni e consulta le prenotazioni."}
          </p>
        </div>
        {!isGlobalDriver && (
          <button
            type="button"
            onClick={handleOpenCreateModal}
            disabled={vehicles.length === 0}
            className="shrink-0 inline-flex h-[38px] items-center rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover disabled:opacity-50"
          >
            + Nuova Prenotazione
          </button>
        )}
      </header>

      {/* Banner Sincronizzazione Google Calendar */}
      {!isCalConnected && (
        <div className="shrink-0 flex flex-col items-start justify-between gap-2.5 rounded-2xl border border-sky-100 bg-sky-50/70 px-4 py-2.5 text-xs text-slate-600 sm:flex-row sm:items-center">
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
            onClick={() => (onNavigate ? onNavigate("profile") : handleConnectGoogle())}
            className="shrink-0 font-bold text-garage-accent hover:underline"
          >
            Collega account →
          </button>
        </div>
      )}

      {/* Barra Filtri Veicoli */}
      <div className="shrink-0 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-slate-500 mr-1">Filtra per veicolo:</span>
        <button
          type="button"
          onClick={() => setFilterVehicleId("all")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition shadow-xs ${
            filterVehicleId === "all"
              ? "bg-garage-primary text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Tutti i veicoli ({vehicles.length})
        </button>
        {vehicles.map((v) => {
          const colorObj = getVehicleColor(v.id, vehicles);
          const active = String(filterVehicleId) === String(v.id);
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setFilterVehicleId(String(v.id))}
              className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition shadow-xs ${
                active
                  ? "bg-garage-primary text-white ring-2 ring-garage-primary ring-offset-1"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: colorObj.bg }}
              />
              <span>{v.brand} {v.model}</span>
              <span className="font-mono text-[10px] text-slate-400">({v.license_plate})</span>
            </button>
          );
        })}
      </div>

      {/* Vista Calendario Mensile & Agenda Turni */}
      <div className="flex-none lg:flex-1 lg:min-h-0 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Calendario Mensile Interattivo (8/12) */}
        <section className="h-auto lg:h-full flex flex-col rounded-[20px] border border-slate-200 bg-white p-4 sm:p-5 lg:p-6 shadow-xs lg:col-span-8 lg:overflow-hidden">
          {loading ? (
            <div className="flex h-72 lg:h-auto lg:flex-1 items-center justify-center">
              <span className="text-sm text-slate-400">Caricamento calendario…</span>
            </div>
          ) : (
            <div className="fc-theme-garagesync flex-1 min-h-0 flex flex-col">
              <FullCalendar
                ref={calendarRef}
                plugins={[dayGridPlugin, interactionPlugin]}
                initialView="dayGridMonth"
                locale={itLocale}
                events={calendarEvents}
                eventContent={renderEventContent}
                eventClick={handleEventClick}
                selectable={!isGlobalDriver}
                selectMirror={true}
                select={handleDateSelect}
                dayMaxEvents={3}
                height={isDesktop ? "100%" : "auto"}
                expandRows={true}
                headerToolbar={{
                  left: "prev,next today",
                  center: "title",
                  right: "dayGridMonth",
                }}
                buttonText={{
                  today: "Oggi",
                  month: "Mese",
                }}
              />
            </div>
          )}
        </section>

        {/* Agenda Turni / Prossime Prenotazioni (4/12) */}
        <section className="h-auto lg:h-full flex flex-col rounded-[20px] border border-slate-200 bg-white p-5 lg:p-6 shadow-xs lg:col-span-4 lg:overflow-hidden">
          <div className="shrink-0 mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#0D0D0D]">
                {isGlobalDriver ? "I Tuoi Turni" : "Prossimi Turni"}
              </h2>
              <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">
                {isGlobalDriver
                  ? "Turni assegnati al tuo profilo autista"
                  : "Prenotazioni confermate"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                showHistory
                  ? "bg-slate-200 text-slate-800"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
              }`}
            >
              {showHistory ? "Nascondi conclusi" : "Mostra conclusi"}
            </button>
          </div>

          
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-1">
          {(() => {
            const now = new Date();
            const displayedBookings = filteredBookings
              .filter((b) => showHistory || new Date(b.end_time) >= now)
              .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

            if (displayedBookings.length === 0) {
              return (
                <div className="py-8 text-center text-slate-400">
                  <p className="text-sm">Nessun turno in programma.</p>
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
                          {booking.driver_full_name && (
                            <p className="mt-0.5 text-xs font-semibold text-garage-primary">
                              Autista: {booking.driver_full_name}
                            </p>
                          )}
                          <p className="mt-1 text-xs font-medium text-slate-600">
                            {formatDateTime(booking.start_time)} → {formatDateTime(booking.end_time)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end">
                        <svg
                          className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-garage-accent"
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
          </div>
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

            {/* Dettagli Prenotazione e Dati Operativi */}
            <div className="space-y-2 rounded-xl border border-slate-100 p-3.5 text-xs">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Autista assegnato:</span>
                <span className="font-bold text-garage-primary">
                  {selectedBooking.driver_full_name ? selectedBooking.driver_full_name : <span className="italic text-slate-400 font-normal">Nessuno (non assegnato)</span>}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Creato da:</span>
                <span className="font-semibold text-slate-700">
                  {selectedBooking.user_full_name || "Utente"}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Inizio turno:</span>
                <span className="font-medium text-slate-800">
                  {formatDateTime(selectedBooking.start_time)}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Fine turno:</span>
                <span className="font-medium text-slate-800">
                  {formatDateTime(selectedBooking.end_time)}
                </span>
              </div>
              {selectedBooking.vehicle?.notes && (
                <div className="border-b border-slate-100 pb-2">
                  <span className="block text-slate-500 mb-0.5">Note di servizio:</span>
                  <p className="text-slate-700 whitespace-pre-wrap">{selectedBooking.vehicle.notes}</p>
                </div>
              )}
              {selectedBooking.vehicle?.device_uid && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500">Stato Telemetria / GPS:</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                    Attivo ({selectedBooking.vehicle.device_uid})
                  </span>
                </div>
              )}
            </div>

            {/* Azioni Modale Dettagli */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Chiudi
              </button>

              <div className="flex items-center gap-2">
                {selectedBooking && canManageBooking(selectedBooking) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(selectedBooking)}
                      className="flex items-center gap-1.5 rounded-xl border border-garage-accent bg-white px-3.5 py-2 text-xs font-bold text-garage-accent shadow-xs transition hover:bg-sky-50"
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                      <span>Modifica</span>
                    </button>

                    <button
                      type="button"
                      disabled={deletingBooking}
                      onClick={() => handleDeleteBooking(selectedBooking.id)}
                      className="flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                      <span>{deletingBooking ? "Cancellazione…" : "Elimina"}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Modale Unificata Prenotazione (Creazione / Modifica) */}
      <BookingFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setModalInitialBooking(null);
        }}
        onSuccess={(msg) => {
          setActionNotice(msg);
          loadData();
        }}
        vehicles={vehicles}
        groupsById={groupsById}
        initialBooking={modalInitialBooking}
        defaultVehicleId={modalDefaultVehicleId}
        initialStartTime={modalInitialStartTime}
        initialEndTime={modalInitialEndTime}
        isCalConnected={isCalConnected}
        onNavigateToProfile={() => (onNavigate ? onNavigate("profile") : handleConnectGoogle())}
      />
    </div>
  );
}
