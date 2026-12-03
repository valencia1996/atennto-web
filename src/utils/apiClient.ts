import type { BusinessRecord } from '../data/directory';

export interface ServerUser {
  id: string;
  role: string;
  name: string;
  email: string;
  phone: string;
  merchant_id: string | null;
  status: string;
  created_at: string;
}

// In-memory JWT token storage (never written to localStorage/sessionStorage)
let memoryAuthToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  memoryAuthToken = token && token.trim().length > 0 ? token.trim() : null;
}

export function getApiAuthToken(): string | null {
  return memoryAuthToken;
}

interface SafeJsonResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export async function parseSafeJsonResponse<T>(
  response: Response,
  fallbackError = 'El servidor no respondió en formato JSON válido.',
): Promise<SafeJsonResult<T>> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');

  if (!isJson) {
    return {
      ok: false,
      status: response.status,
      data: null,
      error: response.ok
        ? fallbackError
        : `El servidor no está disponible en este momento (HTTP ${response.status}). Verifica que el backend esté activo.`,
    };
  }

  try {
    const parsed = (await response.json()) as T & { error?: string };
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: parsed,
        error:
          (parsed && typeof parsed.error === 'string' && parsed.error) ||
          fallbackError,
      };
    }
    return { ok: true, status: response.status, data: parsed };
  } catch {
    return {
      ok: false,
      status: response.status,
      data: null,
      error: fallbackError,
    };
  }
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
): Promise<SafeJsonResult<T>> {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
    return await parseSafeJsonResponse<T>(response);
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error:
        'No fue posible conectar con el servidor de ATENNTO. Revisa tu conexión o intenta de nuevo.',
    };
  }
}

// ==================== AUTH API ====================

export async function apiBootstrapStatus(): Promise<{
  ok: boolean;
  initialized: boolean;
}> {
  const res = await apiRequest<{ ok: boolean; initialized: boolean }>(
    '/api/auth/bootstrap-status',
  );
  if (!res.ok || !res.data) {
    return { ok: false, initialized: false };
  }
  return { ok: true, initialized: Boolean(res.data.initialized) };
}

export async function apiBootstrapAdmin(payload: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ ok: boolean; token?: string; user?: ServerUser; error?: string }> {
  const res = await apiRequest<{
    ok: boolean;
    token?: string;
    user?: ServerUser;
    error?: string;
  }>('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.ok && res.data?.token) {
    setApiAuthToken(res.data.token);
  }
  return {
    ok: Boolean(res.ok && res.data?.ok),
    token: res.data?.token,
    user: res.data?.user,
    error: res.error || res.data?.error,
  };
}

export async function apiRegisterUser(payload: {
  role: string;
  name?: string;
  email?: string;
  phone?: string;
  password: string;
  merchant_id?: string | null;
}): Promise<{ ok: boolean; token?: string; user?: ServerUser; error?: string }> {
  const res = await apiRequest<{
    ok: boolean;
    token?: string;
    user?: ServerUser;
    error?: string;
  }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.ok && res.data?.token) {
    setApiAuthToken(res.data.token);
  }
  return {
    ok: Boolean(res.ok && res.data?.ok),
    token: res.data?.token,
    user: res.data?.user,
    error: res.error || res.data?.error,
  };
}

export async function apiLoginUser(payload: {
  identifier: string;
  password: string;
  role?: string;
}): Promise<{ ok: boolean; token?: string; user?: ServerUser; error?: string }> {
  const res = await apiRequest<{
    ok: boolean;
    token?: string;
    user?: ServerUser;
    error?: string;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.ok && res.data?.token) {
    setApiAuthToken(res.data.token);
  }
  return {
    ok: Boolean(res.ok && res.data?.ok),
    token: res.data?.token,
    user: res.data?.user,
    error: res.error || res.data?.error,
  };
}

