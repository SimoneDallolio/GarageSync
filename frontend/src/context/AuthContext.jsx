import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Controlla lo stato della sessione iniziale tramite cookie HttpOnly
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

  const updateUser = useCallback((updatedData) => {
    setUser((prev) => (prev ? { ...prev, ...updatedData } : updatedData));
  }, []);

  const isCalendarConnected = Boolean(
    user?.is_calendar_connected ?? (user?.is_google_connected || user?.has_google_calendar)
  );
  const isGmailConnected = Boolean(user?.is_gmail_connected);
  const isGoogleConnected = Boolean(
    user?.is_google_connected || user?.has_google_calendar || isCalendarConnected || isGmailConnected
  );

  const value = {
    user,
    loading,
    isGoogleConnected,
    isCalendarConnected,
    isGmailConnected,
    login,
    logout,
    updateUser,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve essere utilizzato all'interno di un AuthProvider");
  }
  return context;
}
