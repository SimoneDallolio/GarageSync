import { useEffect, useState } from "react";

import { authApi } from "../services/api";

const inputStyle = "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-garage-accent focus:ring-2 focus:ring-garage-accent/15";

export default function Profile({ user: initialUser, onUserChange, onLogout }) {
  const [user, setUser] = useState(initialUser);
  const [fullName, setFullName] = useState(initialUser.full_name);
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [notifications, setNotifications] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Rilettura del profilo: è utile se l'app rimane aperta a lungo con il cookie attivo.
  useEffect(() => { authApi.currentUser().then(({ data }) => { setUser(data); setFullName(data.full_name); }).catch(() => null); }, []);

  const saveProfile = async (event) => {
    event.preventDefault(); setError(""); setMessage("");
    if (showPasswordFields && newPassword !== confirmPassword) { setError("Le due password non coincidono."); return; }
    setSaving(true);
    try {
      // La UI è pronta per PATCH /auth/me; la rotta di persistenza dovrà essere aggiunta al backend.
      await authApi.updateProfile({ full_name: fullName, password: newPassword || undefined });
      const { data } = await authApi.currentUser();
      setUser(data); onUserChange(data); setNewPassword(""); setConfirmPassword(""); setMessage("Modifiche salvate.");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Salvataggio non disponibile: l'API profilo non è ancora presente nel backend.");
    } finally { setSaving(false); }
  };

  const logout = async () => { await authApi.logout(); onLogout(); };

  return <main className="min-h-screen bg-garage-background px-4 pb-24 pt-7"><div className="mx-auto w-full max-w-md"><h1 className="text-2xl font-bold text-garage-primary">Profilo</h1><p className="mt-1 text-sm text-slate-500">Gestisci i dati del tuo account.</p><form className="mt-6 space-y-5" onSubmit={saveProfile}>{error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}{message && <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-garage-accent">{message}</p>}<section className="rounded-2xl bg-white p-5 shadow-sm"><label className="block text-sm font-semibold text-slate-700">Nome completo<input className={inputStyle} value={fullName} onChange={(event) => setFullName(event.target.value)} required /></label><label className="mt-4 block text-sm font-semibold text-slate-700">Email<input className={`${inputStyle} bg-slate-50 text-slate-500`} value={user.email} readOnly /></label></section><section className="rounded-2xl bg-white p-5 shadow-sm"><button type="button" className="flex w-full items-center justify-between text-left text-sm font-semibold text-garage-primary" onClick={() => setShowPasswordFields((value) => !value)}>Cambia password <span>{showPasswordFields ? "−" : "+"}</span></button>{showPasswordFields && <div className="mt-4 space-y-3"><input className={inputStyle} type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Nuova password" minLength="8" /><input className={inputStyle} type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Conferma nuova password" minLength="8" /></div>}</section><section className="rounded-2xl bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-4"><div><p className="text-sm font-semibold text-garage-primary">Notifiche email</p><p className="mt-1 text-xs text-slate-500">Ricevi aggiornamenti sulle prenotazioni.</p></div><button type="button" onClick={() => setNotifications((value) => !value)} className={`relative h-7 w-12 rounded-full transition ${notifications ? "bg-garage-accent" : "bg-slate-200"}`} aria-pressed={notifications}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${notifications ? "left-6" : "left-1"}`} /></button></div></section><button disabled={saving} className="w-full rounded-xl bg-garage-primary py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? "Salvataggio…" : "Salva Modifiche"}</button></form><button type="button" onClick={logout} className="mt-7 w-full rounded-xl border border-red-200 bg-red-50 py-3 text-sm font-bold text-red-700">Esci dall'account</button></div></main>;
}
