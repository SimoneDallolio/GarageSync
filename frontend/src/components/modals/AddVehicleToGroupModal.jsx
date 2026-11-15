import Modal from "../Modal";

const inputStyle =
  "h-11 min-h-[40px] w-full rounded-[10px] border border-slate-200 px-3.5 text-sm outline-none transition focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

/**
 * Modale dedicato per l'aggiunta di un veicolo al gruppo
 * (sia assegnando un proprio veicolo esistente sia registrandone uno nuovo).
 */
export default function AddVehicleToGroupModal({
  isOpen,
  isSaving,
  error,
  personalVehicles,
  personalVehicleId,
  vehicle,
  onClose,
  onSelectPersonalVehicleId,
  onChangeVehicleField,
  onSubmit,
}) {
  if (!isOpen) return null;

  return (
    <Modal title="Aggiungi Veicolo al Gruppo" onClose={onClose}>
      {error && (
        <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <form className="space-y-4" onSubmit={onSubmit}>
        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onSelectPersonalVehicleId("")}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              !personalVehicleId
                ? "bg-white text-garage-primary shadow-sm"
                : "text-slate-500"
            }`}
          >
            Nuovo veicolo
          </button>
          <button
            type="button"
            disabled={!personalVehicles.length}
            onClick={() => onSelectPersonalVehicleId(String(personalVehicles[0]?.id || ""))}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              personalVehicleId
                ? "bg-white text-garage-primary shadow-sm"
                : "text-slate-500"
            } disabled:opacity-40`}
          >
            I miei veicoli
          </button>
        </div>

        {personalVehicleId ? (
          <select
            className={inputStyle}
            value={personalVehicleId}
            onChange={(e) => onSelectPersonalVehicleId(e.target.value)}
          >
            {personalVehicles.map((item) => (
              <option key={item.id} value={item.id}>
                {item.brand} {item.model} — {item.license_plate}
              </option>
            ))}
          </select>
        ) : (
          <>
            <input
              className={inputStyle}
              value={vehicle.brand}
              onChange={(e) => onChangeVehicleField("brand", e.target.value)}
              placeholder="Marca"
              required
              autoFocus
            />
            <input
              className={inputStyle}
              value={vehicle.model}
              onChange={(e) => onChangeVehicleField("model", e.target.value)}
              placeholder="Modello"
              required
            />
            <input
              className={inputStyle}
              value={vehicle.license_plate}
              onChange={(e) => onChangeVehicleField("license_plate", e.target.value)}
              placeholder="Targa"
              required
            />
            <select
              className={inputStyle}
              value={vehicle.vehicle_type || "auto"}
              onChange={(e) => onChangeVehicleField("vehicle_type", e.target.value)}
            >
              <option value="auto">Tipologia: Auto</option>
              <option value="furgone">Tipologia: Furgone</option>
              <option value="biciclo">Tipologia: Biciclo</option>
            </select>
            <textarea
              className={`${inputStyle} h-20 py-3`}
              value={vehicle.notes}
              onChange={(e) => onChangeVehicleField("notes", e.target.value)}
              placeholder="Note (facoltative)"
            />
          </>
        )}

        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-garage-primary text-sm font-medium text-white shadow-xs transition hover:bg-garage-primaryHover disabled:opacity-60"
        >
          {isSaving
            ? "Salvataggio…"
            : personalVehicleId
            ? "Aggiungi al Gruppo"
            : "Crea e aggiungi"}
        </button>
      </form>
    </Modal>
  );
}
