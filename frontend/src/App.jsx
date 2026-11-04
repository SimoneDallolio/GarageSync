import { AuthProvider, useAuth } from "./context/AuthContext";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";

function AppContent() {
  const { user, loading, login } = useAuth();

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-garage-background text-sm text-slate-500">
        Caricamento…
      </main>
    );
  }

  return user ? <Dashboard /> : <Auth onAuthenticated={login} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
