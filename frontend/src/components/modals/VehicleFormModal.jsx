import { useState } from "react";
import { INPUT_STYLE } from "../vehicleConstants";

export default function VehicleFormModal({
  mode,
  groups,
  userId,
  selectedVehicle,
  vehicleForm,
  saving,
  onSubmit,
  onChange,
}) {
  const [copiedKey, setCopiedKey] = useState(false); // Stato locale per gestire il feedback di copia della chiave API
  const isEdit = mode === "edit"; // Determina se il modale è in modalità modifica o creazione
  const canChangeGroup = !isEdit || selectedVehicle?.owner_id === userId; // Controlla se l'utente può modificare il gruppo del veicolo (solo se è il proprietario o in creazione)
  const updateField = (field) => (event) => onChange(field, event.target.value); // Funzione per aggiornare i campi del form, delegando al callback onChange passato come prop

  const handleCopyKey = () => { // Funzione per copiare la chiave API del dispositivo negli appunti e mostrare un feedback temporaneo
    if (selectedVehicle?.device_api_key) {
      navigator.clipboard.writeText(selectedVehicle.device_api_key);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    }
  };

  return (
    <form id="vehicle-form" className="space-y-4" onSubmit={onSubmit}>
      {/* Sezione Marca, Modello, Targa e Tipo Veicolo */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input autoFocus className={INPUT_STYLE} onChange={updateField("brand")} placeholder="Marca" required value={vehicleForm.brand} />
        <input className={INPUT_STYLE} onChange={updateField("model")} placeholder="Modello" required value={vehicleForm.model} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input className={INPUT_STYLE} onChange={updateField("license_plate")} placeholder="Targa" required value={vehicleForm.license_plate} />
        <select className={INPUT_STYLE} value={vehicleForm.vehicle_type} onChange={updateField("vehicle_type")}>
          <option value="auto">Auto</option>
          <option value="furgone">Furgone</option>
          <option value="biciclo">Biciclo</option>
        </select>
      </div>

      {/* Sezione Carburante, Tipologia Gomme, Revisione e Gruppo */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Tipo Carburante</label>
          <select className={INPUT_STYLE} value={vehicleForm.fuel_type} onChange={updateField("fuel_type")}>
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
          <label className="mb-1 block text-xs font-semibold text-slate-700">Tipologia Gomme</label>
          <select className={INPUT_STYLE} value={vehicleForm.tire_type} onChange={updateField("tire_type")}>
            <option value="">Non specificato</option>
            <option value="estive">Estive</option>
            <option value="invernali">Invernali</option>
            <option value="quattro_stagioni">4 Stagioni</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Prossima Revisione / Tagliando</label>
          <input type="date" className={INPUT_STYLE} value={vehicleForm.next_revision_date} onChange={updateField("next_revision_date")} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Gruppo di assegnazione</label>
          <select className={INPUT_STYLE} disabled={!canChangeGroup} onChange={updateField("group_id")} value={vehicleForm.group_id}>
            <option value="">Veicolo personale</option>
            {groups.map((group) => <option key={group.id} value={group.id}>Gruppo: {group.name}</option>)}
          </select>
        </div>
      </div>

      {/* Sezione Permessi ZTL / Accessi */}
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">Permessi ZTL / Accessi (separati da virgola)</label>
        <input className={INPUT_STYLE} onChange={updateField("permissions")} placeholder="Es. ZTL Centro, Park Saffi, Area C" type="text" value={vehicleForm.permissions} />
      </div>
      {isEdit && !canChangeGroup && (
        <p className="text-xs text-slate-500">L'assegnazione è modificabile solo dal proprietario del veicolo.</p>
      )}

      {/* Sezione Dispositivo GPS / Telemetria */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-garage-primary">
            Dispositivo GPS / Telemetria
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Collega un tracker hardware o un simulatore per inviare aggiornamenti di posizione in tempo reale.
          </p>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">ID Dispositivo (device_uid)</label>
          <input
            className={INPUT_STYLE}
            onChange={updateField("device_uid")}
            placeholder="lascia vuoto per disattivare il collegamento"
            type="text"
            value={vehicleForm.device_uid || ""}
          />
        </div>
        {isEdit && selectedVehicle?.device_api_key && vehicleForm.device_uid ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Chiave API Dispositivo (device_api_key)</label>
            <div className="flex gap-2">
              <input
                className={`${INPUT_STYLE} bg-slate-100 font-mono text-xs text-slate-700 cursor-text select-all`}
                readOnly
                value={selectedVehicle.device_api_key}
              />
              <button
                type="button"
                onClick={handleCopyKey}
                className="shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-100 active:scale-95"
              >
                {copiedKey ? "Copiata!" : "Copia"}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Usa questa chiave nell'header <code>X-Device-Key</code> per autenticare il tracker.
            </p>
          </div>
        ) : vehicleForm.device_uid ? (
          <p className="text-[11px] text-amber-700 bg-amber-50 rounded-xl p-2.5 border border-amber-200">
            Una <code>device_api_key</code> segreta verrà generata automaticamente al salvataggio del veicolo.
          </p>
        ) : null}
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">Note Aggiuntive</label>
        <textarea className={`${INPUT_STYLE} h-20 py-2.5`} onChange={updateField("notes")} placeholder="Note aggiuntive (facoltative)" value={vehicleForm.notes} />
      </div>
    </form>
  );
}
