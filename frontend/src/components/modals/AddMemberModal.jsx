import { useState } from "react";
import Modal from "../Modal";
import { groupsApi } from "../../services/api";

const inputStyle =
  "h-11 min-h-[40px] w-full rounded-[10px] border border-slate-200 px-3.5 text-sm outline-none transition focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

export default function AddMemberModal({
  group,
  isOpen,
  onClose,
  onSuccess,
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("MEMBER");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [isNewUserStep, setIsNewUserStep] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen || !group) return null;

  const handleClose = () => {
    setEmail("");
    setRole("MEMBER");
    setFirstName("");
    setLastName("");
    setIsNewUserStep(false);
    setError("");
    setCreatedCredentials(null);
    setCopied(false);
    setSaving(false);
    onClose();
  };

  const handleCopyPassword = async () => {
    if (!createdCredentials?.temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(createdCredentials.temporaryPassword);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback per selezione manuale
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      if (!isNewUserStep) {
        // Tentativo 1: Aggiungi utente esistente
        const response = await groupsApi.addMember(group.id, {
          email: email.trim().toLowerCase(),
          role,
          create_new_account: false, //richiesta backend per aggiungere un membro esistente senza creare un nuovo account
        });

        onSuccess(`Membro "${response.data.member.full_name}" aggiunto con successo al gruppo.`);
        handleClose();
      } else {
        // Tentativo 2: Crea nuovo utente con password provvisoria
        if (!firstName.trim() || !lastName.trim()) {
          setError("Nome e cognome sono obbligatori per creare l'account.");
          setSaving(false);
          return;
        }

        const response = await groupsApi.addMember(group.id, {
          email: email.trim().toLowerCase(),
          role,
          create_new_account: true,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
        });

        // Mostra le credenziali provvisorie generate
        setCreatedCredentials({
          fullName: response.data.member.full_name,
          email: response.data.member.email,
          role: response.data.member.role,
          temporaryPassword: response.data.temporary_password,
        });
        onSuccess(`Account per "${response.data.member.full_name}" creato e aggiunto al gruppo.`);
      }
    } catch (err) {
      const respData = err.response?.data;
      const status = err.response?.status;

      // Se l'utente non esiste (404), proponi la creazione diretta dell'account
      if (status === 404 || respData?.detail?.code === "USER_NOT_FOUND") {
        setIsNewUserStep(true);
        setError(
          typeof respData?.detail === "object"
            ? respData.detail.detail || "Nessun utente registrato con questa email."
            : respData?.detail || "Nessun utente registrato con questa email. Compila i campi per creare il suo account."
        );
      } else {
        const errorMsg =
          typeof respData?.detail === "string"
            ? respData.detail
            : respData?.detail?.detail || "Si è verificato un errore durante l'operazione.";
        setError(errorMsg);
      }
    } finally {
      setSaving(false);
    }
  };

  // Se l'account è stato appena creato con password provvisoria, mostra la schermata riepilogativa
  if (createdCredentials) {
    return (
      <Modal
        title="Account Creato con Successo"
        onClose={handleClose}
        maxWidth="max-w-md"
        footer={
          <button
            type="button"
            onClick={handleClose}
            className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white shadow-sm transition hover:bg-garage-primaryHover"
          >
            Ho annotato le credenziali e chiudi
          </button>
        }
      >
        {/* Messaggio di conferma dell'account creato con successo */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex items-center gap-2 text-emerald-800">
              <span className="text-base font-bold">✓</span>
              <p className="text-sm font-semibold">
                Utente registrato e aggiunto al gruppo <strong>{group.name}</strong>.
              </p>
            </div>
            <p className="mt-1 text-xs text-emerald-700">
              Nessuna email è stata inviata. Comunica direttamente le seguenti credenziali all'utente.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Nome e Cognome</span>
              <p className="text-sm font-medium text-slate-800">{createdCredentials.fullName}</p>
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Email di Accesso</span>
              <p className="text-sm font-medium text-slate-800">{createdCredentials.email}</p>
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Ruolo Assegnato</span>
              <p className="text-sm font-bold text-garage-accent">{createdCredentials.role}</p>
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Password Provvisoria</span>
              <div className="mt-1 flex items-center justify-between rounded-xl border border-slate-300 bg-white px-3 py-2.5">
                <code className="font-mono text-base font-bold tracking-wider text-garage-primary">
                  {createdCredentials.temporaryPassword}
                </code>
                <button
                  type="button"
                  onClick={handleCopyPassword}
                  className="rounded-lg bg-garage-accent/10 px-2.5 py-1 text-xs font-bold text-garage-accent transition hover:bg-garage-accent/20"
                >
                  {copied ? "Copiata!" : "Copia"}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <strong>Attenzione:</strong> Questa password provvisoria viene visualizzata <strong>una sola volta</strong>.
            L'utente potrà modificarla dopo il primo accesso dalle impostazioni profilo.
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={isNewUserStep ? "Crea Account e Aggiungi al Gruppo" : `Aggiungi Membro - ${group.name}`}
      onClose={handleClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {isNewUserStep && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-800">
            L'email <strong>{email}</strong> non è ancora registrata su GarageSync. Inserisci nome e cognome: genereremo una <strong>password provvisoria</strong> da comunicargli.
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
            Indirizzo Email
          </label>
          <input
            type="email"
            required
            className={inputStyle}
            placeholder="mario.rossi@example.com"
            value={email}
            disabled={saving || isNewUserStep}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        {isNewUserStep && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Nome
              </label>
              <input
                type="text"
                required
                className={inputStyle}
                placeholder="Mario"
                value={firstName}
                disabled={saving}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Cognome
              </label>
              <input
                type="text"
                required
                className={inputStyle}
                placeholder="Rossi"
                value={lastName}
                disabled={saving}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
            Ruolo nel Gruppo
          </label>
          <select
            className={inputStyle}
            value={role}
            disabled={saving}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="MEMBER">MEMBER (Membro Standard - Gestione prenotazioni)</option>
            <option value="DRIVER">DRIVER (Autista - Sola visualizzazione turni assegnati)</option>
          </select>
          <p className="mt-1 text-[11px] text-slate-400">
            {role === "DRIVER"
              ? "L'autista vedrà esclusivamente i propri turni assegnati e non potrà creare o modificare prenotazioni."
              : "Il membro standard può creare prenotazioni e visualizzare il calendario del gruppo."}
          </p>
        </div>

        <div className="pt-2 flex flex-col gap-2 sm:flex-row sm:justify-end">
          {isNewUserStep && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setIsNewUserStep(false);
                setError("");
              }}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              Indietro
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
          >
            Annulla
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-garage-primary px-5 py-2.5 text-xs font-bold text-white transition hover:bg-garage-primaryHover disabled:opacity-50"
          >
            {saving
              ? "Elaborazione..."
              : isNewUserStep
              ? "Crea account e aggiungi"
              : "Aggiungi al gruppo"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
