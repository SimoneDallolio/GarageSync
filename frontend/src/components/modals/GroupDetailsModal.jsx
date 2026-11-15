import Modal from "../Modal";

export default function GroupDetailsModal({ group, copiedCode, onClose, onCopyCode, onManage }) {
  if (!group) return null;

  return (
    <Modal title={group.name} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
          <span className="font-mono text-sm text-slate-600">{group.invite_code}</span>
          <button type="button" onClick={(event) => onCopyCode(event, group.invite_code)} className="text-sm font-bold text-garage-accent">
            {copiedCode === group.invite_code ? "Copiato" : "Copia codice"}
          </button>
        </div>
        <div>
          <h3 className="text-sm font-bold text-garage-primary">Membri</h3>
          <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100">
            {group.members.map((member) => (
              <div key={member.user_id} className="flex items-center justify-between gap-3 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-700">{member.full_name}</p>
                  <p className="text-xs text-slate-500">{member.email}</p>
                </div>
                <span className="text-xs font-bold text-garage-accent">{member.role}</span>
              </div>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => onManage(group.id)} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white shadow-sm transition hover:bg-garage-primaryHover">
          Gestisci Gruppo
        </button>
      </div>
    </Modal>
  );
}
