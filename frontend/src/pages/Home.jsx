import { useEffect, useRef, useState } from "react";

import Modal from "../components/Modal";
import GroupDetailsModal from "../components/modals/GroupDetailsModal";
import VehicleTypeIcon, { VEHICLE_TYPE_CONFIG } from "../components/VehicleTypeIcon";
import { useAuth } from "../context/AuthContext";
import { useGroupPermissions } from "../hooks/useGroupPermissions";
import { bookingsApi, groupsApi, vehiclesApi } from "../services/api";

//usato per svuotare il form dopo il salvataggio del veicolo
const EMPTY_VEHICLE = { brand: "", model: "", license_plate: "", vehicle_type: "auto", notes: "", group_id: "" };

//stringa riusabile per dare lo stesso stile a imput e select delle modali
const fieldStyle = "h-11 min-h-[40px] w-full rounded-[10px] border border-slate-200 px-3.5 text-sm outline-none transition focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

//mini componente per mostrare uno stato vuoto con titolo, descrizione e eventuali azioni (bottone)
function EmptyState({ title, description, children }) {
  return <div className="rounded-[12px] border border-slate-200 bg-white p-6 text-center shadow-xs"><p className="font-semibold text-garage-primary">{title}</p><p className="mt-1 text-[13.5px] text-[#5F666D]">{description}</p>{children}</div>;
}

