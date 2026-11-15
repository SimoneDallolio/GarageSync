import Modal from "../Modal";

export default function GroupDetailsModal({ group, copiedCode, onClose, onCopyCode, onManage }) {
  if (!group) return null;

  return (
    <Modal title={group.name} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-[10px] border border-slate-200/80 bg-slate-50 px-3.5 py-2.5">
          <span className="font-mono text-sm text-slate-600">{group.invite_code}</span>
          <button type="button" onClick={(event) => onCopyCode(event, group.invite_code)} className="text-sm font-bold text-garage-accent">
            {copiedCode === group.invite_code ? "Copiato" : "Copia codice"}
          </button>
        </div>
        <div>
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-garage-primary">Membri</h3>
          <div className="mt-2 divide-y divide-slate-100 rounded-[12px] border border-slate-200 bg-slate-50/50">
            {group.members.map((member) => (
              <div key={member.user_id} className="flex items-center justify-between gap-3 p-3.5">
                <div>
                  <p className="text-sm font-semibold text-slate-700">{member.full_name}</p>
                  <p className="text-xs text-slate-500">{member.email}</p>
                </div>
                <span className="rounded-full bg-[#E8F2F8] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-garage-accent">{member.role}</span>
              </div>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => onManage(group.id)} className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-garage-primary text-sm font-medium text-white shadow-xs transition hover:bg-garage-primaryHover">
          Gestisci Gruppo
        </button>
      </div>
    </Modal>
  );
}
