import { useEffect, useRef, useState } from "react";

import Modal from "../components/Modal";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import { useAuth } from "../context/AuthContext";
import { groupsApi, vehiclesApi } from "../services/api";

const EMPTY_VEHICLE = { brand: "", model: "", license_plate: "", vehicle_type: "auto", notes: "", group_id: "" }; //struttura inziale vuota per creare veicoli
const fieldStyle = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15"; //raggruppa classi per formattazione input

// riquadro pulito mostrato quando non ci sono ancora veicoli e gruppi
function EmptyState({ title, description, children }) {
  return <div className="rounded-2xl bg-white p-5 text-center shadow-sm"><p className="font-semibold text-garage-primary">{title}</p><p className="mt-1 text-sm text-slate-500">{description}</p>{children}</div>;
}

export default function Home({ onNavigate }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); //indica che finestra modale è aperta: "createGroup", "joinGroup" o "vehicle"
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [vehicle, setVehicle] = useState(EMPTY_VEHICLE);
  const [saving, setSaving] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [copiedCode, setCopiedCode] = useState("");

  const loadData = async () => {
    setLoading(true); setError("");
    try {
      const [groupsResponse, vehiclesResponse] = await Promise.all([
        groupsApi.list(),
        vehiclesApi.list(),
      ]);
      setGroups(groupsResponse.data);
      setVehicles(vehiclesResponse.data);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile caricare i dati. Riprova.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    Promise.all([groupsApi.list(), vehiclesApi.list()])
      .then(([groupsRes, vehiclesRes]) => {
        if (!isMounted) return;
        setGroups(groupsRes.data);
        setVehicles(vehiclesRes.data);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err.response?.data?.detail || "Impossibile caricare i dati. Riprova.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);
  const closeModal = () => { setModal(null); setError(""); };
  const copyInviteCode = async (event, code) => {
    event.stopPropagation();
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(""), 1800);
  };
  const runAction = async (action, fallback) => { //esegue salvataggi nelle modali
    setSaving(true); setError("");
    try { await action(); closeModal(); await loadData(); }
    catch (requestError) { setError(requestError.response?.data?.detail || fallback); }
    finally { setSaving(false); }
  };

  return (
    <main className="min-h-screen bg-garage-background">
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between">
          <h1 className="text-lg font-bold text-garage-primary">Ciao, {user?.full_name?.split(" ")[0] || ""}</h1>
          <button type="button" onClick={() => onNavigate("profile")} className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 p-2 text-garage-primary" aria-label="Apri profilo">
            <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="3.5" /><path strokeLinecap="round" d="M4.5 21c.8-4 3.4-6 7.5-6s6.7 2 7.5 6" /></svg>
          </button>
        </div>
      </header>
      <div className="mx-auto w-full max-w-lg space-y-7 px-4 py-6">
        <div className="space-y-7">
          <section><div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold text-garage-primary">I Miei Gruppi</h2>{groups.length > 0 && <button onClick={() => setModal("createGroup")} className="rounded-lg bg-garage-primary px-3 py-2 text-sm font-bold text-white">Crea gruppo</button>}</div>
            {loading ? <p className="text-sm text-slate-500">Caricamento gruppi…</p> : groups.length ? <div className="space-y-3">{groups.map((group) => { const ownMembership = group.members.find((member) => member.user_id === user?.id); const isAdmin = ownMembership?.role?.toLowerCase() === "admin"; return <article key={group.id} onClick={() => setSelectedGroup(group)} className="cursor-pointer rounded-2xl bg-white p-4 shadow-sm transition active:scale-[.99]"><div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><p className="font-bold text-garage-primary">{group.name}</p>{isAdmin && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-garage-accent">Admin</span>}</div><p className="mt-1 text-sm text-slate-500">{group.members.length} {group.members.length === 1 ? "membro" : "membri"}</p></div><span className="text-slate-400">›</span></div><div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"><span className="font-mono text-xs text-slate-600">Codice: {group.invite_code}</span><button type="button" onClick={(event) => copyInviteCode(event, group.invite_code)} className="text-xs font-bold text-garage-accent">{copiedCode === group.invite_code ? "Copiato" : "Copia"}</button></div></article>; })}</div> : <EmptyState title="Non fai ancora parte di un gruppo" description="Crea un gruppo o usa un codice invito."><div className="mt-4 grid grid-cols-2 gap-2"><button onClick={() => setModal("createGroup")} className="rounded-xl bg-garage-primary px-3 py-2.5 text-sm font-bold text-white">Crea Gruppo</button><button onClick={() => setModal("joinGroup")} className="rounded-xl border border-garage-accent px-3 py-2.5 text-sm font-bold text-garage-accent">Unisciti con Codice</button></div></EmptyState>}
          </section>

          <section><div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold text-garage-primary">I Miei Veicoli</h2>{vehicles.length > 0 && <button onClick={() => setModal("vehicle")} className="rounded-lg bg-garage-primary px-3 py-2 text-sm font-bold text-white">Aggiungi veicolo</button>}</div>
            {loading ? <p className="text-sm text-slate-500">Caricamento veicoli…</p> : vehicles.length ? <div className="space-y-3">{vehicles.map((item) => (
              <article key={item.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-garage-accent">
                      <VehicleTypeIcon type={item.vehicle_type} className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-bold text-garage-primary">{item.brand} {item.model}</p>
                      <p className="mt-1 font-mono text-sm font-medium text-slate-600">{item.license_plate}</p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-garage-accent">{item.group_id ? "Gruppo" : "Personale"}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                      {VEHICLE_TYPE_CONFIG[item.vehicle_type]?.label || "Auto"}
                    </span>
                  </div>
                </div>
              </article>
            ))}</div> : <EmptyState title="Nessun veicolo registrato" description="Aggiungi il primo veicolo alla tua garage."><button onClick={() => setModal("vehicle")} className="mt-4 rounded-xl bg-garage-primary px-4 py-2.5 text-sm font-bold text-white">Aggiungi Veicolo</button></EmptyState>}
          </section>
        </div>
      </div>

      {selectedGroup && <Modal title={selectedGroup.name} onClose={() => setSelectedGroup(null)}><div className="space-y-4"><div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"><span className="font-mono text-sm text-slate-600">{selectedGroup.invite_code}</span><button type="button" onClick={(event) => copyInviteCode(event, selectedGroup.invite_code)} className="text-sm font-bold text-garage-accent">{copiedCode === selectedGroup.invite_code ? "Copiato" : "Copia codice"}</button></div><div><h3 className="text-sm font-bold text-garage-primary">Membri</h3><div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100">{selectedGroup.members.map((member) => <div key={member.user_id} className="flex items-center justify-between gap-3 p-3"><div><p className="text-sm font-semibold text-slate-700">{member.full_name}</p><p className="text-xs text-slate-500">{member.email}</p></div><span className="text-xs font-bold text-garage-accent">{member.role}</span></div>)}</div></div><button type="button" onClick={() => { const groupId = selectedGroup.id; setSelectedGroup(null); onNavigate("groups", groupId); }} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white shadow-sm hover:bg-garage-accent">Gestisci Gruppo</button></div></Modal>}

      {/* rendering condizionale della modale */}
      {modal && (
        <Modal
          title={
            modal === "createGroup"
              ? "Crea Gruppo"
              : modal === "joinGroup"
              ? "Unisciti a un Gruppo"
              : "Aggiungi Veicolo"
          }
          onClose={closeModal}
        >
          {/* Messaggio di errore visibile se l'azione fallisce */}
          {error && (
            <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {/* Form 1: Creazione Gruppo */}
          {modal === "createGroup" && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                runAction(async () => {
                  await groupsApi.create(groupName); //chiamata api per creare gruppo
                  setGroupName("");
                }, "Non è stato possibile creare il gruppo.");
              }}
            >
              <input
                className={fieldStyle}
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)} // aggiorna lo stato groupName con il valore dell'input
                placeholder="Nome del gruppo"
                required
                autoFocus
              />
              <button
                disabled={saving} // disabilita il pulsante durante il salvataggio per evitare invii multipli
                className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white"
              >
                {saving ? "Salvataggio…" : "Crea Gruppo"}
              </button>
            </form>
          )}

          {/* Form 2: Unisciti a un Gruppo con Codice */}
          {modal === "joinGroup" && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                runAction(async () => {
                  await groupsApi.join(inviteCode);
                  setInviteCode("");
                }, "Codice invito non valido.");
              }}
            >
              <input
                className={fieldStyle}
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value)}
                placeholder="Codice invito"
                required
                autoFocus
              />
              <button
                disabled={saving}
                className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white"
              >
                {saving ? "Attendi…" : "Unisciti"}
              </button>
            </form>
          )}

          {/* Form 3: Aggiunta Veicolo */}
          {modal === "vehicle" && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                runAction(async () => {
                  await vehiclesApi.create({
                    ...vehicle,
                    group_id: vehicle.group_id ? Number(vehicle.group_id) : null,
                    notes: vehicle.notes || null,
                  });
                  setVehicle(EMPTY_VEHICLE);
                }, "Non è stato possibile aggiungere il veicolo.");
              }}
            >
              <input
                className={fieldStyle}
                value={vehicle.brand}
                onChange={(e) => setVehicle({ ...vehicle, brand: e.target.value })}
                placeholder="Marca"
                required
                autoFocus
              />
              <input
                className={fieldStyle}
                value={vehicle.model}
                onChange={(e) => setVehicle({ ...vehicle, model: e.target.value })}
                placeholder="Modello"
                required
              />
              <input
                className={fieldStyle}
                value={vehicle.license_plate}
                onChange={(e) => setVehicle({ ...vehicle, license_plate: e.target.value })}
                placeholder="Targa"
                required
              />

              <select
                className={fieldStyle}
                value={vehicle.vehicle_type || "auto"}
                onChange={(e) => setVehicle({ ...vehicle, vehicle_type: e.target.value })}
              >
                <option value="auto">Tipologia: Auto</option>
                <option value="furgone">Tipologia: Furgone</option>
                <option value="biciclo">Tipologia: Biciclo</option>
              </select>

              {/* Selettore per assegnare il veicolo a un Gruppo o a un uso Personale */}
              <select
                className={fieldStyle}
                value={vehicle.group_id}
                onChange={(e) => setVehicle({ ...vehicle, group_id: e.target.value })}
              >
                <option value="">Veicolo personale</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    Gruppo: {group.name}
                  </option>
                ))}
              </select>

              <textarea
                className={`${fieldStyle} h-20 py-3`}
                value={vehicle.notes}
                onChange={(e) => setVehicle({ ...vehicle, notes: e.target.value })}
                placeholder="Note (facoltative)"
              />

              <button
                disabled={saving}
                className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white"
              >
                {saving ? "Salvataggio…" : "Aggiungi Veicolo"}
              </button>
            </form>
          )}
        </Modal>
      )}
    </main>
  );
}
