import { useEffect, useState } from "react";

import { groupsApi, vehiclesApi } from "../services/api";

const EMPTY_VEHICLE = { brand: "", model: "", license_plate: "", notes: "", group_id: "" };
const fieldStyle = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

function Modal({ title, children, onClose }) {
  return (
    <div className="fixed inset-0 z-30 grid place-items-end bg-slate-950/35 sm:place-items-center" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold text-garage-primary">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600" aria-label="Chiudi">×</button></div>
        {children}
      </div>
    </div>
  );
}

function EmptyState({ title, description, children }) {
  return <div className="rounded-2xl bg-white p-5 text-center shadow-sm"><p className="font-semibold text-garage-primary">{title}</p><p className="mt-1 text-sm text-slate-500">{description}</p>{children}</div>;
}

export default function Home() {
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [vehicle, setVehicle] = useState(EMPTY_VEHICLE);
  const [saving, setSaving] = useState(false);

  // Gruppi e veicoli non dipendono l'uno dall'altro: caricarli insieme riduce l'attesa.
  const loadData = async () => {
    setLoading(true); setError("");
    try {
      const [groupsResponse, vehiclesResponse] = await Promise.all([groupsApi.list(), vehiclesApi.list()]);
      setGroups(groupsResponse.data); setVehicles(vehiclesResponse.data);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile caricare i dati. Riprova.");
    } finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, []);
  const closeModal = () => { setModal(null); setError(""); };
  const runAction = async (action, fallback) => {
    setSaving(true); setError("");
    try { await action(); closeModal(); await loadData(); }
    catch (requestError) { setError(requestError.response?.data?.detail || fallback); }
    finally { setSaving(false); }
  };

  return (
    <main className="min-h-screen bg-garage-background px-4 py-6">
      <div className="mx-auto w-full max-w-lg space-y-7">
        <div className="space-y-7">
          <section><div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold text-garage-primary">I Miei Gruppi</h2>{groups.length > 0 && <button onClick={() => setModal("createGroup")} className="rounded-lg bg-garage-primary px-3 py-2 text-sm font-bold text-white">Crea gruppo</button>}</div>
            {loading ? <p className="text-sm text-slate-500">Caricamento gruppi…</p> : groups.length ? <div className="space-y-3">{groups.map((group) => <article key={group.id} className="rounded-2xl bg-white p-4 shadow-sm"><p className="font-bold text-garage-primary">{group.name}</p><p className="mt-1 text-sm text-slate-500">{group.members.length} {group.members.length === 1 ? "membro" : "membri"}</p></article>)}</div> : <EmptyState title="Non fai ancora parte di un gruppo" description="Crea un gruppo o usa un codice invito."><div className="mt-4 grid grid-cols-2 gap-2"><button onClick={() => setModal("createGroup")} className="rounded-xl bg-garage-primary px-3 py-2.5 text-sm font-bold text-white">Crea Gruppo</button><button onClick={() => setModal("joinGroup")} className="rounded-xl border border-garage-accent px-3 py-2.5 text-sm font-bold text-garage-accent">Unisciti con Codice</button></div></EmptyState>}
          </section>

          <section><div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold text-garage-primary">I Miei Veicoli</h2>{vehicles.length > 0 && <button onClick={() => setModal("vehicle")} className="rounded-lg bg-garage-primary px-3 py-2 text-sm font-bold text-white">Aggiungi veicolo</button>}</div>
            {loading ? <p className="text-sm text-slate-500">Caricamento veicoli…</p> : vehicles.length ? <div className="space-y-3">{vehicles.map((item) => <article key={item.id} className="rounded-2xl bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="font-bold text-garage-primary">{item.brand} {item.model}</p><p className="mt-1 text-sm font-medium text-slate-600">{item.license_plate}</p></div><span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-garage-accent">{item.group_id ? "Gruppo" : "Personale"}</span></div></article>)}</div> : <EmptyState title="Nessun veicolo registrato" description="Aggiungi il primo veicolo alla tua garage."><button onClick={() => setModal("vehicle")} className="mt-4 rounded-xl bg-garage-primary px-4 py-2.5 text-sm font-bold text-white">Aggiungi Veicolo</button></EmptyState>}
          </section>
        </div>
      </div>

      {modal && <Modal title={modal === "createGroup" ? "Crea Gruppo" : modal === "joinGroup" ? "Unisciti a un Gruppo" : "Aggiungi Veicolo"} onClose={closeModal}>
        {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {modal === "createGroup" && <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); runAction(async () => { await groupsApi.create(groupName); setGroupName(""); }, "Non è stato possibile creare il gruppo."); }}><input className={fieldStyle} value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="Nome del gruppo" required autoFocus /><button disabled={saving} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white">{saving ? "Salvataggio…" : "Crea Gruppo"}</button></form>}
        {modal === "joinGroup" && <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); runAction(async () => { await groupsApi.join(inviteCode); setInviteCode(""); }, "Codice invito non valido."); }}><input className={fieldStyle} value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="Codice invito" required autoFocus /><button disabled={saving} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white">{saving ? "Attendi…" : "Unisciti"}</button></form>}
        {modal === "vehicle" && <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); runAction(async () => { await vehiclesApi.create({ ...vehicle, group_id: vehicle.group_id ? Number(vehicle.group_id) : null, notes: vehicle.notes || null }); setVehicle(EMPTY_VEHICLE); }, "Non è stato possibile aggiungere il veicolo."); }}><input className={fieldStyle} value={vehicle.brand} onChange={(e) => setVehicle({ ...vehicle, brand: e.target.value })} placeholder="Marca" required autoFocus /><input className={fieldStyle} value={vehicle.model} onChange={(e) => setVehicle({ ...vehicle, model: e.target.value })} placeholder="Modello" required /><input className={fieldStyle} value={vehicle.license_plate} onChange={(e) => setVehicle({ ...vehicle, license_plate: e.target.value })} placeholder="Targa" required /><select className={fieldStyle} value={vehicle.group_id} onChange={(e) => setVehicle({ ...vehicle, group_id: e.target.value })}><option value="">Veicolo personale</option>{groups.map((group) => <option key={group.id} value={group.id}>Gruppo: {group.name}</option>)}</select><textarea className={`${fieldStyle} h-20 py-3`} value={vehicle.notes} onChange={(e) => setVehicle({ ...vehicle, notes: e.target.value })} placeholder="Note (facoltative)" /><button disabled={saving} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white">{saving ? "Salvataggio…" : "Aggiungi Veicolo"}</button></form>}
      </Modal>}
    </main>
  );
}
