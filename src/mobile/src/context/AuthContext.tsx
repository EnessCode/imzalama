import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { getCurrentUser, loginUser, registerUser } from '../api/auth';
import { setUnauthorizedListener } from '../api/client';
import {
  getStoredToken,
  removeStoredToken,
  setStoredToken,
} from '../api/tokenStorage';
import type { UserProfileDto } from '../types/api';

interface AuthContextValue {
  user: UserProfileDto | null;
  token: string | null;
  isBootstrapping: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateRemainingCredits: (remainingCredits: number) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileDto | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  const logout = useCallback(async () => {
    await removeStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedListener(logout);
    return () => {
      setUnauthorizedListener(null);
    };
  }, [logout]);

  useEffect(() => {
    let isMounted = true;

    async function bootstrapSession() {
      try {
        const storedToken = await getStoredToken();
        if (!storedToken) {
          return;
        }

        const profile = await getCurrentUser();
        if (isMounted) {
          setToken(storedToken);
          setUser(profile);
        }
      } catch {
        await removeStoredToken();
        if (isMounted) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsBootstrapping(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await loginUser({
      email: email.trim(),
      password,
    });
    await setStoredToken(response.token);
    setToken(response.token);
    setUser(response.user);
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const response = await registerUser({
      email: email.trim(),
      password,
    });
    await setStoredToken(response.token);
    setToken(response.token);
    setUser(response.user);
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await getCurrentUser();
    setUser(profile);
  }, []);

  const updateRemainingCredits = useCallback((remainingCredits: number) => {
    setUser((prev) =>
      prev
        ? {
            ...prev,
            remainingCredits,
          }
        : prev,
    );
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isBootstrapping,
      isAuthenticated: Boolean(user && token),
      login,
      register,
      logout,
      refreshProfile,
      updateRemainingCredits,
    }),
    [
      user,
      token,
      isBootstrapping,
      login,
      register,
      logout,
      refreshProfile,
      updateRemainingCredits,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
