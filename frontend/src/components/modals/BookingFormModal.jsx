import { useEffect, useMemo, useState } from "react";
import Modal from "../Modal";
import { VEHICLE_TYPE_CONFIG } from "../VehicleTypeIcon";
import { INPUT_STYLE } from "../vehicleConstants";
import { useAvailableDrivers } from "../../hooks/useAvailableDrivers";
import { bookingsApi, groupsApi } from "../../services/api";

const PERSONAL_GROUP_KEY = "personal";

function toLocalISOString(date) { // Converte un oggetto Date in una stringa ISO locale senza fuso orario (per input datetime-local)
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

/**
 * Modale unificata per la creazione e la modifica di una prenotazione.
 *
 * Supporta la selezione gerarchica Gruppo -> Veicolo -> Autista:
 * 1. Selezione del gruppo di appartenenza (o "Personale" per i veicoli privati)
 * 2. Selezione del veicolo filtrata sul gruppo scelto
 * 3. Assegnazione dell'autista (solo per veicoli di gruppo, con verifica disponibilità)
 */
export default function BookingFormModal({
  isOpen,
  onClose,
  onSuccess,
  vehicles = [],
  groupsById = new Map(),
  initialBooking = null,
  defaultVehicleId = "",
  initialStartTime = "",
  initialEndTime = "",
  isCalConnected = false,
  onNavigateToProfile = null,
}) {
  const isEditing = Boolean(initialBooking);

  // Lista gruppi caricati dall'API o derivati da groupsById
  const [loadedGroups, setLoadedGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [syncToGoogle, setSyncToGoogle] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Caricamento dei gruppi partecipati dall'utente all'apertura se non già disponibili
  useEffect(() => {
    if (!isOpen) return;

    if (groupsById && groupsById.size > 0) {
      setLoadedGroups(Array.from(groupsById.values()));
    } else {
      groupsApi
        .list()
        .then((res) => setLoadedGroups(res.data || []))
        .catch(() => setLoadedGroups([]));
    }
  }, [isOpen, groupsById]);

  // Verifica se l'utente possiede veicoli personali non associati ad alcun gruppo
  const hasPersonalVehicles = useMemo(
    () => vehicles.some((v) => !v.group_id),
    [vehicles]
  );

  // Elenco delle opzioni gruppo per la tendina
  const groupOptions = useMemo(() => {
    const list = loadedGroups.map((g) => ({
      key: String(g.id),
      label: g.name,
      isPersonal: false,
    }));

    if (hasPersonalVehicles) {
      list.push({
        key: PERSONAL_GROUP_KEY,
        label: "Personale (Veicoli privati)",
        isPersonal: true,
      });
    }

    return list;
  }, [loadedGroups, hasPersonalVehicles]);

  // Inizializza i valori del form quando la modale si apre
  useEffect(() => {
    if (!isOpen) return;

    setError("");

    if (initialBooking) {
      // In modalità modifica, recupera il gruppo del veicolo della prenotazione
      const currentVehicle = vehicles.find((v) => v.id === initialBooking.vehicle_id);
      const bookingGroupId = currentVehicle?.group_id
        ? String(currentVehicle.group_id)
        : PERSONAL_GROUP_KEY;

      setSelectedGroupId(bookingGroupId);
      setVehicleId(String(initialBooking.vehicle_id));
      setDriverId(initialBooking.driver_id ? String(initialBooking.driver_id) : "");
      setStartTime(toLocalISOString(new Date(initialBooking.start_time)));
      setEndTime(toLocalISOString(new Date(initialBooking.end_time)));
      setSyncToGoogle(Boolean(initialBooking.google_event_id));
    } else {
      // In modalità nuova prenotazione: pre-selezione intelligente del gruppo
      let targetGroupId = "";

      // 1. Se defaultVehicleId è fornito (es. filtro calendario attivo), usa il gruppo di quel veicolo
      if (defaultVehicleId) {
        const defaultVeh = vehicles.find((v) => String(v.id) === String(defaultVehicleId));
        if (defaultVeh) {
          targetGroupId = defaultVeh.group_id ? String(defaultVeh.group_id) : PERSONAL_GROUP_KEY;
        }
      }

      // 2. Se ancora non determinato, seleziona il primo gruppo disponibile (o Personale)
      if (!targetGroupId && groupOptions.length > 0) {
        targetGroupId = groupOptions[0].key;
      }

      setSelectedGroupId(targetGroupId);

      // Filtra i veicoli del gruppo scelto per pre-selezionare il veicolo
      const matchingVehicles = vehicles.filter((v) =>
        targetGroupId === PERSONAL_GROUP_KEY ? !v.group_id : String(v.group_id) === String(targetGroupId)
      );

      const targetVehicleId = defaultVehicleId && matchingVehicles.some((v) => String(v.id) === String(defaultVehicleId))
        ? String(defaultVehicleId)
        : matchingVehicles.length > 0
        ? String(matchingVehicles[0].id)
        : "";

      setVehicleId(targetVehicleId);
      setDriverId("");

      if (initialStartTime && initialEndTime) {
        setStartTime(initialStartTime);
        setEndTime(initialEndTime);
      } else {
        const now = new Date();
        now.setMinutes(0, 0, 0);
        now.setHours(now.getHours() + 1);
        const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
        setStartTime(toLocalISOString(now));
        setEndTime(toLocalISOString(inTwoHours));
      }
      setSyncToGoogle(isCalConnected);
    }
  }, [
    isOpen,
    initialBooking,
    defaultVehicleId,
    initialStartTime,
    initialEndTime,
    isCalConnected,
    vehicles,
    groupOptions,
  ]);

  // Veicoli filtrati in base al gruppo selezionato
  const filteredVehicles = useMemo(() => {
    if (!selectedGroupId) return [];
    if (selectedGroupId === PERSONAL_GROUP_KEY) {
      return vehicles.filter((v) => !v.group_id);
    }
    return vehicles.filter((v) => String(v.group_id) === String(selectedGroupId));
  }, [vehicles, selectedGroupId]);

  // Gestione del cambio gruppo
  const handleGroupChange = (newGroupId) => {
    setSelectedGroupId(newGroupId);

    // Filtra i veicoli del nuovo gruppo
    const nextVehicles = vehicles.filter((v) =>
      newGroupId === PERSONAL_GROUP_KEY ? !v.group_id : String(v.group_id) === String(newGroupId)
    );

    // Seleziona il primo veicolo disponibile oppure svuota
    if (nextVehicles.length > 0) {
      setVehicleId(String(nextVehicles[0].id));
    } else {
      setVehicleId("");
    }

    // Resetta sempre l'autista a nessuno al cambio gruppo
    setDriverId("");
  };

  // Recupera l'oggetto veicolo attualmente selezionato
  const selectedVehicleObj = useMemo(
    () => vehicles.find((v) => String(v.id) === String(vehicleId)),
    [vehicles, vehicleId]
  );

  const isPersonalSelected = selectedGroupId === PERSONAL_GROUP_KEY || !selectedVehicleObj?.group_id;

  // Hook per il caricamento dinamico degli autisti disponibili
  const { drivers: availableDrivers, loading: loadingDrivers } = useAvailableDrivers({
    isOpen,
    groupId: isPersonalSelected ? null : selectedVehicleObj?.group_id,
    startTime,
    endTime,
    excludeBookingId: initialBooking?.id || null,
    selectedDriverId: driverId,
    setSelectedDriverId: setDriverId,
  });

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!vehicleId) {
      setError("Seleziona un veicolo per proseguire con la prenotazione.");
      return;
    }
    if (!startTime || !endTime) {
      setError("Inserisci data e ora di inizio e fine.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const payload = {
        vehicle_id: parseInt(vehicleId, 10),
        driver_id: !isPersonalSelected && driverId ? parseInt(driverId, 10) : null,
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString(),
        sync_to_google_calendar: syncToGoogle,
      };

      if (isEditing) {
        await bookingsApi.update(initialBooking.id, payload);
        onSuccess("Prenotazione aggiornata con successo.");
      } else {
        await bookingsApi.create(payload);
        onSuccess("Prenotazione creata! Notifiche inviate ai membri del gruppo.");
      }
      onClose();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : isEditing
          ? "Errore durante l'aggiornamento della prenotazione."
          : "Errore nella creazione della prenotazione."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={isEditing ? "Modifica Prenotazione" : "Nuova Prenotazione"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {/* 1. Selezione Gerarchica: Seleziona Gruppo */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Seleziona Gruppo
          </label>
          <select
            className={INPUT_STYLE}
            value={selectedGroupId}
            onChange={(e) => handleGroupChange(e.target.value)}
            required
          >
            {groupOptions.length === 0 ? (
              <option value="">Nessun gruppo disponibile</option>
            ) : (
              groupOptions.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))
            )}
          </select>
        </div>

        {/* 2. Selezione Veicolo (filtrato sul gruppo selezionato) */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Seleziona Veicolo
          </label>
          <select
            className={INPUT_STYLE}
            value={vehicleId}
            onChange={(e) => {
              setVehicleId(e.target.value);
              setDriverId("");
            }}
            disabled={filteredVehicles.length === 0}
            required
          >
            {filteredVehicles.length === 0 ? (
              <option value="">Nessun veicolo presente in questo gruppo</option>
            ) : (
              filteredVehicles.map((v) => (
                <option key={v.id} value={String(v.id)}>
                  {v.brand} {v.model} ({v.license_plate}) [{VEHICLE_TYPE_CONFIG[v.vehicle_type]?.label || "Auto"}]
                </option>
              ))
            )}
          </select>
          {filteredVehicles.length === 0 && (
            <p className="mt-1 text-xs text-amber-600">
              Il gruppo selezionato non ha veicoli associati. Aggiungi un veicolo al gruppo o seleziona un altro gruppo.
            </p>
          )}
        </div>

        {/* 3. Selettore Autista / Conducente assegnato (solo per veicoli di gruppo) */}
        {!isPersonalSelected && selectedVehicleObj?.group_id && (
          <div>
            <div className="flex items-center justify-between">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assegna ad Autista / Conducente
              </label>
              {loadingDrivers && (
                <span className="text-[10px] text-slate-400">Verifica disponibilità...</span>
              )}
            </div>
            <select
              className={INPUT_STYLE}
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
            >
              <option value="">Nessuno (nessun autista assegnato)</option>
              {availableDrivers.map((d) => (
                <option
                  key={d.user_id}
                  value={String(d.user_id)}
                  disabled={!d.is_available}
                >
                  {d.full_name} {d.is_available ? "(Disponibile)" : `[Occupato - ${d.busy_reason || "Non disponibile"}]`}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              Facoltativo: assegna il turno a un autista disponibile del gruppo oppure lascia "Nessuno".
            </p>
          </div>
        )}

        {/* Inizio e fine prenotazione */}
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

        {/* Checkbox o avviso connessione Google Calendar */}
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
                  {isEditing
                    ? isPersonalSelected
                      ? "Aggiorna l'evento associato nel tuo calendario Google personale."
                      : "Aggiorna l'evento associato anche nel calendario Google personale e del gruppo."
                    : isPersonalSelected
                    ? "Attivo: l'evento verrà inserito automaticamente sul tuo calendario Google personale."
                    : "Attivo: l'evento verrà inserito automaticamente sul tuo calendario personale e condiviso con gli altri membri del gruppo."}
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
              {onNavigateToProfile && (
                <button
                  type="button"
                  onClick={onNavigateToProfile}
                  className="shrink-0 rounded-lg bg-garage-primary px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent"
                >
                  Vai al Profilo
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-[38px] items-center rounded-full border border-slate-200 px-4 text-[13px] font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Annulla
          </button>
          <button
            type="submit"
            disabled={submitting || !vehicleId || filteredVehicles.length === 0}
            className="inline-flex h-[38px] items-center rounded-full bg-garage-primary px-5 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover disabled:opacity-50"
          >
            {submitting
              ? "Salvataggio…"
              : isEditing
              ? "Salva Modifiche"
              : "Conferma Prenotazione"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
