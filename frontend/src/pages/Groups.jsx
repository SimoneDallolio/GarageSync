import { useEffect, useRef, useState } from "react";
import Modal from "../components/Modal";
import AddMemberModal from "../components/modals/AddMemberModal";
import AddVehicleToGroupModal from "../components/modals/AddVehicleToGroupModal";
import DeleteGroupModal from "../components/modals/DeleteGroupModal";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import { useAuth } from "../context/AuthContext";
import { groupsApi, vehiclesApi } from "../services/api";

const inputStyle = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";
const emptyVehicle = { brand: "", model: "", license_plate: "", vehicle_type: "auto", notes: "" };

export default function Groups({ selectedGroupId }) {
  const { user, refreshUser } = useAuth();
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isAddVehicleModalOpen, setIsAddVehicleModalOpen] = useState(false);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [groupForMember, setGroupForMember] = useState(null);
  const [groupToDelete, setGroupToDelete] = useState(null);
  const [groupToLeave, setGroupToLeave] = useState(null);
  const [activeGroupId, setActiveGroupId] = useState(null);
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [vehicle, setVehicle] = useState(emptyVehicle);
  const [personalVehicleId, setPersonalVehicleId] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const refs = useRef({});

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [groupList, vehicleList] = await Promise.all([
        groupsApi.list(),
        vehiclesApi.list(),
        refreshUser(),
      ]);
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
    Promise.all([groupsApi.list(), vehiclesApi.list(), refreshUser()])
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
  const close = () => {
    setModal(null);
    setIsDeleteModalOpen(false);
    setIsLeaveModalOpen(false);
    setIsAddVehicleModalOpen(false);
    setIsAddMemberModalOpen(false);
    setGroupForMember(null);
    setGroupToDelete(null);
    setGroupToLeave(null);
    setActiveGroupId(null);
    setError("");
  };
  const showSuccess = (msg) => {
    setSuccessMessage(msg);
    window.setTimeout(() => setSuccessMessage(""), 4000);
  };
  const run = async (action, fallback, successMsg = "") => {
    setSaving(true);
    setError("");
    try {
      await action();
      close();
      if (successMsg) showSuccess(successMsg);
      await load();
    } catch (e) {
      setError(e.response?.data?.detail || fallback);
    } finally {
      setSaving(false);
    }
  };
  const member = (group) => group.members.find((item) => item.user_id === user?.id);
  const admin = (group) => member(group)?.role?.toUpperCase() === "ADMIN";
  const isMember = (group) => member(group)?.role?.toUpperCase() === "MEMBER";
  const isDriver = (group) => member(group)?.role?.toUpperCase() === "DRIVER";
  const canAdd = (group) => admin(group);
  const canRemove = (group) => admin(group);
  const canCreateGroups = user?.can_create_groups !== false;
  const personalVehicles = vehicles.filter((item) => item.owner_id === user?.id && !item.group_id);
  const copy = async (code) => { await navigator.clipboard.writeText(code); setCopiedCode(code); window.setTimeout(() => setCopiedCode(""), 1500); };
  const submitVehicle = (event) => { event.preventDefault(); run(async () => { if (personalVehicleId) await groupsApi.assignPersonalVehicle(activeGroupId, Number(personalVehicleId)); else await vehiclesApi.create({ ...vehicle, group_id: activeGroupId, notes: vehicle.notes || null }); setVehicle(emptyVehicle); setPersonalVehicleId(""); }, "Impossibile aggiungere il veicolo al gruppo."); };
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[26px] lg:text-[28px] font-bold tracking-[-0.02em] leading-tight text-[#0D0D0D]">Gruppi</h1>
          <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">Persone e veicoli condivisi.</p>
        </div>

        <div className="flex gap-2">
          {canCreateGroups && (
            <button
              type="button"
              onClick={() => setModal("create")}
              className="inline-flex h-[38px] items-center rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover"
            >
              + Crea Gruppo
            </button>
          )}
          <button
            type="button"
            onClick={() => setModal("join")}
            className="inline-flex h-[38px] items-center rounded-full border border-garage-accent bg-white px-4 text-[13px] font-medium text-garage-accent shadow-xs transition hover:bg-sky-50"
          >
            Unisciti con Codice
          </button>
        </div>
      </header>

      {successMessage && !modal && (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{successMessage}</p>
      )}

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
                className="w-full scroll-mt-5 space-y-6 rounded-[20px] border border-slate-200 bg-white p-6 lg:p-7 shadow-xs"
              >
                {/* Header Gruppo */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#0D0D0D]">{group.name}</h2>
                      {admin(group) && (
                        <span className="rounded-full bg-[#E9F5F0] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#286B52]">
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">
                      {group.members.length} membri • {assigned.length} veicoli associati
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-3 rounded-[10px] bg-slate-50 px-3 py-2 border border-slate-200/80">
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

                    {admin(group) && (
                      <button
                        type="button"
                        onClick={() => {
                          setGroupToDelete(group);
                          setIsDeleteModalOpen(true);
                        }}
                        className="inline-flex h-[38px] items-center rounded-full border border-red-200 bg-red-50/60 px-4 text-[13px] font-medium text-red-700 shadow-xs transition hover:bg-red-100/80"
                        title="Elimina gruppo"
                      >
                        Elimina Gruppo
                      </button>
                    )}

                    {isMember(group) && (
                      <button
                        type="button"
                        onClick={() => {
                          setGroupToLeave(group);
                          setIsLeaveModalOpen(true);
                        }}
                        className="inline-flex h-[38px] items-center rounded-full border border-red-200 bg-red-50/60 px-4 text-[13px] font-medium text-red-700 shadow-xs transition hover:bg-red-100/80"
                        title="Abbandona gruppo"
                      >
                        Abbandona gruppo
                      </button>
                    )}
                  </div>
                </div>

                {/* Griglia a 2 Colonne su Desktop/Tablet: Membri a Sinistra, Veicoli a Destra */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Colonna Membri */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-garage-primary">Membri ({group.members.length})</h3>
                      {admin(group) && (
                        <button
                          type="button"
                          onClick={() => {
                            setGroupForMember(group);
                            setIsAddMemberModalOpen(true);
                          }}
                          className="text-xs font-bold text-garage-accent hover:underline"
                        >
                          + Aggiungi
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100 rounded-[12px] border border-slate-200 bg-slate-50/50">
                      {group.members.map((item) => (
                        <div key={item.user_id} className="p-3.5">
                          <div className="flex justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-slate-700">{item.full_name}</p>
                              <p className="text-xs text-slate-500">{item.email}</p>
                            </div>
                            <span className="rounded-full bg-[#E8F2F8] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-garage-accent self-start">
                              {item.role}
                            </span>
                          </div>
                          {admin(group) && item.user_id !== user?.id && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {/* Selettore rapido del ruolo */}
                              <select
                                value={item.role.toUpperCase()}
                                onChange={(e) =>
                                  run(
                                    () =>
                                      groupsApi.updateMember(group.id, item.user_id, {
                                        role: e.target.value,
                                      }),
                                    "Impossibile aggiornare il ruolo."
                                  )
                                }
                                className="h-8 rounded-[8px] border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-garage-accent focus:outline-none"
                              >
                                <option value="ADMIN">ADMIN (Amministratore)</option>
                                <option value="MEMBER">MEMBER (Membro Standard)</option>
                                <option value="DRIVER">DRIVER (Autista - Sola Lettura Turni)</option>
                              </select>

                              <button
                                type="button"
                                onClick={() =>
                                  run(
                                    () => groupsApi.removeMember(group.id, item.user_id),
                                    "Impossibile rimuovere il membro."
                                  )
                                }
                                className="rounded-lg border border-red-200 px-2 py-1 text-xs font-bold text-red-700 transition hover:bg-red-50"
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
                      <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-garage-primary">Veicoli del gruppo</h3>
                      {canAdd(group) && (
                        <button
                          type="button"
                          onClick={() => {
                            setVehicle(emptyVehicle);
                            setPersonalVehicleId("");
                            setActiveGroupId(group.id);
                            setIsAddVehicleModalOpen(true);
                          }}
                          className="text-xs font-bold text-garage-accent"
                        >
                          + Aggiungi
                        </button>
                      )}
                    </div>

                    {assigned.length ? (
                      <div className="mt-3 space-y-2">
                        {assigned.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between rounded-[12px] border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-3">
                              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-white text-garage-accent shadow-xs border border-slate-100">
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
                                className="inline-flex h-8 items-center rounded-full border border-red-200 bg-red-50/60 px-3 text-xs font-medium text-red-700 transition hover:bg-red-100/80"
                              >
                                Rimuovi
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 rounded-[12px] border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                        Nessun veicolo assegnato.
                      </p>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Modale Aggiungi Membro / Autista */}
      <AddMemberModal
        group={groupForMember}
        isOpen={isAddMemberModalOpen}
        onClose={close}
        onSuccess={(msg) => {
          showSuccess(msg);
          load();
        }}
      />

      {/* Modale Eliminazione Gruppo */}
      <DeleteGroupModal
        group={groupToDelete}
        isOpen={isDeleteModalOpen}
        isSaving={saving}
        error={error}
        onClose={close}
        onConfirm={() =>
          run(
            () => groupsApi.delete(groupToDelete.id),
            "Impossibile eliminare il gruppo.",
            `Gruppo "${groupToDelete.name}" eliminato con successo.`
          )
        }
      />

      {/* Modale Abbandona Gruppo (per ruolo MEMBER) */}
      {isLeaveModalOpen && groupToLeave && (
        <Modal title="Abbandona Gruppo" onClose={close}>
          {error && (
            <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">
              Sei sicuro di voler abbandonare il gruppo <strong>{groupToLeave.name}</strong>? Non avrai più accesso ai veicoli condivisi del gruppo.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={close}
                className="rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  run(
                    () => groupsApi.removeMember(groupToLeave.id, user.id),
                    "Impossibile abbandonare il gruppo.",
                    `Hai abbandonato il gruppo "${groupToLeave.name}".`
                  )
                }
                className="rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-red-700 disabled:opacity-60"
              >
                {saving ? "Abbandono in corso…" : "Conferma Abbandono"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modale Aggiungi Veicolo al Gruppo */}
      <AddVehicleToGroupModal
        isOpen={isAddVehicleModalOpen}
        isSaving={saving}
        error={error}
        personalVehicles={personalVehicles}
        personalVehicleId={personalVehicleId}
        vehicle={vehicle}
        onClose={close}
        onSelectPersonalVehicleId={setPersonalVehicleId}
        onChangeVehicleField={(field, val) => setVehicle((prev) => ({ ...prev, [field]: val }))}
        onSubmit={submitVehicle}
      />

      {/* Modali Generici: Crea Gruppo e Unisciti */}
      {modal && (
        <Modal
          title={modal === "create" ? "Crea Gruppo" : "Unisciti a un Gruppo"}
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
        </Modal>
      )}
    </div>
  );
}
