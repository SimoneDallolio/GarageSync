import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../services/api";

const AuthContext = createContext(null); // crea il contesto di autenticazione per condividere lo stato dell'user tra i componenti dell'applicazione

// AuthProvider è un componente che fornisce il contesto di autenticazione ai componenti figli. Gestisce lo stato dell'utente, il caricamento e le funzioni di login/logout.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);       //memorizza lo stato dell'utente autenticato, inizialmente null (nessun utente)
  const [loading, setLoading] = useState(true); //memorizza lo stato di caricamento dell'autenticazione, inizialmente true (in fase di caricamento)

  // Controlla lo stato della sessione iniziale tramite cookie HttpOnly
  // La funzione refreshUser invia la richiesta al backend. Se la richiesta ha successo, aggiorna lo stato dell'utente; in caso contrario, imposta l'utente su null.
  const refreshUser = useCallback(async () => {
    try {
      const response = await authApi.currentUser();
      setUser(response.data);
      return response.data;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  // Effettua il controllo dello stato dell'utente al montaggio del componente
  // useEffect effettua una chiamata all'API per ottenere l'utente corrente e aggiorna lo stato di conseguenza.
  useEffect(() => { 
    let isMounted = true;
    authApi
      .currentUser()
      .then((res) => {
        if (isMounted) setUser(res.data);
      })
      .catch(() => {
        if (isMounted) setUser(null);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Funzioni di login, logout e aggiornamento dell'utente
  const login = useCallback((userData) => {
    setUser(userData);
  }, []);
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }, []);

  // Funzione per aggiornare lo stato dell'utente con nuovi dati. Se l'utente è già presente, aggiorna le proprietà esistenti; altrimenti, imposta i nuovi dati come utente.
  const updateUser = useCallback((updatedData) => {
    setUser((prev) => (prev ? { ...prev, ...updatedData } : updatedData));
  }, []);

  const isCalendarConnected = Boolean(
    user?.is_calendar_connected ?? user?.has_google_calendar
  );
  const isGoogleConnected = isCalendarConnected;

  const value = {
    user,
    loading,
    isGoogleConnected,
    isCalendarConnected,
    login,
    logout,
    updateUser,
    refreshUser,
  };

  // Fornisce il contesto di autenticazione ai componenti figli. 
  // Il valore del contesto include lo stato dell'utente, lo stato di caricamento e le funzioni per gestire l'autenticazione.
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Custom hook per accedere al contesto di autenticazione. 
// Restituisce il valore del contesto, che include lo stato dell'utente, lo stato di caricamento e le funzioni per gestire l'autenticazione.
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve essere utilizzato all'interno di un AuthProvider");
  }
  return context;
}
