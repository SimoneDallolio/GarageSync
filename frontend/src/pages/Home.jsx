import { useEffect, useRef, useState } from "react";

import Modal from "../components/Modal";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import { useAuth } from "../context/AuthContext";
import { bookingsApi, groupsApi, vehiclesApi } from "../services/api";

const EMPTY_VEHICLE = { brand: "", model: "", license_plate: "", vehicle_type: "auto", notes: "", group_id: "" };
const fieldStyle = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

function EmptyState({ title, description, children }) {
  return <div className="rounded-2xl bg-white p-5 text-center shadow-sm"><p className="font-semibold text-garage-primary">{title}</p><p className="mt-1 text-sm text-slate-500">{description}</p>{children}</div>;
}

export default function Home({ onNavigate }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [vehicle, setVehicle] = useState(EMPTY_VEHICLE);
  const [saving, setSaving] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [copiedCode, setCopiedCode] = useState("");

  const loadData = async () => {
    setLoading(true); setError("");
    try {
      const [groupsResponse, vehiclesResponse, bookingsResponse] = await Promise.all([
        groupsApi.list(),
        vehiclesApi.list(),
        bookingsApi.list().catch(() => ({ data: [] })),
      ]);
      setGroups(groupsResponse.data);
      setVehicles(vehiclesResponse.data);
      setBookings(bookingsResponse.data || []);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Impossibile caricare i dati. Riprova.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      groupsApi.list(),
      vehiclesApi.list(),
      bookingsApi.list().catch(() => ({ data: [] })),
    ])
      .then(([groupsRes, vehiclesRes, bookingsRes]) => {
        if (!isMounted) return;
        setGroups(groupsRes.data);
        setVehicles(vehiclesRes.data);
        setBookings(bookingsRes.data || []);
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
    <div className="space-y-6">
      {/* Intestazione / Saluto Header */}
      <header className="rounded-2xl bg-white p-4 shadow-xs md:p-6">
        <div>
          <h1 className="text-xl font-bold text-garage-primary sm:text-2xl">
            Ciao, {user?.full_name?.split(" ")[0] || "Utente"}
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Benvenuto nel tuo garage condiviso. Controlla i tuoi veicoli e turni.
          </p>
        </div>
      </header>

      {/* Griglia Principale: 2 o 3 colonne su Desktop (>= 1024px) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Colonna Sinistra / Principale (2/3 su desktop): Gruppi e Veicoli */}
        <div className="space-y-6 lg:col-span-2">
          {/* Sezione Gruppi */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-garage-primary">I Miei Gruppi</h2>
                <p className="text-xs text-slate-500">I gruppi a cui partecipi o che amministri</p>
              </div>
              {groups.length > 0 && (
                <button
                  onClick={() => setModal("createGroup")}
                  className="rounded-xl bg-garage-primary px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-garage-accent"
                >
                  + Crea gruppo
                </button>
              )}
            </div>

            {loading ? (
              <p className="text-xs text-slate-400">Caricamento gruppi…</p>
            ) : groups.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {groups.map((group) => {
                  const ownMembership = group.members.find((member) => member.user_id === user?.id);
                  const isAdmin = ownMembership?.role?.toLowerCase() === "admin";
                  return (
                    <article
                      key={group.id}
                      onClick={() => setSelectedGroup(group)}
                      className="group cursor-pointer rounded-xl border border-slate-100 bg-slate-50/60 p-4 transition hover:border-slate-200 hover:bg-slate-50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-slate-800 group-hover:text-garage-primary">{group.name}</p>
                            {isAdmin && (
                              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-garage-accent">
                                Admin
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {group.members.length} {group.members.length === 1 ? "membro" : "membri"}
                          </p>
                        </div>
                        <span className="text-slate-400 transition group-hover:translate-x-0.5">›</span>
                      </div>
                      <div className="mt-3 flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-slate-200/60">
                        <span className="font-mono text-[11px] text-slate-600">Codice: {group.invite_code}</span>
                        <button
                          type="button"
                          onClick={(event) => copyInviteCode(event, group.invite_code)}
                          className="text-[11px] font-bold text-garage-accent hover:underline"
                        >
                          {copiedCode === group.invite_code ? "Copiato!" : "Copia"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="Non fai ancora parte di un gruppo" description="Crea un gruppo per condividere veicoli o usa un codice invito.">
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <button onClick={() => setModal("createGroup")} className="rounded-xl bg-garage-primary px-4 py-2.5 text-xs font-bold text-white">
                    Crea Gruppo
                  </button>
                  <button onClick={() => setModal("joinGroup")} className="rounded-xl border border-garage-accent px-4 py-2.5 text-xs font-bold text-garage-accent">
                    Unisciti con Codice
                  </button>
                </div>
              </EmptyState>
            )}
          </section>

          {/* Sezione Veicoli */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-garage-primary">I Miei Veicoli</h2>
                <p className="text-xs text-slate-500">I tuoi mezzi personali e dei gruppi</p>
              </div>
              {vehicles.length > 0 && (
                <button
                  onClick={() => setModal("vehicle")}
                  className="rounded-xl bg-garage-primary px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-garage-accent"
                >
                  + Aggiungi veicolo
                </button>
              )}
            </div>

            {loading ? (
              <p className="text-xs text-slate-400">Caricamento veicoli…</p>
            ) : vehicles.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {vehicles.map((item) => (
                  <article key={item.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 transition hover:border-slate-200 hover:bg-slate-50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-garage-accent shadow-xs border border-slate-100">
                          <VehicleTypeIcon type={item.vehicle_type} className="h-6 w-6" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-800">{item.brand} {item.model}</p>
                          <p className="mt-0.5 font-mono text-xs text-slate-500">{item.license_plate}</p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-garage-accent">
                          {item.group_id ? "Gruppo" : "Personale"}
                        </span>
                        <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                          {VEHICLE_TYPE_CONFIG[item.vehicle_type]?.label || "Auto"}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState title="Nessun veicolo registrato" description="Aggiungi il tuo primo veicolo al garage.">
                <button onClick={() => setModal("vehicle")} className="mt-4 rounded-xl bg-garage-primary px-4 py-2.5 text-xs font-bold text-white">
                  Aggiungi Veicolo
                </button>
              </EmptyState>
            )}
          </section>
        </div>

        {/* Colonna Destra / Laterale (1/3 su desktop): Prossime Prenotazioni e Scorciatoie */}
        <div className="space-y-6">
          {/* Scheda Prossime Prenotazioni */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-garage-primary">Prossimi Turni</h2>
              <button
                type="button"
                onClick={() => onNavigate("calendar")}
                className="text-xs font-bold text-garage-accent hover:underline"
              >
                Calendario →
              </button>
            </div>

            {bookings.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Nessuna prenotazione attiva al momento.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {bookings
                  .slice()
                  .sort((a, b) => new Date(a.start_time) - new Date(b.start_time))
                  .slice(0, 7)
                  .map((b) => (
                    <div key={b.id} className="py-3 text-xs">
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>{b.vehicle_name || `Veicolo #${b.vehicle_id}`}</span>
                        <span className="text-[10px] text-slate-500 font-normal">
                          {new Date(b.start_time).toLocaleDateString("it-IT", { month: "short", day: "numeric" })}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-500">
                        {b.user_full_name || "Utente"} • {new Date(b.start_time).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  ))}
              </div>
            )}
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
    </div>
  );
}
