import { useEffect, useState } from "react";

import { useAuth } from "../context/AuthContext";
import { authApi } from "../services/api";

const inputStyle =
  "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
    </svg>
  );
}

export default function Profile() {
  const { user, updateUser, logout, isCalendarConnected, isGmailConnected, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Stati di caricamento per le singole integrazioni Google
  const [connectingCalendar, setConnectingCalendar] = useState(false);
  const [disconnectingCalendar, setDisconnectingCalendar] = useState(false);
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [disconnectingGmail, setDisconnectingGmail] = useState(false);

  useEffect(() => {
    if (user?.full_name) {
      setFullName(user.full_name);
    }
  }, [user?.full_name]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const oauthError = params.get("error");

    if (code) {
      window.history.replaceState({}, document.title, window.location.pathname);
      authApi
        .exchangeGoogleCode(code)
        .then(async () => {
          setMessage("Servizi Google collegati con successo!");
          await refreshUser();
        })
        .catch((err) => {
          setError(
            err.response?.data?.detail || "Errore durante il collegamento con Google."
          );
        });
    } else if (oauthError || params.get("google_calendar") === "error") {
      setError("Autorizzazione Google negata o annullata.");
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get("google_calendar") === "success") {
      setMessage("Servizi Google collegati con successo!");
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

  // Gestione Gmail API (Notifiche Email)
  const handleConnectGmail = async () => {
    setError("");
    setMessage("");
    setConnectingGmail(true);
    try {
      const res = await authApi.getGoogleConnectUrl("gmail");
      if (res.data?.authorization_url) {
        window.location.href = res.data.authorization_url;
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Impossibile avviare il collegamento con Gmail."
      );
    } finally {
      setConnectingGmail(false);
    }
  };

  const handleDisconnectGmail = async () => {
    if (
      !window.confirm(
        "Sei sicuro di voler scollegare Gmail? L'invio e la ricezione delle notifiche email per le prenotazioni verranno disattivati."
      )
    ) {
      return;
    }
    setError("");
    setMessage("");
    setDisconnectingGmail(true);
    try {
      await authApi.disconnectGoogleGmail();
      await refreshUser();
      setMessage("Notifiche Gmail scollegate con successo.");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Errore durante lo scollegamento di Gmail."
      );
    } finally {
      setDisconnectingGmail(false);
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
  const isGmConnected = Boolean(user?.is_gmail_connected ?? isGmailConnected);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-garage-primary">Profilo</h1>
        <p className="mt-1 text-sm text-slate-500">Gestisci i dati del tuo account e le integrazioni.</p>
      </header>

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

      <form className="space-y-6" onSubmit={saveProfile}>
        {/* 1. Dati Personali */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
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

          {/* Cambio Password */}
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

        {/* 3. Card Google Calendar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <svg className="h-5 w-5 text-garage-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3.5" y="5" width="17" height="15" rx="2" />
                  <path strokeLinecap="round" d="M7.5 3v4M16.5 3v4M3.5 10h17" />
                </svg>
                <h2 className="text-sm font-semibold text-garage-primary">
                  Google Calendar
                </h2>
              </div>
              {isCalConnected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Collegato
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                  Non collegato
                </span>
              )}
            </div>

            {isCalConnected ? (
              <div className="mt-3">
                <p className="text-xs text-slate-600">
                  Sincronizzazione automatica delle prenotazioni dei veicoli attiva.
                </p>
                <button
                  type="button"
                  disabled={disconnectingCalendar}
                  onClick={handleDisconnectCalendar}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                >
                  {disconnectingCalendar ? "Disconnessione…" : "Scollega Calendar"}
                </button>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-xs text-slate-500">
                  Collega Google Calendar per sincronizzare automaticamente i tuoi turni.
                </p>
                <button
                  type="button"
                  disabled={connectingCalendar}
                  onClick={handleConnectCalendar}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-garage-primary py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent disabled:opacity-60"
                >
                  <GoogleIcon />
                  <span>{connectingCalendar ? "Collegamento in corso…" : "Collega Google Calendar"}</span>
                </button>
              </div>
            )}
          </section>

          {/* 2. Card Notifiche Email (Gmail) */}
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <svg className="h-5 w-5 text-garage-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <h2 className="text-sm font-semibold text-garage-primary">
                  Notifiche Email (Gmail)
                </h2>
              </div>
              {isGmConnected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Collegato
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                  Non collegato
                </span>
              )}
            </div>

            {isGmConnected ? (
              <div className="mt-3">
                <p className="text-xs text-slate-600">
                  Invio automatico e ricezione notifiche per le prenotazioni del gruppo via Gmail.
                </p>
                <button
                  type="button"
                  disabled={disconnectingGmail}
                  onClick={handleDisconnectGmail}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                >
                  {disconnectingGmail ? "Disconnessione…" : "Scollega Gmail"}
                </button>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-xs text-slate-500">
                  Autorizza l'invio delle notifiche tramite il tuo account Gmail.
                </p>
                <button
                  type="button"
                  disabled={connectingGmail}
                  onClick={handleConnectGmail}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-garage-primary py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-garage-accent disabled:opacity-60"
                >
                  <GoogleIcon />
                  <span>{connectingGmail ? "Collegamento in corso…" : "Collega Gmail"}</span>
                </button>
              </div>
            )}
          </section>

        {/* 5. Salva Modifiche */}
        <button
          disabled={saving}
          className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white shadow-sm transition hover:bg-garage-accent disabled:opacity-60"
        >
          {saving ? "Salvataggio…" : "Salva Modifiche"}
        </button>
      </form>

      {/* 6. Esci dall'account */}
      <button
        type="button"
        onClick={logout}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100"
      >
        Esci dall'account
      </button>
    </div>
  );
}