export async function apiGetCurrentUser(): Promise<{
  ok: boolean;
  authenticated: boolean;
  user: ServerUser | null;
}> {
  const res = await apiRequest<{
    ok: boolean;
    authenticated: boolean;
    token?: string;
    user: ServerUser | null;
  }>('/api/auth/me');
  if (res.ok && res.data?.authenticated && res.data.token) {
    setApiAuthToken(res.data.token);
  }
  return {
    ok: res.ok,
    authenticated: Boolean(res.ok && res.data?.authenticated),
    user: res.data?.user ?? null,
  };
}

export async function apiLogoutUser(): Promise<void> {
  setApiAuthToken(null);
  await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

// ==================== MERCHANTS API ====================

export async function apiFetchMerchants(): Promise<{
  ok: boolean;
  merchants: BusinessRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    merchants: BusinessRecord[];
    total: number;
  }>('/api/merchants');
  if (!res.ok || !res.data || !Array.isArray(res.data.merchants)) {
    return { ok: false, merchants: [], error: res.error };
  }
  return { ok: true, merchants: res.data.merchants };
}

export async function apiCreateMerchant(
  merchant: BusinessRecord,
): Promise<{ ok: boolean; merchant?: BusinessRecord; error?: string }> {
  const res = await apiRequest<{ ok: boolean; merchant: BusinessRecord }>(
    '/api/merchants',
    {
      method: 'POST',
      body: JSON.stringify(merchant),
    },
  );
  return {
    ok: Boolean(res.ok && res.data?.ok),
    merchant: res.data?.merchant,
    error: res.error,
  };
}

export async function apiUpdateMerchant(
  merchant: BusinessRecord,
): Promise<{ ok: boolean; merchant?: BusinessRecord; error?: string }> {
  const res = await apiRequest<{ ok: boolean; merchant: BusinessRecord }>(
    `/api/merchants/${encodeURIComponent(merchant.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(merchant),
    },
  );
  return {
    ok: Boolean(res.ok && res.data?.ok),
    merchant: res.data?.merchant,
    error: res.error,
  };
}

export async function apiDeleteMerchant(
  merchantId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest<{ ok: boolean; deletedId: string }>(
    `/api/merchants/${encodeURIComponent(merchantId)}`,
    { method: 'DELETE' },
  );
  return { ok: Boolean(res.ok && res.data?.ok), error: res.error };
}

export async function apiImportMerchants(
  merchants: BusinessRecord[],
  mode: 'merge' | 'replace' = 'merge',
): Promise<{
  ok: boolean;
  imported?: number;
  updated?: number;
  total?: number;
  merchants?: BusinessRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    imported: number;
    updated: number;
    total: number;
    merchants: BusinessRecord[];
  }>('/api/merchants/import', {
    method: 'POST',
    body: JSON.stringify({ merchants, mode }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    imported: res.data?.imported,
    updated: res.data?.updated,
    total: res.data?.total,
    merchants: res.data?.merchants,
    error: res.error,
  };
}

export async function apiExportMerchants(): Promise<{
  ok: boolean;
  payload?: Record<string, unknown>;
  error?: string;
}> {
  const res = await apiRequest<Record<string, unknown>>('/api/merchants/export');
  return {
    ok: Boolean(res.ok && res.data),
    payload: res.data ?? undefined,
    error: res.error,
  };
}

// ==================== COCO AI API ====================

export async function apiAskCoco(
  message: string,
  history: Array<{ role: 'user' | 'model'; text: string }>,
): Promise<{ ok: boolean; reply?: string; mood?: unknown; error?: string }> {
  const res = await apiRequest<{
    reply?: string;
    mood?: unknown;
    error?: string;
  }>('/api/coco', {
    method: 'POST',
    body: JSON.stringify({ message, history }),
  });

  if (!res.ok || !res.data || typeof res.data.reply !== 'string' || !res.data.reply.trim()) {
    return {
      ok: false,
      error:
        res.error ||
        'COCO no pudo responder porque el servidor no devolvió una respuesta válida. Intenta nuevamente en unos segundos.',
    };
  }

  return {
    ok: true,
    reply: res.data.reply,
    mood: res.data.mood,
  };
}
