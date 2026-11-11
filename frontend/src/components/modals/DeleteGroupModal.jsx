import Modal from "../Modal";

/**
 * Modale dedicato per la conferma dell'eliminazione di un gruppo.
 * Completamente isolato, privo di input o elementi form di altri ambiti.
 */
export default function DeleteGroupModal({ group, isOpen, isSaving, error, onClose, onConfirm }) {
  if (!isOpen || !group) return null;

  return (
    <Modal title="Elimina Gruppo" onClose={onClose}>
      {error && (
        <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="space-y-4">
        <p className="text-sm leading-6 text-slate-600">
          Sei sicuro di voler eliminare il gruppo <strong>{group.name}</strong>? L'azione è irreversibile e disassocerà i veicoli collegati, preservandone i proprietari.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
          >
            Annulla
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onConfirm}
            className="rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-red-700 disabled:opacity-60"
          >
            {isSaving ? "Eliminazione…" : "Conferma Eliminazione"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
