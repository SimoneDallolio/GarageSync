import { useEffect, useMemo, useState } from "react";

import Modal from "../components/Modal";
import VehicleMap, { VehicleLocationPicker } from "../components/VehicleMap";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import { useAuth } from "../context/AuthContext";
import {
  bookingsApi,
  groupsApi,
  vehiclesApi,
} from "../services/api";

const INPUT_STYLE = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";
const EMPTY_VEHICLE = {
  brand: "",
  model: "",
  license_plate: "",
  vehicle_type: "auto",
  fuel_type: "",
  next_revision_date: "",
  tire_type: "",
  permissions: "",
  notes: "",
  group_id: "",
};

function formatDate(date) {
  return new Date(date).toLocaleDateString("it-IT");
}

/** Dashboard dei veicoli personali e di gruppo con posizione e azioni autorizzate. */
export default function Vehicles() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);
  const [locationDraft, setLocationDraft] = useState({
    latitude: "",
    longitude: "",
    location_name: "",
  });

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [groupsResponse, vehiclesResponse, bookingsResponse] = await Promise.all([
        groupsApi.list(),
        vehiclesApi.list(),
        bookingsApi.list(),
      ]);
      setGroups(groupsResponse.data);
      setVehicles(vehiclesResponse.data);
      setBookings(bookingsResponse.data);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile caricare i veicoli.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      groupsApi.list(),
      vehiclesApi.list(),
      bookingsApi.list(),
    ])
      .then(([groupsResponse, vehiclesResponse, bookingsResponse]) => {
        if (!isMounted) return;
        setGroups(groupsResponse.data);
        setVehicles(vehiclesResponse.data);
        setBookings(bookingsResponse.data);
      })
      .catch((requestError) => {
        if (!isMounted) return;
        setError(requestError.response?.data?.detail || "Impossibile caricare i veicoli.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const groupsById = useMemo(
    () => new Map(groups.map((group) => [group.id, group])),
    [groups],
  );

  const closeModal = () => {
    setModal(null);
    setSelectedVehicle(null);
    setError("");
  };

  const isGroupAdmin = (vehicle) => {
    if (!vehicle.group_id) return false;
    const membership = groupsById.get(vehicle.group_id)?.members.find(
      (member) => member.user_id === user?.id,
    );
    return membership?.role?.toLowerCase() === "admin";
  };

  const canDelete = (vehicle) => vehicle.owner_id === user?.id || isGroupAdmin(vehicle);

  const openCreate = () => {
    setVehicleForm(EMPTY_VEHICLE);
    setModal("create");
    setError("");
  };

  const openEdit = (vehicle) => {
    setSelectedVehicle(vehicle);
    setVehicleForm({
      brand: vehicle.brand,
      model: vehicle.model,
      license_plate: vehicle.license_plate,
      vehicle_type: vehicle.vehicle_type || "auto",
      fuel_type: vehicle.fuel_type || "",
      next_revision_date: vehicle.next_revision_date
        ? vehicle.next_revision_date.slice(0, 10)
        : "",
      tire_type: vehicle.tire_type || "",
      permissions: Array.isArray(vehicle.permissions)
        ? vehicle.permissions.join(", ")
        : vehicle.permissions || "",
      notes: vehicle.notes || "",
      group_id: vehicle.group_id ? String(vehicle.group_id) : "",
    });
    setModal("edit");
    setError("");
  };

  const openLocation = (vehicle) => {
    setSelectedVehicle(vehicle);
    setLocationDraft({
      latitude: vehicle.latitude ?? "",
      longitude: vehicle.longitude ?? "",
      location_name: vehicle.location_name || "",
    });
    setModal("location");
    setError("");
  };

  const updateGroupAssignment = async (vehicle, nextGroupId) => {
    const currentGroupId = vehicle.group_id || null;
    if (currentGroupId === nextGroupId) return;

    // Il backend espone un endpoint dedicato per l'assegnazione al gruppo,
    // mentre l'uscita dal gruppo è un semplice update a group_id = null.
    if (currentGroupId) {
      await vehiclesApi.update(vehicle.id, { group_id: null });
    }
    if (nextGroupId) {
      await groupsApi.assignPersonalVehicle(nextGroupId, vehicle.id);
    }
  };

  const submitVehicle = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const groupId = vehicleForm.group_id ? Number(vehicleForm.group_id) : null;
      const permissionsList = vehicleForm.permissions
        ? vehicleForm.permissions
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean)
        : [];

      const payload = {
        brand: vehicleForm.brand,
        model: vehicleForm.model,
        license_plate: vehicleForm.license_plate,
        vehicle_type: vehicleForm.vehicle_type,
        fuel_type: vehicleForm.fuel_type || null,
        next_revision_date: vehicleForm.next_revision_date
          ? `${vehicleForm.next_revision_date}T00:00:00`
          : null,
        tire_type: vehicleForm.tire_type || null,
        permissions: permissionsList.length > 0 ? permissionsList : null,
        notes: vehicleForm.notes || null,
      };

      if (modal === "create") {
        await vehiclesApi.create({
          ...payload,
          group_id: groupId,
        });
      } else if (selectedVehicle) {
        await vehiclesApi.update(selectedVehicle.id, payload);
        if (selectedVehicle.owner_id === user?.id) {
          await updateGroupAssignment(selectedVehicle, groupId);
        }
      }
      closeModal();
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile salvare il veicolo.");
    } finally {
      setSaving(false);
    }
  };

  const useCurrentPosition = () => {
    if (!navigator.geolocation) {
      setError("La geolocalizzazione non è supportata da questo browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocationDraft((current) => ({
          ...current,
          latitude: coords.latitude,
          longitude: coords.longitude,
        }));
        setLocating(false);
      },
      () => {
        setError("Non è stato possibile ottenere la posizione. Verifica i permessi del browser.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const saveLocation = async (event) => {
    event.preventDefault();
    if (!selectedVehicle || locationDraft.latitude === "" || locationDraft.longitude === "") {
      setError("Seleziona un punto sulla mappa o usa la posizione attuale.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await vehiclesApi.updateLocation(selectedVehicle.id, {
        latitude: Number(locationDraft.latitude),
        longitude: Number(locationDraft.longitude),
        location_name: locationDraft.location_name.trim() || null,
      });
      closeModal();
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile aggiornare la posizione.");
    } finally {
      setSaving(false);
    }
  };

  const deleteVehicle = async () => {
    if (!selectedVehicle) return;
    setSaving(true);
    setError("");
    try {
      await vehiclesApi.remove(selectedVehicle.id);
      closeModal();
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile eliminare il veicolo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-garage-primary">Veicoli</h1>
          <p className="mt-1 text-sm text-slate-500">Posizione, dettagli e disponibilità.</p>
        </div>
        <button
          className="shrink-0 rounded-xl bg-garage-primary px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-garage-accent"
          onClick={openCreate}
          type="button"
        >
          + Aggiungi
        </button>
      </header>

      {error && !modal && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      {loading && <p className="text-sm text-slate-500">Caricamento veicoli…</p>}

      {!loading && vehicles.length === 0 && (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <p className="font-semibold text-garage-primary">Nessun veicolo registrato</p>
          <p className="mt-1 text-sm text-slate-500">Aggiungi il primo veicolo alla tua garage.</p>
          <button className="mt-4 rounded-xl bg-garage-primary px-4 py-2.5 text-sm font-bold text-white" onClick={openCreate} type="button">
            Aggiungi Veicolo
          </button>
        </div>
      )}

      {/* Griglia responsive dei veicoli: 1 colonna mobile/tablet stretto, 2 colonne laptop piccoli (lg:), 3 colonne desktop larghi (xl:) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((vehicle) => {
            const group = vehicle.group_id ? groupsById.get(vehicle.group_id) : null;
            const ownedByUser = vehicle.owner_id === user?.id;
            const canEdit = ownedByUser || isGroupAdmin(vehicle);
            return (
              <article className="space-y-4 overflow-hidden rounded-2xl bg-white p-5 shadow-sm" key={vehicle.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-garage-accent">
                      <VehicleTypeIcon type={vehicle.vehicle_type} className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-garage-primary">
                        {vehicle.brand} {vehicle.model}
                      </h2>
                      <p className="font-mono text-sm font-semibold tracking-wide text-slate-600">
                        {vehicle.license_plate}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-garage-accent">
                      {group ? group.name : "Personale"}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                      {VEHICLE_TYPE_CONFIG[vehicle.vehicle_type]?.label || "Auto"}
                    </span>
                  </div>
                </div>

                <VehicleMap
                  latitude={vehicle.latitude}
                  licensePlate={vehicle.license_plate}
                  locationName={vehicle.location_name}
                  longitude={vehicle.longitude}
                />

                <div className="flex flex-wrap gap-2">
                  {vehicle.is_available ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      Disponibile
                    </span>
                  ) : vehicle.booked_by_me ? (
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                      Prenotato da te
                    </span>
                  ) : (
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">
                      Occupato {vehicle.current_booking?.user_name ? `(da ${vehicle.current_booking.user_name})` : ""}
                    </span>
                  )}
                  {vehicle.location_updated_at && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                      Posizione aggiornata {new Date(vehicle.location_updated_at).toLocaleDateString("it-IT")}
                    </span>
                  )}
                </div>

                <details className="rounded-xl bg-slate-50 p-3.5">
                  <summary className="cursor-pointer text-sm font-bold text-garage-primary select-none">
                    Dettagli e specifiche
                  </summary>
                  <div className="mt-3 space-y-2.5 text-xs text-slate-600">
                    <div className="grid grid-cols-2 gap-2 border-b border-slate-200/60 pb-2.5">
                      <div>
                        <span className="block font-semibold text-slate-500">Carburante</span>
                        <span className="font-medium text-slate-800 capitalize">
                          {vehicle.fuel_type || "N.D."}
                        </span>
                      </div>
                      <div>
                        <span className="block font-semibold text-slate-500">Gomme</span>
                        <span className="font-medium text-slate-800 capitalize">
                          {vehicle.tire_type || "Non specificate"}
                        </span>
                      </div>
                      <div>
                        <span className="block font-semibold text-slate-500">Prossima Revisione</span>
                        <span className="font-medium text-slate-800">
                          {vehicle.next_revision_date ? formatDate(vehicle.next_revision_date) : "Non impostata"}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block font-semibold text-slate-500">Permessi e Accessi</span>
                      <span className="pt-0.5">
                        {vehicle.permissions && vehicle.permissions.length > 0
                          ? vehicle.permissions.join(", ")
                          : <span className="italic text-gray-400">Nessun permesso inserito</span>}
                      </span>
                    </div>

                    <div className="border-t border-slate-200/60 pt-2">
                      <span className="mb-0.5 block font-semibold text-slate-500">Note</span>
                      <p className="whitespace-pre-wrap leading-relaxed text-slate-700">
                        {vehicle.notes || <span className="italic text-gray-400">Nessuna nota presente</span>}
                      </p>
                    </div>
                  </div>
                </details>

                <div className="mt-4 flex w-full flex-col gap-2 2xl:flex-row">
                  {canEdit && (
                    <button
                      className="w-full flex-1 justify-center rounded-xl border border-garage-accent px-3 py-2 text-center text-sm font-medium whitespace-nowrap text-garage-accent transition hover:bg-sky-50 2xl:w-auto"
                      onClick={() => openLocation(vehicle)}
                      type="button"
                    >
                      Aggiorna posizione
                    </button>
                  )}
                  {(canEdit || canDelete(vehicle)) && (
                    <div className="flex w-full gap-2 2xl:w-auto">
                      {canEdit && (
                        <button
                          className="w-full justify-center rounded-xl border border-slate-200 px-3 py-2 text-center text-sm font-medium whitespace-nowrap text-slate-700 transition hover:bg-slate-50"
                          onClick={() => openEdit(vehicle)}
                          type="button"
                        >
                          Modifica
                        </button>
                      )}
                      {canDelete(vehicle) && (
                        <button
                          className="w-full justify-center rounded-xl border border-red-200 px-3 py-2 text-center text-sm font-medium whitespace-nowrap text-red-600 transition hover:bg-red-50"
                          onClick={() => { setSelectedVehicle(vehicle); setModal("delete"); setError(""); }}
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
          })}
        </section>

      {modal && (
        <Modal
          onClose={closeModal}
          title={modal === "create" ? "Aggiungi veicolo" : modal === "edit" ? "Modifica veicolo" : modal === "location" ? "Aggiorna posizione" : "Elimina veicolo"}
        >
          {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          {(modal === "create" || modal === "edit") && (
            <form className="space-y-4" onSubmit={submitVehicle}>
              <input autoFocus className={INPUT_STYLE} onChange={(event) => setVehicleForm({ ...vehicleForm, brand: event.target.value })} placeholder="Marca" required value={vehicleForm.brand} />
              <input className={INPUT_STYLE} onChange={(event) => setVehicleForm({ ...vehicleForm, model: event.target.value })} placeholder="Modello" required value={vehicleForm.model} />
              <input className={INPUT_STYLE} onChange={(event) => setVehicleForm({ ...vehicleForm, license_plate: event.target.value })} placeholder="Targa" required value={vehicleForm.license_plate} />
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tipologia Veicolo
                </label>
                <select
                  className={INPUT_STYLE}
                  value={vehicleForm.vehicle_type}
                  onChange={(event) => setVehicleForm({ ...vehicleForm, vehicle_type: event.target.value })}
                >
                  <option value="auto">Auto</option>
                  <option value="furgone">Furgone</option>
                  <option value="biciclo">Biciclo</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tipo Carburante
                  </label>
                  <select
                    className={INPUT_STYLE}
                    value={vehicleForm.fuel_type}
                    onChange={(event) => setVehicleForm({ ...vehicleForm, fuel_type: event.target.value })}
                  >
                    <option value="">Non specificato</option>
                    <option value="benzina">Benzina</option>
                    <option value="diesel">Diesel</option>
                    <option value="gpl">GPL</option>
                    <option value="metano">Metano</option>
                    <option value="elettrica">Elettrica</option>
                    <option value="ibrida">Ibrida</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tipologia Gomme
                  </label>
                  <select
                    className={INPUT_STYLE}
                    value={vehicleForm.tire_type}
                    onChange={(event) => setVehicleForm({ ...vehicleForm, tire_type: event.target.value })}
                  >
                    <option value="">Non specificato</option>
                    <option value="estive">Estive</option>
                    <option value="invernali">Invernali</option>
                    <option value="quattro_stagioni">4 Stagioni</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Prossima Revisione / Tagliando
                  </label>
                  <input
                    type="date"
                    className={INPUT_STYLE}
                    value={vehicleForm.next_revision_date}
                    onChange={(event) => setVehicleForm({ ...vehicleForm, next_revision_date: event.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Gruppo di assegnazione
                  </label>
                  <select
                    className={INPUT_STYLE}
                    disabled={modal === "edit" && selectedVehicle?.owner_id !== user?.id}
                    onChange={(event) => setVehicleForm({ ...vehicleForm, group_id: event.target.value })}
                    value={vehicleForm.group_id}
                  >
                    <option value="">Veicolo personale</option>
                    {groups.map((group) => <option key={group.id} value={group.id}>Gruppo: {group.name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Permessi ZTL / Accessi (separati da virgola)
                </label>
                <input
                  type="text"
                  className={INPUT_STYLE}
                  placeholder="Es. ZTL Centro, Park Saffi, Area C"
                  value={vehicleForm.permissions}
                  onChange={(event) => setVehicleForm({ ...vehicleForm, permissions: event.target.value })}
                />
              </div>

              {modal === "edit" && selectedVehicle?.owner_id !== user?.id && (
                <p className="text-xs text-slate-500">L'assegnazione è modificabile solo dal proprietario del veicolo.</p>
              )}
              <textarea className={`${INPUT_STYLE} h-20 py-2.5`} onChange={(event) => setVehicleForm({ ...vehicleForm, notes: event.target.value })} placeholder="Note aggiuntive (facoltative)" value={vehicleForm.notes} />
              <button className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white disabled:opacity-60" disabled={saving}>
                {saving ? "Salvataggio…" : modal === "create" ? "Aggiungi Veicolo" : "Salva modifiche"}
              </button>
            </form>
          )}

          {modal === "location" && (
            <form className="space-y-4" onSubmit={saveLocation}>
              <VehicleLocationPicker
                height="h-64"
                latitude={locationDraft.latitude}
                longitude={locationDraft.longitude}
                onLocationSelect={({ latitude, longitude }) => setLocationDraft((current) => ({ ...current, latitude, longitude }))}
              />
              <button className="w-full rounded-xl border border-garage-accent py-2.5 text-sm font-bold text-garage-accent disabled:opacity-60" disabled={locating} onClick={useCurrentPosition} type="button">
                {locating ? "Ricerca posizione…" : "Usa la posizione attuale"}
              </button>
              <input className={INPUT_STYLE} onChange={(event) => setLocationDraft({ ...locationDraft, location_name: event.target.value })} placeholder="Nome posizione (facoltativo)" value={locationDraft.location_name} />
              <p className="text-xs text-slate-500">Tocca la mappa per scegliere un punto manualmente.</p>
              <button className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white disabled:opacity-60" disabled={saving}>
                {saving ? "Salvataggio…" : "Salva posizione"}
              </button>
            </form>
          )}

          {modal === "delete" && (
            <div className="space-y-4">
              <p className="text-sm leading-6 text-slate-600">Vuoi eliminare definitivamente <strong>{selectedVehicle?.brand} {selectedVehicle?.model}</strong>? Questa azione non può essere annullata.</p>
              <div className="grid grid-cols-2 gap-2">
                <button className="rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600" onClick={closeModal} type="button">Annulla</button>
                <button className="rounded-xl bg-red-600 py-3 text-sm font-bold text-white disabled:opacity-60" disabled={saving} onClick={deleteVehicle} type="button">{saving ? "Eliminazione…" : "Elimina"}</button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
