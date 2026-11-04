import { useEffect, useState } from "react";

import { useAuth } from "../context/AuthContext";
import { authApi, usersApi } from "../services/api";

const inputStyle =
  "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

export default function Profile() {
  const { user, updateUser, logout } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [notifications, setNotifications] = useState(
    user?.email_notifications_enabled ?? true
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.full_name) {
      setFullName(user.full_name);
    }
    if (user?.email_notifications_enabled !== undefined) {
      setNotifications(user.email_notifications_enabled);
    }
  }, [user?.full_name, user?.email_notifications_enabled]);

  const handleToggleNotifications = async () => {
    const newValue = !notifications;
    setNotifications(newValue);
    setError("");
    setMessage("");
    try {
      const response = await usersApi.updatePreferences({
        email_notifications_enabled: newValue,
      });
      updateUser(response.data);
      setMessage(
        newValue
          ? "Notifiche email attivate per le prenotazioni del gruppo."
          : "Notifiche email per le prenotazioni del gruppo disattivate."
      );
    } catch (requestError) {
      setNotifications(!newValue); // rollback in caso di errore
      setError(
        requestError.response?.data?.detail ||
          "Impossibile aggiornare le preferenze di notifica."
      );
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
        email_notifications_enabled: notifications,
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

  return (
    <main className="min-h-screen bg-garage-background px-4 pb-24 pt-7">
      <div className="mx-auto w-full max-w-md">
        <h1 className="text-2xl font-bold text-garage-primary">Profilo</h1>
        <p className="mt-1 text-sm text-slate-500">Gestisci i dati del tuo account.</p>

        <form className="mt-6 space-y-5" onSubmit={saveProfile}>
          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          {message && (
            <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-garage-accent">
              {message}
            </p>
          )}

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <label className="block text-sm font-semibold text-slate-700">
              Nome completo
              <input
                className={inputStyle}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
              />
            </label>
            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Email
              <input
                className={`${inputStyle} bg-slate-50 text-slate-500`}
                value={user?.email || ""}
                readOnly
              />
            </label>
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <button
              type="button"
              className="flex w-full items-center justify-between text-left text-sm font-semibold text-garage-primary"
              onClick={() => setShowPasswordFields((value) => !value)}
            >
              Cambia password <span>{showPasswordFields ? "−" : "+"}</span>
            </button>
            {showPasswordFields && (
              <div className="mt-4 space-y-3">
                <input
                  className={inputStyle}
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="Nuova password"
                  minLength={8}
                />
                <input
                  className={inputStyle}
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Conferma nuova password"
                  minLength={8}
                />
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-garage-primary">Notifiche email</p>
                <p className="mt-1 text-xs text-slate-500">
                  Ricevi notifiche email per le prenotazioni del gruppo.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleNotifications}
                className={`relative h-7 w-12 rounded-full transition ${
                  notifications ? "bg-garage-accent" : "bg-slate-200"
                }`}
                aria-pressed={notifications}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${
                    notifications ? "left-6" : "left-1"
                  }`}
                />
              </button>
            </div>
          </section>

          <button
            disabled={saving}
            className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white transition hover:bg-garage-accent disabled:opacity-60"
          >
            {saving ? "Salvataggio…" : "Salva Modifiche"}
          </button>
        </form>

        <button
          type="button"
          onClick={logout}
          className="mt-7 w-full rounded-xl border border-red-200 bg-red-50 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100"
        >
          Esci dall'account
        </button>
      </div>
    </main>
  );
}
