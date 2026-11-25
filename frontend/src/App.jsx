import { AuthProvider, useAuth } from "./context/AuthContext";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";

function AppContent() {
  const { user, loading, login } = useAuth();

  if (loading) { /** Mostra un messaggio di caricamento mentre l'utente viene autenticato */
    return (
      <main className="grid min-h-screen place-items-center bg-garage-background text-sm text-slate-500">
        Caricamento…
      </main>
    );
  }

  return user ? <Dashboard /> : <Auth onAuthenticated={login} />; /** se utente non autenticato mostra logIn, se no la dashboard */
}

export default function App() { /** CONTEXT PROVIDER: Avvolge il contenuto dell'applicazione con il provider di autenticazione */
  return ( /**AuthProvider: Fornisce l'accesso ai dati di autenticazione all'interno dell'applicazione
            * AppContent: Contiene la logica per determinare quale componente visualizzare in base allo stato di autenticazione dell'utente */
    <AuthProvider> 
      <AppContent /> 
    </AuthProvider>
  );
}
