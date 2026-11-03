import { useEffect, useState } from "react";

import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import { authApi } from "./services/api";

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  // Il JWT è in un cookie HttpOnly: chiediamo al backend l'utente corrente
  // per mantenere la sessione dopo il refresh della pagina.
  useEffect(() => {
    authApi.currentUser().then(({ data }) => setUser(data)).catch(() => null).finally(() => setCheckingSession(false));
  }, []);

  if (checkingSession) return <main className="grid min-h-screen place-items-center bg-garage-background text-sm text-slate-500">Caricamento…</main>;

  return user ? <Dashboard user={user} onLogout={() => setUser(null)} /> : <Auth onAuthenticated={setUser} />;
}
