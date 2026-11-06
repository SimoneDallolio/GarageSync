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
  const isEdit = mode === "edit";
  const canChangeGroup = !isEdit || selectedVehicle?.owner_id === userId;
  const updateField = (field) => (event) => onChange(field, event.target.value);

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <input autoFocus className={INPUT_STYLE} onChange={updateField("brand")} placeholder="Marca" required value={vehicleForm.brand} />
      <input className={INPUT_STYLE} onChange={updateField("model")} placeholder="Modello" required value={vehicleForm.model} />
      <input className={INPUT_STYLE} onChange={updateField("license_plate")} placeholder="Targa" required value={vehicleForm.license_plate} />
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">Tipologia Veicolo</label>
        <select className={INPUT_STYLE} value={vehicleForm.vehicle_type} onChange={updateField("vehicle_type")}>
          <option value="auto">Auto</option>
          <option value="furgone">Furgone</option>
          <option value="biciclo">Biciclo</option>
        </select>
      </div>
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
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">Permessi ZTL / Accessi (separati da virgola)</label>
        <input className={INPUT_STYLE} onChange={updateField("permissions")} placeholder="Es. ZTL Centro, Park Saffi, Area C" type="text" value={vehicleForm.permissions} />
      </div>
      {isEdit && !canChangeGroup && (
        <p className="text-xs text-slate-500">L'assegnazione è modificabile solo dal proprietario del veicolo.</p>
      )}
      <textarea className={`${INPUT_STYLE} h-20 py-2.5`} onChange={updateField("notes")} placeholder="Note aggiuntive (facoltative)" value={vehicleForm.notes} />
      <button className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white disabled:opacity-60" disabled={saving}>
        {saving ? "Salvataggio…" : isEdit ? "Salva modifiche" : "Aggiungi Veicolo"}
      </button>
    </form>
  );
}