export default function Home({ onNavigate }) {
  const { user, refreshUser } = useAuth();
  const [groups, setGroups] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); // può essere "createGroup", "joinGroup", "vehicle" o null
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [vehicle, setVehicle] = useState(EMPTY_VEHICLE);
  const [saving, setSaving] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null); //contine l'oggetto del gruppo selezionato per la modale dei dettagli
  const [copiedCode, setCopiedCode] = useState(""); //contine il codice invito copiato per mostrare il messaggio "copiato" per 1,8 secondi

  const { canCreateGroups, hasAdminGroups } = useGroupPermissions(groups); //calcolo permessi, ricava 2 booleani per mostrare i bottoni +crea, +aggiungi

  // Funzione per caricare i dati iniziali (gruppi, veicoli, prenotazioni) e aggiornare lo stato dell'utente
  const loadData = async () => {
    setLoading(true); setError("");
    try {
      const [groupsResponse, vehiclesResponse, bookingsResponse] = await Promise.all([ //esegue 3 chiamate parrallele HTTP
        groupsApi.list(),
        vehiclesApi.list(),
        bookingsApi.list().catch(() => ({ data: [] })), //scarica le prenotazioni e se fallisce un array vuoto
        refreshUser(),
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

  // Effettua il caricamento dei dati al montaggio del componente e gestisce la pulizia in caso di smontaggio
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

  // Funzione per copiare il codice invito negli appunti e mostrare un messaggio temporaneo di conferma
  const copyInviteCode = async (event, code) => {
    event.stopPropagation();
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(""), 1800);
  };

  // Funzione generica per eseguire azioni asincrone nelle modali, gestendo lo stato di salvataggio e gli errori
  const runAction = async (action, fallback) => { //esegue salvataggi nelle modali
    setSaving(true); setError("");
    try { await action(); closeModal(); await loadData(); }
    catch (requestError) { setError(requestError.response?.data?.detail || fallback); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      {/* Intestazione / Saluto Header */}
      <header className="rounded-[20px] border border-[#E2E5E7] bg-white p-6 lg:p-7 shadow-xs">
        <div>
          <h1 className="text-[26px] lg:text-[28px] font-bold tracking-[-0.02em] leading-tight text-[#0D0D0D]">
            Ciao, {user?.full_name?.split(" ")[0] || "Utente"}
          </h1>
          <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">
            Benvenuto nel tuo garage condiviso. Controlla i tuoi veicoli e turni.
          </p>
        </div>
      </header>

      {/* Griglia Principale: a piena larghezza con colonna sinistra (8) e destra (4) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Colonna Sinistra / Principale (8/12 su desktop): Gruppi e Veicoli */}
        <div className="space-y-6 lg:col-span-8">
          {/* Sezione Gruppi */}
          <section className="rounded-[20px] border border-slate-200 bg-white p-6 lg:p-7 shadow-xs">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#0D0D0D]">I Miei Gruppi</h2>
                <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">I gruppi a cui partecipi o che amministri</p>
              </div>
              {groups.length > 0 && canCreateGroups && (
                <button
                  type="button"
                  onClick={() => setModal("createGroup")}
                  className="inline-flex h-[38px] items-center rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover"
                >
                  + Crea gruppo
                </button>
              )}
            </div>

            {/* Stato di caricamento, elenco gruppi o stato vuoto */}
            {loading ? (
              <p className="text-xs text-slate-400">Caricamento gruppi…</p>
            ) : groups.length ? (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {groups.map((group) => {
                    const ownMembership = group.members.find((member) => member.user_id === user?.id);
                    const isAdmin = ownMembership?.role?.toLowerCase() === "admin";
                    return (
                      <article
                        key={group.id}
                        onClick={() => setSelectedGroup(group)}
                        className="group cursor-pointer rounded-[12px] border border-slate-200 bg-slate-50/60 p-5 transition hover:border-slate-300 hover:bg-slate-50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-slate-800 group-hover:text-garage-primary">{group.name}</p>
                              {isAdmin && (
                                <span className="rounded-full bg-[#E9F5F0] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#286B52]">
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
                        <div className="mt-3.5 flex items-center justify-between rounded-[10px] bg-white px-3.5 py-2.5 border border-slate-200/80">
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
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setModal("joinGroup")}
                    className="text-xs font-bold text-garage-accent hover:underline"
                  >
                    Hai un codice invito? Unisciti a un gruppo →
                  </button>
                </div>
              </>
            ) : (
              <EmptyState title="Non fai ancora parte di un gruppo" description="Partecipa a un gruppo per condividere veicoli o usa un codice invito.">
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {canCreateGroups && (
                    <button onClick={() => setModal("createGroup")} className="inline-flex h-[38px] items-center rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white transition hover:bg-garage-primaryHover">
                      Crea Gruppo
                    </button>
                  )}
                  <button onClick={() => setModal("joinGroup")} className="inline-flex h-[38px] items-center rounded-full border border-garage-accent px-4 text-[13px] font-medium text-garage-accent transition hover:bg-garage-accent/5">
                    Unisciti con Codice
                  </button>
                </div>
              </EmptyState>
            )}
          </section>

          {/* Sezione Veicoli */}
          <section className="rounded-[20px] border border-slate-200 bg-white p-6 lg:p-7 shadow-xs">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#0D0D0D]">I Miei Veicoli</h2>
                <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">I tuoi mezzi personali e dei gruppi</p>
              </div>
              {vehicles.length > 0 && (hasAdminGroups || canCreateGroups) && (
                <button
                  onClick={() => setModal("vehicle")}
                  className="inline-flex h-[38px] items-center rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover"
                >
                  + Aggiungi veicolo
                </button>
              )}
            </div>

            {loading ? (
              <p className="text-xs text-slate-400">Caricamento veicoli…</p>
            ) : vehicles.length ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {vehicles.map((item) => (
                  <article key={item.id} className="rounded-[12px] border border-slate-200 bg-slate-50/60 p-5 transition hover:border-slate-300 hover:bg-slate-50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-white text-garage-accent shadow-xs border border-slate-100">
                          <VehicleTypeIcon type={item.vehicle_type} className="h-6 w-6" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-800">{item.brand} {item.model}</p>
                          <p className="mt-0.5 font-mono text-xs text-slate-500">{item.license_plate}</p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="rounded-full bg-[#E8F2F8] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-garage-accent">
                          {item.group_id ? "Gruppo" : "Personale"}
                        </span>
                        <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          {VEHICLE_TYPE_CONFIG[item.vehicle_type]?.label || "Auto"}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState title="Nessun veicolo registrato" description="Nessun veicolo disponibile nel garage.">
                {(hasAdminGroups || canCreateGroups) && (
                  <button onClick={() => setModal("vehicle")} className="mt-4 inline-flex h-[38px] items-center rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white transition hover:bg-garage-primaryHover">
                    Aggiungi Veicolo
                  </button>
                )}
              </EmptyState>
            )}
          </section>
        </div>

        {/* Colonna Destra / Laterale (4/12 su desktop): Prossime Prenotazioni e Scorciatoie */}
        <div className="flex flex-col lg:col-span-4">
          {/* Scheda Prossime Prenotazioni */}
          <section className="h-full flex flex-col rounded-[20px] border border-slate-200 bg-white p-6 lg:p-7 shadow-xs">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#0D0D0D]">Prossimi Turni</h2>
                <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">Turni imminenti e pianificati</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("calendar")}
                className="text-xs font-bold text-garage-accent hover:underline"
              >
                Calendario →
              </button>
            </div>

            {/* Logica per filtrare e ordinare le prenotazioni future, mostrando un messaggio se non ci sono prenotazioni attive o future */}
            {(() => {
              const now = new Date();
              const upcomingBookings = bookings
                .filter((b) => new Date(b.end_time) >= now)
                .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

              if (upcomingBookings.length === 0) {
                return (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Nessuna prenotazione attiva o futura al momento.
                  </p>
                );
              }

              return (
                <div className="divide-y divide-slate-100">
                  {upcomingBookings.slice(0, 7).map((b) => (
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
              );
            })()}
          </section>
        </div>
      </div>

      <GroupDetailsModal
        group={selectedGroup}
        copiedCode={copiedCode}
        onClose={() => setSelectedGroup(null)}
        onCopyCode={copyInviteCode}
        onManage={(groupId) => {
          setSelectedGroup(null);
          onNavigate("groups", groupId);
        }}
      />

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
                className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-garage-primary text-sm font-medium text-white transition hover:bg-garage-primaryHover"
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
                className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-garage-primary text-sm font-medium text-white transition hover:bg-garage-primaryHover"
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
                className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-garage-primary text-sm font-medium text-white transition hover:bg-garage-primaryHover"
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
