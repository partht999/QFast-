'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getApiUrl } from './api';
import { readApiError } from './read-api-error';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly body?: unknown) {
    super(message);
  }
}

let refreshing: Promise<string | null> | null = null;

/** One refresh at a time: parallel 401s share the same refresh request. */
async function refreshAccessToken(): Promise<string | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) return null;
      const response = await fetch(`${getApiUrl()}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) return null;
      const data = await response.json();
      if (data.accessToken) localStorage.setItem('accessToken', data.accessToken);
      if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);
      return (data.accessToken as string) || null;
    } catch {
      return null;
    } finally {
      setTimeout(() => {
        refreshing = null;
      }, 0);
    }
  })();
  return refreshing;
}

export function accessToken() {
  try {
    return localStorage.getItem('accessToken');
  } catch {
    return null;
  }
}

/**
 * Authenticated JSON request to the QFast API. Retries once after refreshing an
 * expired access token. Throws ApiError with the server's message on failure.
 */
export async function api<T = any>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const send = (token: string | null) =>
    fetch(`${getApiUrl()}/api/v1${path}`, {
      method: init.method || 'GET',
      signal: init.signal,
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  let response = await send(accessToken());
  if (response.status === 401) {
    const token = await refreshAccessToken();
    if (token) response = await send(token);
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) throw new ApiError(readApiError(data, `Request failed (${response.status})`), response.status, data);
  return data as T;
}

export function newKey() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export type Role = 'OWNER' | 'MANAGER' | 'CASHIER' | 'WAITER' | 'KITCHEN_STAFF' | 'SUPER_ADMIN';

export type Workspace = {
  id: string;
  name: string;
  slug: string;
  type: string;
  logoUrl?: string | null;
  currencyCode: string;
  timezone: string;
  address?: string | null;
  gstin?: string | null;
  myRole: Role;
  subscriptions?: Array<{ status: string; trialEndsAt?: string | null }>;
};

type WorkspaceState = {
  workspace: Workspace | null;
  workspaces: Workspace[];
  loading: boolean;
  error: string | null;
  unauthenticated: boolean;
  reload: () => Promise<void>;
  switchTo: (id: string) => void;
};

const WorkspaceContext = createContext<WorkspaceState | null>(null);
const STORAGE_KEY = 'qfast.workspace';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unauthenticated, setUnauthenticated] = useState(false);

  const reload = useCallback(async () => {
    if (!accessToken() && !(await refreshAccessToken())) {
      setUnauthenticated(true);
      setLoading(false);
      return;
    }
    try {
      const rows = await api<Workspace[]>('/business');
      setWorkspaces(Array.isArray(rows) ? rows : []);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setUnauthenticated(true);
      else setError(err instanceof Error ? err.message : 'Could not load your workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      setSelected(localStorage.getItem(STORAGE_KEY));
    } catch {}
    void reload();
  }, [reload]);

  const switchTo = useCallback((id: string) => {
    setSelected(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {}
  }, []);

  const value = useMemo<WorkspaceState>(() => {
    // Older dashboard pages still read the first business directly, so the
    // selection is pinned to it until every page uses this context. Switching
    // only some screens would let staff act on the wrong outlet.
    const workspace = workspaces[0] || null;
    void selected;
    return { workspace, workspaces, loading, error, unauthenticated, reload, switchTo };
  }, [workspaces, selected, loading, error, unauthenticated, reload, switchTo]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return context;
}

export const can = {
  takePayment: (role?: Role) => role === 'OWNER' || role === 'MANAGER' || role === 'CASHIER' || role === 'SUPER_ADMIN',
  discount: (role?: Role) => can.takePayment(role),
  refund: (role?: Role) => role === 'OWNER' || role === 'MANAGER' || role === 'SUPER_ADMIN',
  manage: (role?: Role) => role === 'OWNER' || role === 'MANAGER' || role === 'SUPER_ADMIN',
};
