import { useEffect, useState } from "react";
import VehicleMap from "./VehicleMap";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "./VehicleTypeIcon";
import { DEFAULT_VEHICLE_SPECS } from "./vehicleConstants";

function formatDate(date) {
  return new Date(date).toLocaleDateString("it-IT");
}

export default function VehicleCard({
  vehicle,
  group,
  user,
  canEdit,
  canDelete,
  onOpenLocation,
  onOpenEdit,
  onOpenDelete,
}) {
  // Stato locale isolato per la posizione e aggiornamenti GPS
  const [telemetry, setTelemetry] = useState({
    latitude: vehicle.latitude,
    longitude: vehicle.longitude,
    locationName: vehicle.location_name,
    locationUpdatedAt: vehicle.location_updated_at,
    isLive: false,
  });

  // Sincronizza lo stato locale se cambiano le props del veicolo (es. salvataggio modale)
  useEffect(() => {
    setTelemetry((prev) => ({
      ...prev,
      latitude: vehicle.latitude,
      longitude: vehicle.longitude,
      locationName: vehicle.location_name,
      locationUpdatedAt: vehicle.location_updated_at,
    }));
  }, [vehicle.latitude, vehicle.longitude, vehicle.location_name, vehicle.location_updated_at]);

  // Sottoscrizione SSE isolata alla telemetria del singolo veicolo
  useEffect(() => {
    if (!vehicle.id) return;

    const streamUrl = `/api/v1/vehicles/${vehicle.id}/telemetry/stream`; // Endpoint SSE per la telemetria del veicolo
    const eventSource = new EventSource(streamUrl, { withCredentials: true }); // Invia cookie di sessione HttpOnly per autenticazione con una get request SSE
                                                                              // il server risponde con content-type: text/event-stream e mantiene la connessione aperta per inviare eventi in tempo reale

    eventSource.onmessage = (event) => {
      try { // Parsing dei dati SSE e aggiornamento dello stato locale
        const data = JSON.parse(event.data);
        setTelemetry({
          latitude: data.latitude,
          longitude: data.longitude,
          locationName: data.location_name || vehicle.location_name,
          locationUpdatedAt: data.location_updated_at,
          isLive: true,
        });
      } catch (err) {
        console.error("Errore parsing evento SSE telemetria:", err);
      }
    };

    eventSource.onerror = () => {
      // In caso di errore/disconnessione temporanea, il browser riprova automaticamente.
      // Se non riceviamo dati o cade la linea, possiamo lasciare isLive su false finché non arriva un nuovo messaggio.
    };

    return () => {
      eventSource.close();
    };
  }, [vehicle.id, vehicle.location_name]);

  return (
    <article className="space-y-4 overflow-hidden rounded-[20px] border border-slate-200 bg-white p-6 shadow-xs transition hover:shadow-sm">
      {/* Intestazione: mostra icona, marca/modello, targa e gruppo */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-slate-100 text-garage-accent">
            <VehicleTypeIcon type={vehicle.vehicle_type} className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#0D0D0D]">
              {vehicle.brand} {vehicle.model}
            </h2>
            <p className="font-mono text-xs font-semibold tracking-wide text-slate-500">
              {vehicle.license_plate}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="rounded-full bg-[#E8F2F8] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-garage-accent">
            {group ? group.name : "Personale"}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
            {VEHICLE_TYPE_CONFIG[vehicle.vehicle_type]?.label || "Auto"}
          </span>
        </div>
      </div>

      {/* Mappa del veicolo: mostra posizione attuale o fallback */}
      <VehicleMap
        latitude={telemetry.latitude}
        licensePlate={vehicle.license_plate}
        locationName={telemetry.locationName}
        longitude={telemetry.longitude}
        vehicleType={vehicle.vehicle_type}
      />

      {/* Stato del veicolo: disponibile, prenotato o occupato, live gps, ora ultimo aggiornamento */}
      <div className="flex flex-wrap items-center gap-2">
        {vehicle.is_available ? (
          <span className="rounded-full bg-[#E9F5F0] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#286B52]">
            Disponibile
          </span>
        ) : vehicle.booked_by_me ? (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-700">
            Prenotato da te
          </span>
        ) : (
          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-rose-800">
            Occupato {vehicle.current_booking?.user_name ? `(da ${vehicle.current_booking.user_name})` : ""}
          </span>
        )}

        {telemetry.isLive && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E9F5F0] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#286B52] animate-pulse">
            <span className="h-2 w-2 rounded-full bg-garage-emerald"></span>
            Live GPS
          </span>
        )}

        {telemetry.locationUpdatedAt && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
            {telemetry.isLive ? "Aggiornato adesso" : `Posizione: ${new Date(telemetry.locationUpdatedAt).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`}
          </span>
        )}
      </div>
      
      {/* Dettagli e specifiche del veicolo */}
      <div className="rounded-[12px] border border-slate-100 bg-slate-50/80 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-garage-primary">
            Dettagli e specifiche
          </h3>
          {vehicle.device_uid && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 bg-slate-200/60 px-2 py-0.5 rounded-md">
              <span className="text-garage-accent">📡</span> {vehicle.device_uid}
            </span>
          )}
        </div>
        <div className="mt-3 space-y-2.5 text-xs text-slate-600">
          <div className="grid grid-cols-2 gap-2 border-b border-slate-200/60 pb-2.5">
            <div>
              <span className="block font-semibold text-slate-500">Carburante</span>
              <span className="font-medium text-slate-800 capitalize">
                {vehicle.fuel_type || DEFAULT_VEHICLE_SPECS.fuel}
              </span>
            </div>
            <div>
              <span className="block font-semibold text-slate-500">Gomme</span>
              <span className="font-medium text-slate-800 capitalize">
                {vehicle.tire_type || DEFAULT_VEHICLE_SPECS.tires}
              </span>
            </div>
            <div>
              <span className="block font-semibold text-slate-500">Prossima Revisione</span>
              <span className="font-medium text-slate-800">
                {vehicle.next_revision_date ? formatDate(vehicle.next_revision_date) : DEFAULT_VEHICLE_SPECS.revision}
              </span>
            </div>
          </div>

          <div>
            <span className="mb-1 block font-semibold text-slate-500">Permessi e Accessi</span>
            <span className="pt-0.5">
              {vehicle.permissions && vehicle.permissions.length > 0
                ? vehicle.permissions.join(", ")
                : <span className="italic text-gray-400">{DEFAULT_VEHICLE_SPECS.permissions}</span>}
            </span>
          </div>

          <div className="border-t border-slate-200/60 pt-2">
            <span className="mb-0.5 block font-semibold text-slate-500">Note</span>
            <p className="whitespace-pre-wrap leading-relaxed text-slate-700">
              {vehicle.notes || <span className="italic text-gray-400">{DEFAULT_VEHICLE_SPECS.notes}</span>}
            </p>
          </div>
        </div>
      </div>

      {/* Azioni: Aggiorna posizione, Modifica, Elimina */}
      <div className="mt-4 flex w-full flex-col gap-2">
        {canEdit && (
          <button
            className="inline-flex h-[38px] w-full items-center justify-center rounded-full border border-garage-accent px-4 text-[13px] font-medium whitespace-nowrap text-garage-accent transition hover:bg-sky-50"
            onClick={() => onOpenLocation(vehicle)}
            type="button"
          >
            Aggiorna posizione
          </button>
        )}
        {(canEdit || canDelete) && (
          <div className="flex w-full gap-2">
            {canEdit && (
              <button
                className="inline-flex h-[38px] flex-1 items-center justify-center rounded-full border border-slate-200 px-4 text-[13px] font-medium whitespace-nowrap text-slate-700 transition hover:bg-slate-50"
                onClick={() => onOpenEdit(vehicle)}
                type="button"
              >
                Modifica
              </button>
            )}
            {canDelete && (
              <button
                className="inline-flex h-[38px] flex-1 items-center justify-center rounded-full border border-red-200 px-4 text-[13px] font-medium whitespace-nowrap text-red-600 transition hover:bg-red-50"
                onClick={() => onOpenDelete(vehicle)}
                type="button"
              >
                Elimina
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
