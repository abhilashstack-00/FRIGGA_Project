import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setLoggedOutHandler, tokenStore } from '../api.js';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

// Holds the logged-in user and shares them with every component.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  // After a page refresh, use the saved token to find out who is logged in.
  const reload = useCallback(async () => {
    setLoadError('');
    setIsLoading(true);
    try {
      if (tokenStore.get()) setUser((await api.me()).user);
    } catch (error) {
      // A 401 has already logged the user out. Anything else is worth a retry.
      if (error.status !== 401) setLoadError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoggedOutHandler(logout);
    reload();
  }, [logout, reload]);

  function saveSession({ token, user: loggedInUser }) {
    tokenStore.set(token);
    setUser(loggedInUser);
  }

  const value = {
    user,
    isLoading,
    loadError,
    reload,
    logout,
    login: async (details) => saveSession(await api.login(details)),
    register: async (details) => saveSession(await api.register(details)),
    saveGithubUsername: async (username) => setUser((await api.saveGithubUsername(username)).user),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
