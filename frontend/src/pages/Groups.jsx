import { useEffect, useRef, useState } from "react";
import Modal from "../components/Modal";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import { useAuth } from "../context/AuthContext";
import { groupsApi, vehiclesApi } from "../services/api";

const inputStyle = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";
const emptyVehicle = { brand: "", model: "", license_plate: "", vehicle_type: "auto", notes: "" };

export default function Groups({ selectedGroupId }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [vehicle, setVehicle] = useState(emptyVehicle);
  const [personalVehicleId, setPersonalVehicleId] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");
  const refs = useRef({});

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [groupList, vehicleList] = await Promise.all([groupsApi.list(), vehiclesApi.list()]);
      setGroups(groupList.data);
      setVehicles(vehicleList.data);
    } catch (e) {
      setError(e.response?.data?.detail || "Impossibile caricare i gruppi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    Promise.all([groupsApi.list(), vehiclesApi.list()])
      .then(([groupList, vehicleList]) => {
        if (!isMounted) return;
        setGroups(groupList.data);
        setVehicles(vehicleList.data);
      })
      .catch((e) => {
        if (!isMounted) return;
        setError(e.response?.data?.detail || "Impossibile caricare i gruppi.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);
  useEffect(() => { if (!loading && selectedGroupId && refs.current[selectedGroupId]) refs.current[selectedGroupId].scrollIntoView({ behavior: "smooth", block: "start" }); }, [loading, selectedGroupId, groups]);
  const close = () => { setModal(null); setError(""); }; const run = async (action, fallback) => { setSaving(true); setError(""); try { await action(); close(); await load(); } catch (e) { setError(e.response?.data?.detail || fallback); } finally { setSaving(false); } };
  const member = (group) => group.members.find((item) => item.user_id === user?.id); const admin = (group) => member(group)?.role?.toLowerCase() === "admin"; const canAdd = (group) => admin(group) || member(group)?.can_add_vehicle; const canRemove = (group) => admin(group) || member(group)?.can_remove_vehicle; const personalVehicles = vehicles.filter((item) => item.owner_id === user?.id && !item.group_id);
  const copy = async (code) => { await navigator.clipboard.writeText(code); setCopiedCode(code); window.setTimeout(() => setCopiedCode(""), 1500); };
  const submitVehicle = (event) => { event.preventDefault(); run(async () => { if (personalVehicleId) await groupsApi.assignPersonalVehicle(modal.groupId, Number(personalVehicleId)); else await vehiclesApi.create({ ...vehicle, group_id: modal.groupId, notes: vehicle.notes || null }); setVehicle(emptyVehicle); setPersonalVehicleId(""); }, "Impossibile aggiungere il veicolo al gruppo."); };
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-garage-primary">Gruppi</h1>
          <p className="mt-1 text-sm text-slate-500">Persone e veicoli condivisi.</p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setModal("create")}
            className="rounded-xl bg-garage-primary px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-garage-accent"
          >
            + Crea Gruppo
          </button>
          <button
            type="button"
            onClick={() => setModal("join")}
            className="rounded-xl border border-garage-accent bg-white px-4 py-3 text-sm font-bold text-garage-accent shadow-xs transition hover:bg-sky-50"
          >
            Unisciti con Codice
          </button>
        </div>
      </header>

      {error && !modal && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <section className="space-y-6">
        {loading ? (
          <p className="text-sm text-slate-500">Caricamento gruppi…</p>
        ) : (
          groups.map((group) => {
            const assigned = vehicles.filter((item) => item.group_id === group.id);
            return (
              <article
                ref={(node) => {
                  refs.current[group.id] = node;
                }}
                key={group.id}
                className="scroll-mt-5 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
              >
                {/* Header Gruppo */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold text-garage-primary">{group.name}</h2>
                      {admin(group) && (
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-garage-accent">
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {group.members.length} membri • {assigned.length} veicoli associati
                    </p>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 border border-slate-200/60">
                    <span className="text-xs text-slate-500">Codice invito:</span>
                    <span className="font-mono text-xs font-bold text-slate-800">{group.invite_code}</span>
                    <button
                      type="button"
                      onClick={() => copy(group.invite_code)}
                      className="text-xs font-bold text-garage-accent hover:underline"
                    >
                      {copiedCode === group.invite_code ? "Copiato!" : "Copia"}
                    </button>
                  </div>
                </div>

                {/* Griglia a 2 Colonne su Desktop/Tablet: Membri a Sinistra, Veicoli a Destra */}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  {/* Colonna Membri */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-garage-primary">Membri ({group.members.length})</h3>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/40">
                      {group.members.map((item) => (
                        <div key={item.user_id} className="p-3">
                          <div className="flex justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-slate-700">{item.full_name}</p>
                              <p className="text-xs text-slate-500">{item.email}</p>
                            </div>
                            <span className="text-xs font-bold text-garage-accent">{item.role}</span>
                          </div>
                          {admin(group) && item.user_id !== user?.id && (
                            <div className="mt-2 flex gap-2">
                              <button
                                type="button"
                                disabled={item.role.toLowerCase() === "admin"}
                                onClick={() =>
                                  run(
                                    () =>
                                      groupsApi.updateMember(group.id, item.user_id, {
                                        role: "admin",
                                      }),
                                    "Impossibile aggiornare il ruolo."
                                  )
                                }
                                className="rounded-lg border border-garage-accent px-2 py-1 text-xs font-bold text-garage-accent disabled:opacity-40"
                              >
                                Rendi Admin
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  run(
                                    () => groupsApi.removeMember(group.id, item.user_id),
                                    "Impossibile rimuovere il membro."
                                  )
                                }
                                className="rounded-lg border border-red-200 px-2 py-1 text-xs font-bold text-red-700"
                              >
                                Rimuovi
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-garage-primary">Veicoli del gruppo</h3>
                      {canAdd(group) && (
                        <button
                          type="button"
                          onClick={() => {
                            setVehicle(emptyVehicle);
                            setPersonalVehicleId("");
                            setModal({ groupId: group.id });
                          }}
                          className="text-xs font-bold text-garage-accent"
                        >
                          + Aggiungi
                        </button>
                      )}
                    </div>

                    {assigned.length ? (
                      <div className="mt-2 space-y-2">
                        {assigned.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-garage-accent shadow-xs">
                                <VehicleTypeIcon type={item.vehicle_type} className="h-4 w-4" />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-slate-700">
                                  {item.brand} {item.model}
                                </p>
                                <p className="font-mono text-xs text-slate-500">{item.license_plate}</p>
                              </div>
                            </div>
                            {canRemove(group) && (
                              <button
                                type="button"
                                onClick={() =>
                                  run(
                                    () => vehiclesApi.update(item.id, { group_id: null }),
                                    "Impossibile rimuovere il veicolo dal gruppo."
                                  )
                                }
                                className="text-xs font-bold text-red-700"
                              >
                                Rimuovi dal gruppo
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">Nessun veicolo assegnato.</p>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>

      {modal && (
        <Modal
          title={
            modal === "create"
              ? "Crea Gruppo"
              : modal === "join"
              ? "Unisciti a un Gruppo"
              : "Aggiungi Veicolo al Gruppo"
          }
          onClose={close}
        >
          {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          {modal === "create" && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await groupsApi.create(groupName);
                  setGroupName("");
                }, "Impossibile creare il gruppo.");
              }}
            >
              <input
                className={inputStyle}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Nome del gruppo"
                required
                autoFocus
              />
              <button disabled={saving} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white">
                Crea Gruppo
              </button>
            </form>
          )}

          {modal === "join" && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await groupsApi.join(inviteCode);
                  setInviteCode("");
                }, "Codice invito non valido.");
              }}
            >
              <input
                className={inputStyle}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Codice invito"
                required
                autoFocus
              />
              <button disabled={saving} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white">
                Unisciti
              </button>
            </form>
          )}

          {typeof modal === "object" && (
            <form className="space-y-4" onSubmit={submitVehicle}>
              <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPersonalVehicleId("")}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    !personalVehicleId ? "bg-white text-garage-primary shadow-sm" : "text-slate-500"
                  }`}
                >
                  Nuovo veicolo
                </button>
                <button
                  type="button"
                  disabled={!personalVehicles.length}
                  onClick={() => setPersonalVehicleId(String(personalVehicles[0]?.id || ""))}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    personalVehicleId ? "bg-white text-garage-primary shadow-sm" : "text-slate-500"
                  } disabled:opacity-40`}
                >
                  I miei veicoli
                </button>
              </div>

              {personalVehicleId ? (
                <select
                  className={inputStyle}
                  value={personalVehicleId}
                  onChange={(e) => setPersonalVehicleId(e.target.value)}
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
                    onChange={(e) => setVehicle({ ...vehicle, brand: e.target.value })}
                    placeholder="Marca"
                    required
                    autoFocus
                  />
                  <input
                    className={inputStyle}
                    value={vehicle.model}
                    onChange={(e) => setVehicle({ ...vehicle, model: e.target.value })}
                    placeholder="Modello"
                    required
                  />
                  <input
                    className={inputStyle}
                    value={vehicle.license_plate}
                    onChange={(e) => setVehicle({ ...vehicle, license_plate: e.target.value })}
                    placeholder="Targa"
                    required
                  />
                  <select
                    className={inputStyle}
                    value={vehicle.vehicle_type || "auto"}
                    onChange={(e) => setVehicle({ ...vehicle, vehicle_type: e.target.value })}
                  >
                    <option value="auto">Tipologia: Auto</option>
                    <option value="furgone">Tipologia: Furgone</option>
                    <option value="biciclo">Tipologia: Biciclo</option>
                  </select>
                  <textarea
                    className={`${inputStyle} h-20 py-3`}
                    value={vehicle.notes}
                    onChange={(e) => setVehicle({ ...vehicle, notes: e.target.value })}
                    placeholder="Note (facoltative)"
                  />
                </>
              )}

              <button
                disabled={saving}
                className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white disabled:opacity-60"
              >
                {saving ? "Salvataggio…" : personalVehicleId ? "Aggiungi al Gruppo" : "Crea e aggiungi"}
              </button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
