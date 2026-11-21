import { useEffect, useState } from "react";

import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { authApi, usersApi } from "../services/api";

const inputStyle =
  "mt-1.5 h-11 min-h-[40px] w-full rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm outline-none transition focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
    </svg>
  );
}

export default function Profile() {
  const { user, updateUser, logout, isCalendarConnected, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [emailNotifications, setEmailNotifications] = useState(
    user?.email_notifications_enabled ?? true
  );
  const [updatingNotifications, setUpdatingNotifications] = useState(false);
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Stati di caricamento per integrazione Google Calendar
  const [connectingCalendar, setConnectingCalendar] = useState(false);
  const [disconnectingCalendar, setDisconnectingCalendar] = useState(false);

  // Stati per modale eliminazione account
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    if (user?.full_name) {
      setFullName(user.full_name);
    }
    if (user?.email_notifications_enabled !== undefined) {
      setEmailNotifications(user.email_notifications_enabled);
    }
  }, [user?.full_name, user?.email_notifications_enabled]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const oauthError = params.get("error");

    if (code) {
      window.history.replaceState({}, document.title, window.location.pathname);
      authApi
        .exchangeGoogleCode(code)
        .then(async () => {
          setMessage("Google Calendar collegato con successo!");
          await refreshUser();
        })
        .catch((err) => {
          setError(
            err.response?.data?.detail || "Errore durante il collegamento con Google Calendar."
          );
        });
    } else if (oauthError || params.get("google_calendar") === "error") {
      setError("Autorizzazione Google negata o annullata.");
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get("google_calendar") === "success") {
      setMessage("Google Calendar collegato con successo!");
      refreshUser();
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [refreshUser]);

  // Gestione Google Calendar
  const handleConnectCalendar = async () => {
    setError("");
    setMessage("");
    setConnectingCalendar(true);
    try {
      const res = await authApi.getGoogleConnectUrl("calendar");
      if (res.data?.authorization_url) {
        window.location.href = res.data.authorization_url;
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Impossibile avviare il collegamento con Google Calendar."
      );
    } finally {
      setConnectingCalendar(false);
    }
  };

  const handleDisconnectCalendar = async () => {
    if (
      !window.confirm(
        "Sei sicuro di voler scollegare Google Calendar? Le prenotazioni non verranno più sincronizzate sul tuo calendario."
      )
    ) {
      return;
    }
    setError("");
    setMessage("");
    setDisconnectingCalendar(true);
    try {
      await authApi.disconnectGoogleCalendar();
      await refreshUser();
      setMessage("Google Calendar scollegato con successo.");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Errore durante lo scollegamento di Google Calendar."
      );
    } finally {
      setDisconnectingCalendar(false);
    }
  };

  // Toggle Notifiche Email SMTP
  const handleToggleEmailNotifications = async (event) => {
    const nextVal = event.target.checked;
    setEmailNotifications(nextVal);
    setError("");
    setMessage("");
    setUpdatingNotifications(true);
    try {
      const res = await usersApi.updatePreferences({
        email_notifications_enabled: nextVal,
      });
      updateUser(res.data);
      setMessage(
        nextVal
          ? "Notifiche email per le prenotazioni del gruppo attivate."
          : "Notifiche email per le prenotazioni del gruppo disattivate."
      );
    } catch (err) {
      setEmailNotifications(!nextVal);
      setError(
        err.response?.data?.detail ||
          "Impossibile aggiornare le preferenze di notifica."
      );
    } finally {
      setUpdatingNotifications(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmationText.trim() !== "ELIMINA") {
      return;
    }
    setDeletingAccount(true);
    setDeleteError("");
    try {
      await usersApi.deleteAccount();
      setIsDeleteModalOpen(false);
      await logout();
      window.location.href = "/";
    } catch (err) {
      setDeleteError(
        err.response?.data?.detail ||
          "Si e' verificato un errore durante l'eliminazione dell'account. Riprova piu' tardi."
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (showPasswordFields && newPassword !== confirmPassword) {
      setError("Le due password non coincidono.");
      return;
    }

    setSaving(true);
    try {
      const response = await authApi.updateProfile({
        full_name: fullName,
        password: newPassword || undefined,
      });
      updateUser(response.data);
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordFields(false);
      setMessage("Modifiche salvate con successo.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail || "Non è stato possibile salvare le modifiche."
      );
    } finally {
      setSaving(false);
    }
  };

  const isCalConnected = Boolean(user?.is_calendar_connected ?? isCalendarConnected);

  return (
    <div className="w-full max-w-3xl space-y-6">
      <header>
        <h1 className="text-[26px] lg:text-[28px] font-bold tracking-[-0.02em] leading-tight text-[#0D0D0D]">Profilo</h1>
        <p className="mt-1 text-[13.5px] text-[#5F666D] leading-relaxed">Gestisci le impostazioni del tuo account, le notifiche e la sicurezza.</p>
      </header>

      {error && (
        <p className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p className="rounded-[10px] border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm text-garage-accent">
          {message}
        </p>
      )}

      {/* 1. SEZIONE DATI ACCOUNT */}
      <section>
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#5F666D]">
          Dati Account
        </h2>
        <form onSubmit={saveProfile} className="overflow-hidden rounded-[20px] border border-[#E2E5E7] bg-white shadow-xs">
          <div className="p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-700">
                Nome completo
                <input
                  className={inputStyle}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  required
                />
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                Email
                <input
                  className={`${inputStyle} bg-slate-50 text-slate-500`}
                  value={user?.email || ""}
                  readOnly
                />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end border-t border-[#E2E5E7] bg-slate-50/50 px-6 py-3.5">
            <button
              disabled={saving}
              type="submit"
              className="inline-flex h-[38px] items-center rounded-full bg-garage-primary px-5 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover disabled:opacity-60"
            >
              {saving ? "Salvataggio…" : "Salva Modifiche"}
            </button>
          </div>
        </form>
      </section>

      {/* 2. SEZIONE AUTORIZZAZIONI & INTEGRAZIONI */}
      <section>
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#5F666D]">
          Autorizzazioni & Integrazioni
        </h2>
        <div className="overflow-hidden rounded-[20px] border border-[#E2E5E7] bg-white shadow-xs divide-y divide-[#E2E5E7]">
          {/* Riga 1: Notifiche Email di Gruppo */}
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 pr-4">
              <div className="flex items-center gap-2">
                <svg className="h-5 w-5 text-garage-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <h3 className="text-[15px] font-semibold text-garage-primary">
                  Notifiche Email di Gruppo
                </h3>
                <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  emailNotifications ? "bg-[#E9F5F0] text-[#286B52]" : "bg-slate-100 text-slate-500"
                }`}>
                  {updatingNotifications ? "Salvataggio…" : emailNotifications ? "Attive" : "Disattivate"}
                </span>
              </div>
              <p className="text-[13px] text-[#5F666D] leading-relaxed">
                Ricevi un'email automatica ogni volta che un membro del tuo gruppo prenota un veicolo.
              </p>
            </div>

            <label className="relative inline-flex cursor-pointer items-center shrink-0">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={emailNotifications}
                disabled={updatingNotifications}
                onChange={handleToggleEmailNotifications}
              />
              <div className="peer h-6 w-11 rounded-full bg-slate-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-garage-accent peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none peer-disabled:opacity-50" />
            </label>
          </div>

          {/* Riga 2: Google Calendar */}
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 pr-4">
              <div className="flex items-center gap-2">
                <svg className="h-5 w-5 text-garage-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3.5" y="5" width="17" height="15" rx="2" />
                  <path strokeLinecap="round" d="M7.5 3v4M16.5 3v4M3.5 10h17" />
                </svg>
                <h3 className="text-[15px] font-semibold text-garage-primary">
                  Google Calendar
                </h3>
                {isCalConnected ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F5F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#286B52]">
                    <span className="h-1.5 w-1.5 rounded-full bg-garage-emerald" />
                    Collegato
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                    Non collegato
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[#5F666D] leading-relaxed">
                Sincronizza automaticamente i tuoi turni e le tue prenotazioni su Google Calendar.
              </p>
            </div>

            <div className="shrink-0">
              {isCalConnected ? (
                <button
                  type="button"
                  disabled={disconnectingCalendar}
                  onClick={handleDisconnectCalendar}
                  className="inline-flex h-[38px] items-center justify-center rounded-full border border-red-200 bg-red-50/60 px-4 text-[13px] font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                >
                  {disconnectingCalendar ? "Disconnessione…" : "Scollega Calendar"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={connectingCalendar}
                  onClick={handleConnectCalendar}
                  className="inline-flex h-[38px] items-center justify-center gap-2 rounded-full bg-garage-primary px-4 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover disabled:opacity-60"
                >
                  <GoogleIcon />
                  <span>{connectingCalendar ? "In corso…" : "Collega Calendar"}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. SEZIONE SICUREZZA & SESSIONE */}
      <section>
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#5F666D]">
          Sicurezza & Sessione
        </h2>
        <div className="overflow-hidden rounded-[20px] border border-[#E2E5E7] bg-white shadow-xs divide-y divide-[#E2E5E7]">
          {/* Riga 1: Accordion Cambia Password */}
          <div className="p-6">
            <button
              type="button"
              className="flex w-full items-center justify-between text-left"
              onClick={() => setShowPasswordFields((value) => !value)}
            >
              <div>
                <h3 className="text-[15px] font-semibold text-garage-primary">
                  Cambia Password
                </h3>
                <p className="mt-0.5 text-[13px] text-[#5F666D]">
                  Aggiorna la password usata per accedere a GarageSync.
                </p>
              </div>
              <span className="text-xl font-normal text-slate-400 pl-4">{showPasswordFields ? "−" : "+"}</span>
            </button>

            {showPasswordFields && (
              <form onSubmit={saveProfile} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    className={inputStyle}
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="Nuova password"
                    minLength={8}
                    required
                  />
                  <input
                    className={inputStyle}
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Conferma nuova password"
                    minLength={8}
                    required
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    disabled={saving}
                    type="submit"
                    className="inline-flex h-[38px] items-center rounded-full bg-garage-primary px-5 text-[13px] font-medium text-white shadow-xs transition hover:bg-garage-primaryHover disabled:opacity-60"
                  >
                    {saving ? "Salvataggio…" : "Aggiorna Password"}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Riga 2: Sessione Account */}
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-800">
                Sessione Account
              </h3>
              <p className="mt-0.5 text-[13px] text-[#5F666D]">
                Disconnetti il tuo account da questo dispositivo.
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="shrink-0 inline-flex h-[38px] items-center justify-center rounded-full border border-slate-200 bg-slate-50 px-4 text-[13px] font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Esci dall'account
            </button>
          </div>

          {/* Riga 3: Elimina Account */}
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-red-600">
                Elimina Account
              </h3>
              <p className="mt-0.5 text-[13px] text-[#5F666D]">
                Rimuovi definitivamente il tuo profilo e tutti i dati associati. Questa azione è irreversibile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmationText("");
                setDeleteError("");
                setIsDeleteModalOpen(true);
              }}
              className="shrink-0 inline-flex h-[38px] items-center justify-center rounded-full border border-red-200 bg-red-50/60 px-4 text-[13px] font-medium text-red-700 transition hover:bg-red-100"
            >
              Elimina account
            </button>
          </div>
        </div>
      </section>

      {/* Modale di conferma eliminazione account */}
      {isDeleteModalOpen && (
        <Modal
          title="Eliminazione definitiva account"
          onClose={() => {
            if (!deletingAccount) {
              setIsDeleteModalOpen(false);
              setDeleteError("");
              setDeleteConfirmationText("");
            }
          }}
          maxWidth="max-w-lg"
          footer={
            <div className="flex w-full items-center justify-end gap-3">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setDeleteError("");
                  setDeleteConfirmationText("");
                }}
                className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={deletingAccount || deleteConfirmationText.trim() !== "ELIMINA"}
                onClick={handleDeleteAccount}
                className="inline-flex h-9 items-center justify-center rounded-xl bg-red-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deletingAccount ? "Eliminazione in corso…" : "Sì, elimina definitivamente"}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50/50 p-4">
              <h4 className="text-sm font-semibold text-red-900">
                Attenzione: azione irreversibile
              </h4>
              <p className="mt-1 text-xs text-red-700">
                L'eliminazione dell'account rimuovera' il tuo profilo, l'accesso ai gruppi, i tuoi veicoli personali e tutte le prenotazioni collegate. Non sara' possibile recuperare queste informazioni in seguito.
              </p>
            </div>

            {deleteError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                {deleteError}
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Per confermare l'eliminazione, digita <span className="font-bold text-slate-900">ELIMINA</span> nel campo sottostante:
              </label>
              <input
                type="text"
                disabled={deletingAccount}
                value={deleteConfirmationText}
                onChange={(e) => setDeleteConfirmationText(e.target.value)}
                placeholder="ELIMINA"
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium tracking-wide text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-500/20 disabled:bg-slate-50"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
