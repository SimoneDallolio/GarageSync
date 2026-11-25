import { useCallback, useEffect, useMemo, useState } from "react";

import Modal from "../components/Modal";
import VehicleCard from "../components/VehicleCard";
import { VehicleLocationPicker } from "../components/VehicleMap";
import VehicleFormModal from "../components/modals/VehicleFormModal";
import { INPUT_STYLE } from "../components/vehicleConstants";
import { useAuth } from "../context/AuthContext";
import {
  groupsApi,
  vehiclesApi,
} from "../services/api";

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
  device_uid: "",
};

function formatDate(date) {
  return new Date(date).toLocaleDateString("it-IT");
}

/** Dashboard dei veicoli personali e di gruppo con posizione e azioni autorizzate. */
export default function Vehicles() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); //controlla quale modale è aperta: "create", "edit", "location" o "delete"
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);
  const [locationDraft, setLocationDraft] = useState({
    latitude: "",
    longitude: "",
    location_name: "",
  });

  //scarica insieme gruppi e veicoli con Promise.all
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [groupsResponse, vehiclesResponse] = await Promise.all([
        groupsApi.list(),
        vehiclesApi.list(),
      ]);
      setGroups(groupsResponse.data);
      setVehicles(vehiclesResponse.data);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile caricare i veicoli.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  //trasforma l'array groups in una Mappa per accesso rapido tramite ID, utile per verificare i permessi dell'utente sui veicoli di gruppo
  //riduce a O(1) il tempo di accesso ai gruppi invece di O(n) con .find()
  const groupsById = useMemo(
    () => new Map(groups.map((group) => [group.id, group])),
    [groups],
  );

  const closeModal = () => {
    setModal(null);
    setSelectedVehicle(null);
    setError("");
  };

  //controlla se l'utente può modificare o eliminare un veicolo in base ai permessi RBAC e alla proprietà owner_id del veicolo
  const isGroupAdmin = (vehicle) => {
    if (!vehicle.group_id) return false;
    const membership = groupsById.get(vehicle.group_id)?.members.find(
      (member) => member.user_id === user?.id,
    );
    return membership?.role?.toUpperCase() === "ADMIN";
  };

  //verifica se l'utente è DRIVER nel grupppo del veicolo, in tal caso non può modificare o eliminare il veicolo
  const isVehicleDriver = (vehicle) => {
    if (!vehicle.group_id) return user?.can_create_groups === false;
    const membership = groupsById.get(vehicle.group_id)?.members.find(
      (member) => member.user_id === user?.id,
    );
    return membership?.role?.toUpperCase() === "DRIVER";
  };

  //true solo se non sei DRIVER e sei ADMIN
  const canEditVehicle = (vehicle) => {
    if (isVehicleDriver(vehicle)) return false;
    if (vehicle.group_id) return isGroupAdmin(vehicle);
    return vehicle.owner_id === user?.id && user?.can_create_groups !== false;
  };
 
  //true solo se non sei DRIVER e sei ADMIN
  const canDelete = (vehicle) => {
    if (isVehicleDriver(vehicle)) return false;
    if (vehicle.group_id) return isGroupAdmin(vehicle);
    return vehicle.owner_id === user?.id && user?.can_create_groups !== false;
  };

  //decide se mostrare pulsante aggiungi in base ai permessi dell'utente
  const canAddVehicle = useMemo(() => {
    if (user?.can_create_groups === false) return false;
    const hasAdminGroup = groups.some((g) =>
      g.members.some((m) => m.user_id === user?.id && m.role?.toUpperCase() === "ADMIN"),
    );
    return hasAdminGroup || user?.can_create_groups !== false;
  }, [user, groups]);

  //apre la modale di creazione e resetta il form
  const openCreate = () => {
    setVehicleForm(EMPTY_VEHICLE);
    setModal("create");
    setError("");
  };

  //apre la modale di modifica e popola il form con i dati del veicolo selezionato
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
      device_uid: vehicle.device_uid || "",
    });
    setModal("edit");
    setError("");
  };

  //apre la modale di aggiornamento posizione e popola il form con i dati del veicolo selezionato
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

  //aggiorna l'assegnazione del veicolo al gruppo, se necessario. Se il veicolo è già assegnato al gruppo corretto, non fa nulla. 
  // Se il veicolo è assegnato a un altro gruppo, lo rimuove prima di assegnarlo al nuovo gruppo.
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

  //gestisce l'invio del form di creazione o modifica veicolo, con validazioni e chiamate API.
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
        device_uid: vehicleForm.device_uid ? vehicleForm.device_uid.trim() : null,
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
          <h1 className="text-[26px] lg:text-[28px] font-bold tracking-[-0.02em] leading-tight text-[#0D0D0D]">Veicoli</h1>
          <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">Posizione, dettagli e disponibilità.</p>
        </div>
        {canAddVehicle && (
          <button
            className="shrink-0 inline-flex h-[38px] items-center rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover"
            onClick={openCreate}
            type="button"
          >
            + Aggiungi
          </button>
        )}
      </header>

      {error && !modal && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      {loading && <p className="text-sm text-slate-500">Caricamento veicoli…</p>}

      {/* Messaggio di stato vuoto*/}
      {!loading && vehicles.length === 0 && (
        <div className="rounded-[20px] border border-slate-200 bg-white p-6 text-center shadow-xs">
          <p className="font-semibold text-garage-primary">Nessun veicolo registrato</p>
          <p className="mt-1 text-[13.5px] text-[#5F666D]">Nessun veicolo disponibile nel garage.</p>
        </div>
      )}

      {/* Griglia responsive dei veicoli: 1 colonna mobile/tablet, 2 colonne desktop (lg:) e 3 colonne max solo su schermi extra larghi (2xl:) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        {vehicles.map((vehicle) => {
          const group = vehicle.group_id ? groupsById.get(vehicle.group_id) : null;
          const canEdit = canEditVehicle(vehicle);
          const canDel = canDelete(vehicle);
          {/* ritorna un oggetto VehicleCard a cui vengono passati i dati del veicolo e le funzioni di callback */}
          return (
            <VehicleCard
              key={vehicle.id}
              vehicle={vehicle}
              group={group}
              user={user}
              canEdit={canEdit}
              canDelete={canDel}
              onOpenLocation={openLocation}
              onOpenEdit={openEdit}
              onOpenDelete={(veh) => {
                setSelectedVehicle(veh);
                setModal("delete");
                setError("");
              }}
            />
          );
        })}
      </section>

      {/* modale unica dinamica */}
      {modal && (
        <Modal
          onClose={closeModal}
          title={modal === "create" ? "Aggiungi veicolo" : modal === "edit" ? "Modifica veicolo" : modal === "location" ? "Aggiorna posizione" : "Elimina veicolo"}
          footer={
            /* cambia titolo, contenuto e pulsanti del footer */
            (modal === "create" || modal === "edit") ? (
              <div className="flex items-center justify-end gap-3">
                <button
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
                  onClick={closeModal}
                  type="button"
                >
                  Annulla
                </button>
                <button
                  form="vehicle-form"
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-garage-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-garage-accent disabled:opacity-60"
                >
                  {saving ? "Salvataggio…" : modal === "edit" ? "Salva modifiche" : "Aggiungi Veicolo"}
                </button>
              </div>
            ) : null
          }
        >
          {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          {(modal === "create" || modal === "edit") && (
            <VehicleFormModal
              mode={modal}
              groups={groups}
              userId={user?.id}
              selectedVehicle={selectedVehicle}
              vehicleForm={vehicleForm}
              saving={saving}
              onSubmit={submitVehicle}
              onChange={(field, value) => setVehicleForm((current) => ({ ...current, [field]: value }))}
            />
          )}

          {modal === "location" && (
            <form className="space-y-4" onSubmit={saveLocation}>
              <VehicleLocationPicker
                height="h-64"
                latitude={locationDraft.latitude}
                longitude={locationDraft.longitude}
                vehicleType={selectedVehicle?.vehicle_type}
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
