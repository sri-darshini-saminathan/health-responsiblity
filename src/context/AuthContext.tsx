import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser, RecoveryWorkspaceData, UserRole } from '../types/rehab';
import { getLocalDateKey } from '../utils/scheduleReminders';

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  workspace: RecoveryWorkspaceData | null;
  selectedPatientId: string | null;
  loading: boolean;
  error: string | null;
  setSelectedPatientId: (id: string | null) => void;
  login: (email: string, password: string) => Promise<AuthUser>;
  demoLogin: (role: UserRole) => Promise<AuthUser>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: UserRole;
    age?: number;
    phone?: string;
    preferredLanguage?: 'en' | 'ta';
    specialty?: string;
    relationship?: string;
  }) => Promise<{ user: AuthUser; verificationCodePreview?: string }>;
  verifyEmail: (code: string) => Promise<void>;
  logout: () => void;
  refreshWorkspace: (overridePatientId?: string | null) => Promise<void>;
  apiFetch: <T>(url: string, init?: RequestInit) => Promise<T>;
  fetchAuthorizedBlobUrl: (url: string) => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Keep bearer token strictly in React memory (no localStorage/sessionStorage token storage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspace, setWorkspace] = useState<RecoveryWorkspaceData | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apiFetch = useCallback(
    async <T,>(url: string, init: RequestInit = {}, overrideToken?: string): Promise<T> => {
      const activeToken = overrideToken ?? token;
      const headers = new Headers(init.headers);
      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...init, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  const fetchAuthorizedBlobUrl = useCallback(
    async (url: string): Promise<string> => {
      const headers = new Headers();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error('Unable to load protected document preview.');
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },
    [token]
  );

  const loadWorkspaceWithToken = useCallback(
    async (activeToken: string, patientIdOverride?: string | null) => {
      const pid = patientIdOverride !== undefined ? patientIdOverride : selectedPatientId;
      const params = new URLSearchParams();
      params.set('localDate', getLocalDateKey());
      if (pid) params.set('patientId', pid);
      const data = await apiFetch<RecoveryWorkspaceData>(
        `/api/workspace?${params.toString()}`,
        {},
        activeToken
      );
      setWorkspace(data);
      if (!pid && data.patientProfile) {
        setSelectedPatientId(data.patientProfile.id);
      }
    },
    [apiFetch, selectedPatientId]
  );

  const refreshWorkspace = useCallback(
    async (overridePatientId?: string | null) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        await loadWorkspaceWithToken(token, overridePatientId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to refresh workspace.');
      } finally {
        setLoading(false);
      }
    },
    [token, loadWorkspaceWithToken]
  );

  useEffect(() => {
    if (token && selectedPatientId) {
      refreshWorkspace(selectedPatientId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPatientId]);

  const login = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setToken(res.token);
        setUser(res.user);
        setSelectedPatientId(null);
        await loadWorkspaceWithToken(res.token, null);
        return res.user;
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, loadWorkspaceWithToken]
  );

  const demoLogin = useCallback(
    async (role: UserRole) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/demo-login', {
          method: 'POST',
          body: JSON.stringify({ role }),
        });
        setToken(res.token);
        setUser(res.user);
        setSelectedPatientId(null);
        await loadWorkspaceWithToken(res.token, null);
        return res.user;
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, loadWorkspaceWithToken]
  );

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      role: UserRole;
      age?: number;
      phone?: string;
      preferredLanguage?: 'en' | 'ta';
      specialty?: string;
      relationship?: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<{ token: string; user: AuthUser; verificationCodePreview?: string }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        setToken(res.token);
        setUser(res.user);
        setSelectedPatientId(null);
        await loadWorkspaceWithToken(res.token, null);
        return { user: res.user, verificationCodePreview: res.verificationCodePreview };
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, loadWorkspaceWithToken]
  );

  const verifyEmail = useCallback(
    async (code: string) => {
      if (!token) return;
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setUser(res.user);
    },
    [apiFetch, token]
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setWorkspace(null);
    setSelectedPatientId(null);
    setError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        workspace,
        selectedPatientId,
        loading,
        error,
        setSelectedPatientId,
        login,
        demoLogin,
        register,
        verifyEmail,
        logout,
        refreshWorkspace,
        apiFetch,
        fetchAuthorizedBlobUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
