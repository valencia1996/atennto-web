import type {
  AppointmentRecord,
  BusinessRecord,
  CourierRecord,
} from '../data/directory';
import type { SiteMediaSettings } from './siteSettings';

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
    const statusError =
      response.status === 413
        ? 'El tamaño de las imágenes o archivos supera el límite permitido por el servidor (8 MB). Comprime o reduce el tamaño de las fotos e intenta de nuevo.'
        : `El servidor no está disponible en este momento (HTTP ${response.status}). Verifica que el backend esté activo.`;
    return {
      ok: false,
      status: response.status,
      data: null,
      error: response.ok ? fallbackError : statusError,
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
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<SafeJsonResult<T>> {
  const { timeoutMs, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers || {});
  headers.set('Accept', 'application/json');
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (fetchOptions.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const controller =
    typeof timeoutMs === 'number' && timeoutMs > 0 && !fetchOptions.signal
      ? new AbortController()
      : null;
  let timerId: number | undefined;
  if (controller && typeof window !== 'undefined') {
    timerId = window.setTimeout(() => controller.abort(), timeoutMs);
  }

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: 'include',
      ...(controller ? { signal: controller.signal } : {}),
    });
    return await parseSafeJsonResponse<T>(response);
  } catch (err) {
    const isTimeout =
      Boolean(controller?.signal.aborted) ||
      (err instanceof DOMException && err.name === 'AbortError');
    return {
      ok: false,
      status: 0,
      data: null,
      error: isTimeout
        ? 'La señal está lenta y la solicitud tardó demasiado. Intenta de nuevo en unos segundos.'
        : 'No fue posible conectar con el servidor de ATENNTO. Revisa tu conexión o intenta de nuevo.',
    };
  } finally {
    if (timerId !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
    }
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
  accepted?: boolean;
  legalConsentAccepted?: boolean;
  consent_type?: 'buyer_lead' | 'merchant_kyb' | 'courier_kyb_biometric_gps';
  policy_version?: string;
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
  options?: { accepted?: boolean; policyVersion?: string },
): Promise<{ ok: boolean; merchant?: BusinessRecord; error?: string }> {
  const bodyPayload =
    options?.accepted !== undefined
      ? {
          merchant,
          accepted: options.accepted,
          policy_version: options.policyVersion || '2026-01',
        }
      : merchant;
  const res = await apiRequest<{ ok: boolean; merchant: BusinessRecord }>(
    '/api/merchants',
    {
      method: 'POST',
      body: JSON.stringify(bodyPayload),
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
): Promise<{
  ok: boolean;
  merchant?: BusinessRecord;
  conflict?: boolean;
  currentVersion?: number;
  currentMerchant?: BusinessRecord;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    merchant?: BusinessRecord;
    conflict?: boolean;
    currentVersion?: number;
    currentMerchant?: BusinessRecord;
    error?: string;
  }>(
    `/api/merchants/${encodeURIComponent(merchant.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(merchant),
    },
  );
  return {
    ok: Boolean(res.ok && res.data?.ok),
    merchant: res.data?.merchant,
    conflict: Boolean(res.status === 409 || res.data?.conflict),
    currentVersion: res.data?.currentVersion,
    currentMerchant: res.data?.currentMerchant,
    error: res.error || res.data?.error,
  };
}

export async function apiBatchUpdateMerchants(
  updates: Array<{
    id: string;
    version?: number;
    patch: Partial<BusinessRecord>;
  }>,
  action?: string,
): Promise<{
  ok: boolean;
  updatedCount?: number;
  merchants?: BusinessRecord[];
  conflict?: boolean;
  conflictId?: string;
  currentVersion?: number;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    updatedCount?: number;
    merchants?: BusinessRecord[];
    conflict?: boolean;
    conflictId?: string;
    currentVersion?: number;
    error?: string;
  }>('/api/merchants/batch-update', {
    method: 'POST',
    body: JSON.stringify({ updates, action }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    updatedCount: res.data?.updatedCount,
    merchants: res.data?.merchants,
    conflict: Boolean(res.status === 409 || res.data?.conflict),
    conflictId: res.data?.conflictId,
    currentVersion: res.data?.currentVersion,
    error: res.error || res.data?.error,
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
  confirmReplace = false,
): Promise<{
  ok: boolean;
  imported?: number;
  updated?: number;
  archived?: number;
  total?: number;
  merchants?: BusinessRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    imported: number;
    updated: number;
    archived?: number;
    total: number;
    merchants: BusinessRecord[];
    error?: string;
  }>('/api/merchants/import', {
    method: 'POST',
    body: JSON.stringify({ merchants, mode, confirmReplace }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    imported: res.data?.imported,
    updated: res.data?.updated,
    archived: res.data?.archived,
    total: res.data?.total,
    merchants: res.data?.merchants,
    error: res.error || res.data?.error,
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
    timeoutMs: 25_000,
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

export async function apiAskCocoAdvisor(payload: {
  message: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  businessContext: Record<string, unknown>;
}): Promise<{ ok: boolean; reply?: string; mood?: unknown; error?: string }> {
  const res = await apiRequest<{
    reply?: string;
    mood?: unknown;
    error?: string;
  }>('/api/coco/advisor', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 25_000,
  });

  if (!res.ok || !res.data || typeof res.data.reply !== 'string' || !res.data.reply.trim()) {
    return {
      ok: false,
      error:
        res.error ||
        'COCO Asesor no pudo responder en este momento. Verifica tu sesión e intenta nuevamente.',
    };
  }

  return {
    ok: true,
    reply: res.data.reply,
    mood: res.data.mood,
  };
}

// ==================== ORDERS & WOMPI INTEGRITY API ====================

export interface ServerOrderItem {
  merchantId: string;
  merchantName: string;
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface ServerOrderMerchantSplit {
  id: number;
  order_id: number;
  order_reference: string;
  business_id: string;
  merchant_name: string;
  items: ServerOrderItem[];
  subtotal: number;
  status: string;
  payment_status: string;
  created_at: string;
  updated_at: string;
}

export interface ServerOrderRecord {
  id: number;
  reference: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  zone: string;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  items: ServerOrderItem[];
  merchant_splits?: ServerOrderMerchantSplit[];
  subtotal: number;
  delivery_fee: number;
  service_fee: number;
  total: number;
  payment_method: 'efectivo' | 'transferencia' | 'wompi';
  status: 'pendiente_despacho' | 'en_camino' | 'entregado' | 'cancelado';
  route_stage?: string | null;
  payment_status: string;
  otp_pin?: string;
  wompi_transaction_id?: string | null;
  cash_collected?: number | null;
  business_id?: string | null;
  buyer_id?: string | null;
  courier_id?: string | null;
  courier_name?: string | null;
  created_at: string;
}

export async function apiCreateOrder(payload: {
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  zone: string;
  zones?: string[];
  packageTier?: string;
  deliveryLat?: number;
  deliveryLng?: number;
  payment_method: 'efectivo' | 'transferencia' | 'wompi';
  idempotency_key?: string;
  items: Array<{ merchantId: string; productId: string; quantity: number }>;
}): Promise<{
  ok: boolean;
  order?: ServerOrderRecord;
  wompiIntegritySignature?: string | null;
  idempotentReplay?: boolean;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    order?: ServerOrderRecord;
    wompiIntegritySignature?: string | null;
    idempotentReplay?: boolean;
    error?: string;
  }>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return {
    ok: Boolean(res.ok && res.data?.ok && res.data?.order),
    order: res.data?.order,
    wompiIntegritySignature: res.data?.wompiIntegritySignature ?? null,
    idempotentReplay: Boolean(res.data?.idempotentReplay),
    error: res.error || res.data?.error,
  };
}

export async function apiFetchOrders(): Promise<{
  ok: boolean;
  orders: ServerOrderRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    orders: ServerOrderRecord[];
    error?: string;
  }>('/api/orders');
  if (!res.ok || !res.data || !Array.isArray(res.data.orders)) {
    return { ok: false, orders: [], error: res.error };
  }
  return { ok: true, orders: res.data.orders };
}

export async function apiConfirmOrderDelivery(
  reference: string,
  payload: { otp_pin: string; cash_collected?: number },
): Promise<{
  ok: boolean;
  order?: ServerOrderRecord;
  error?: string;
  networkError?: boolean;
}> {
  const res = await apiRequest<{
    ok: boolean;
    order?: ServerOrderRecord;
    error?: string;
  }>(`/api/orders/${encodeURIComponent(reference)}/confirm-delivery`, {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 15_000,
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    order: res.data?.order,
    error: res.error || res.data?.error,
    networkError: res.status === 0,
  };
}

export async function apiAssignOrderCourier(
  reference: string,
  payload?: { courier_id?: string; courier_name?: string },
): Promise<{
  ok: boolean;
  order?: ServerOrderRecord;
  conflict?: boolean;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    order?: ServerOrderRecord;
    error?: string;
  }>(`/api/orders/${encodeURIComponent(reference)}/assign-courier`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    order: res.data?.order,
    conflict: res.status === 409,
    error: res.error || res.data?.error,
  };
}

export async function apiUpdateOrderStatus(
  reference: string,
  payload: {
    status?: 'pendiente_despacho' | 'en_camino' | 'entregado' | 'cancelado';
    route_stage?: string;
    payment_status?: string;
  },
): Promise<{
  ok: boolean;
  order?: ServerOrderRecord;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    order?: ServerOrderRecord;
    error?: string;
  }>(`/api/orders/${encodeURIComponent(reference)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    order: res.data?.order,
    error: res.error || res.data?.error,
  };
}

// ==================== COURIERS, WALLET & APPOINTMENTS API ====================

export async function apiFetchCouriers(): Promise<{
  ok: boolean;
  couriers: CourierRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    couriers?: CourierRecord[];
    error?: string;
  }>('/api/couriers');
  if (!res.ok || !res.data || !Array.isArray(res.data.couriers)) {
    return { ok: false, couriers: [], error: res.error || res.data?.error };
  }
  return { ok: true, couriers: res.data.couriers };
}

export async function apiCreateCourier(
  courier: Partial<CourierRecord> & { nombre: string },
): Promise<{ ok: boolean; courier?: CourierRecord; error?: string }> {
  const res = await apiRequest<{
    ok: boolean;
    courier?: CourierRecord;
    error?: string;
  }>('/api/couriers', {
    method: 'POST',
    body: JSON.stringify(courier),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    courier: res.data?.courier,
    error: res.error || res.data?.error,
  };
}

export async function apiUpdateCourier(
  courierId: string,
  patch: Partial<CourierRecord>,
): Promise<{ ok: boolean; courier?: CourierRecord; error?: string }> {
  const res = await apiRequest<{
    ok: boolean;
    courier?: CourierRecord;
    error?: string;
  }>(`/api/couriers/${encodeURIComponent(courierId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    courier: res.data?.courier,
    error: res.error || res.data?.error,
  };
}

export type ServerCourierRadarStatus =
  | 'en_linea'
  | 'sin_senal_reciente'
  | 'desconectado';

export interface ServerCourierRadarEntry {
  id: string;
  nombre: string;
  telefono: string;
  transportMode: string;
  placa?: string;
  status: string;
  inService: boolean;
  lat: number | null;
  lng: number | null;
  gpsAccuracy: number | null;
  lastReportedAtMs: number | null;
  lastReportedIso: string | null;
  lastReportedColombia: string | null;
  minutesSinceReport: number | null;
  radarStatus: ServerCourierRadarStatus;
  gpsHistory: Array<{
    id: string;
    lat: number;
    lng: number;
    gpsUpdatedAt: number;
    accuracy?: number;
    orderCode?: string;
    stage?: string;
    source?: string;
  }>;
}

export async function apiPostCourierLocation(payload: {
  lat: number;
  lng: number;
  accuracy?: number;
  orderCode?: string;
  stage?: string;
  source?: 'gps' | 'manual';
}): Promise<{
  ok: boolean;
  recordedAtMs?: number;
  recordedAtColombia?: string | null;
  status?: number;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    recordedAtMs?: number;
    recordedAtColombia?: string | null;
    error?: string;
  }>('/api/couriers/location', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    recordedAtMs: res.data?.recordedAtMs,
    recordedAtColombia: res.data?.recordedAtColombia,
    status: res.status,
    error: res.error || res.data?.error,
  };
}

export async function apiFetchAdminCourierRadar(): Promise<{
  ok: boolean;
  generatedAtMs?: number;
  generatedAtColombia?: string | null;
  couriers: ServerCourierRadarEntry[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    generatedAtMs?: number;
    generatedAtColombia?: string | null;
    couriers?: ServerCourierRadarEntry[];
    error?: string;
  }>('/api/admin/couriers/radar');
  if (!res.ok || !res.data?.ok || !Array.isArray(res.data.couriers)) {
    return {
      ok: false,
      couriers: [],
      error: res.error || res.data?.error,
    };
  }
  return {
    ok: true,
    generatedAtMs: res.data.generatedAtMs,
    generatedAtColombia: res.data.generatedAtColombia,
    couriers: res.data.couriers,
  };
}

export interface ServerWalletTransaction {
  id: string;
  courierId: string;
  reference: string;
  type: string;
  amountCop: number;
  wompiTransactionId?: string | null;
  createdAt: string;
}

export interface ServerWalletBalanceSummary {
  courierId: string;
  balanceCop: number;
  updatedAt?: string | null;
}

export async function apiFetchWallet(): Promise<{
  ok: boolean;
  balanceCop?: number;
  wallets: ServerWalletBalanceSummary[];
  transactions: ServerWalletTransaction[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    balanceCop?: number;
    wallets?: ServerWalletBalanceSummary[];
    transactions?: ServerWalletTransaction[];
    error?: string;
  }>('/api/wallet');
  if (!res.ok || !res.data?.ok) {
    return {
      ok: false,
      wallets: [],
      transactions: [],
      error: res.error || res.data?.error,
    };
  }
  return {
    ok: true,
    balanceCop: res.data.balanceCop,
    wallets: Array.isArray(res.data.wallets) ? res.data.wallets : [],
    transactions: Array.isArray(res.data.transactions) ? res.data.transactions : [],
  };
}

export async function apiFetchCourierWallet(courierId: string): Promise<{
  ok: boolean;
  balanceCop: number;
  transactions: ServerWalletTransaction[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    balanceCop?: number;
    transactions?: ServerWalletTransaction[];
    error?: string;
  }>(`/api/couriers/${encodeURIComponent(courierId)}/wallet`);
  if (!res.ok || !res.data?.ok) {
    return {
      ok: false,
      balanceCop: 0,
      transactions: [],
      error: res.error || res.data?.error,
    };
  }
  return {
    ok: true,
    balanceCop: Number(res.data.balanceCop || 0),
    transactions: Array.isArray(res.data.transactions) ? res.data.transactions : [],
  };
}

export async function apiCreateWalletTransaction(payload: {
  courierId?: string;
  type: string;
  amountCop: number;
  reference?: string;
}): Promise<{
  ok: boolean;
  balanceCop?: number;
  reference?: string;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    balanceCop?: number;
    reference?: string;
    error?: string;
  }>('/api/wallet/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    balanceCop: res.data?.balanceCop,
    reference: res.data?.reference,
    error: res.error || res.data?.error,
  };
}

export async function apiFetchAppointments(): Promise<{
  ok: boolean;
  appointments: AppointmentRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    appointments?: AppointmentRecord[];
    error?: string;
  }>('/api/appointments');
  if (!res.ok || !res.data || !Array.isArray(res.data.appointments)) {
    return { ok: false, appointments: [], error: res.error || res.data?.error };
  }
  return { ok: true, appointments: res.data.appointments };
}

export async function apiCreateAppointment(
  payload: Partial<AppointmentRecord>,
): Promise<{
  ok: boolean;
  appointment?: AppointmentRecord;
  conflict?: boolean;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    appointment?: AppointmentRecord;
    error?: string;
  }>('/api/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    appointment: res.data?.appointment,
    conflict: res.status === 409,
    error: res.error || res.data?.error,
  };
}

export async function apiUpdateAppointment(
  appointmentId: string,
  patch: {
    status: AppointmentRecord['status'];
    date?: string;
    startTime?: string;
    endTime?: string;
    merchantNotes?: string;
  },
): Promise<{
  ok: boolean;
  appointment?: AppointmentRecord;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    appointment?: AppointmentRecord;
    error?: string;
  }>(`/api/appointments/${encodeURIComponent(appointmentId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    appointment: res.data?.appointment,
    error: res.error || res.data?.error,
  };
}

export interface AdminLegalConsentRecord {
  id: number;
  user_id: string;
  role: string;
  consent_type: string;
  accepted: number;
  policy_version: string;
  ip_address: string;
  user_agent: string;
  created_at_utc: string;
}

export async function apiFetchAdminPqrs(): Promise<{
  ok: boolean;
  tickets: PqrsTicketResponse[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    tickets?: PqrsTicketResponse[];
    error?: string;
  }>('/api/admin/pqrs');
  if (!res.ok || !res.data || !Array.isArray(res.data.tickets)) {
    return { ok: false, tickets: [], error: res.error || res.data?.error };
  }
  return { ok: true, tickets: res.data.tickets };
}

export type PqrsAdminUpdateStatus = 'en_tramite' | 'resuelto' | 'cerrado';

export async function apiUpdateAdminPqrs(
  ticketId: number | string,
  payload: {
    status: PqrsAdminUpdateStatus;
    admin_response: string;
  },
): Promise<{
  ok: boolean;
  status: number;
  ticket?: PqrsTicketResponse;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    ticket?: PqrsTicketResponse;
    error?: string;
  }>(`/api/admin/pqrs/${encodeURIComponent(String(ticketId))}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.status === 200 && res.data?.ok && res.data?.ticket),
    status: res.status,
    ticket: res.data?.ticket,
    error: res.error || res.data?.error,
  };
}

export async function apiFetchAdminLegalConsents(): Promise<{
  ok: boolean;
  consents: AdminLegalConsentRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    consents?: AdminLegalConsentRecord[];
    error?: string;
  }>('/api/admin/legal-consents');
  if (!res.ok || !res.data || !Array.isArray(res.data.consents)) {
    return { ok: false, consents: [], error: res.error || res.data?.error };
  }
  return { ok: true, consents: res.data.consents };
}

export async function apiGetWompiSignature(reference: string): Promise<{
  ok: boolean;
  integrity?: string | null;
  amountInCents?: number;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    integrity?: string | null;
    amountInCents?: number;
    error?: string;
  }>('/api/wompi/signature', {
    method: 'POST',
    body: JSON.stringify({ reference }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    integrity: res.data?.integrity ?? null,
    amountInCents: res.data?.amountInCents,
    error: res.error || res.data?.error,
  };
}

export async function apiCreatePaymentIntent(payload: {
  flowType:
    | 'membresia_comercio'
    | 'auditoria_whatsapp'
    | 'recarga_mandadero'
    | 'anticipo_cita';
  entityId: string;
  offerId?: 'plan_parcero' | 'plan_socio' | 'auditoria_whatsapp';
  amountCop?: number;
  serviceId?: string;
  paymentMode?: 'anticipo_wompi' | 'pago_total_wompi' | string;
  modality?: 'en_local' | 'a_domicilio';
  zoneId?: string;
  appointmentId?: string;
  clientName?: string;
  clientPhone?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
}): Promise<{
  ok: boolean;
  reference?: string;
  amountCop?: number;
  amountInCents?: number;
  integrity?: string | null;
  concept?: string;
  concepto?: string;
  appointmentId?: string;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    reference?: string;
    amountCop?: number;
    amountInCents?: number;
    integrity?: string | null;
    concept?: string;
    concepto?: string;
    appointmentId?: string;
    error?: string;
  }>('/api/wompi/payment-intents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const resolvedConcept = res.data?.concept || res.data?.concepto;
  return {
    ok: Boolean(res.ok && res.data?.ok && res.data?.reference),
    reference: res.data?.reference,
    amountCop: res.data?.amountCop,
    amountInCents: res.data?.amountInCents,
    integrity: res.data?.integrity ?? null,
    concept: resolvedConcept,
    concepto: resolvedConcept,
    appointmentId: res.data?.appointmentId,
    error: res.error || res.data?.error,
  };
}

export interface MaskedCourierPayoutAccount {
  bank: string;
  accountType?: string;
  accountNumber: string;
  holderName: string;
  documentId: string;
  llaveBreB?: string;
}

export async function apiSaveCourierPayoutAccount(payload: {
  bank: string;
  accountType?: string;
  accountNumber: string;
  holderName: string;
  documentId?: string;
  llaveBreB?: string;
}): Promise<{
  ok: boolean;
  payoutAccount?: MaskedCourierPayoutAccount | null;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    payoutAccount?: MaskedCourierPayoutAccount | null;
    error?: string;
  }>('/api/couriers/payout-account', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    payoutAccount: res.data?.payoutAccount ?? null,
    error: res.error || res.data?.error,
  };
}

export async function apiGetCourierPayoutAccount(): Promise<{
  ok: boolean;
  payoutAccount?: MaskedCourierPayoutAccount | null;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    payoutAccount?: MaskedCourierPayoutAccount | null;
    error?: string;
  }>('/api/couriers/payout-account');
  return {
    ok: Boolean(res.ok && res.data?.ok),
    payoutAccount: res.data?.payoutAccount ?? null,
    error: res.error || res.data?.error,
  };
}

// ==================== SITE MEDIA & BANNERS CMS ====================

export async function apiFetchSiteSettings(): Promise<{
  ok: boolean;
  settings: Partial<SiteMediaSettings> | null;
  updatedAt?: string | null;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    settings?: Partial<SiteMediaSettings> | null;
    updatedAt?: string | null;
    error?: string;
  }>('/api/site-settings');
  return {
    ok: Boolean(res.ok && res.data?.ok),
    settings: res.data?.settings ?? null,
    updatedAt: res.data?.updatedAt ?? null,
    error: res.error || res.data?.error,
  };
}

export async function apiSaveSiteSettings(
  settings: SiteMediaSettings,
): Promise<{
  ok: boolean;
  settings?: SiteMediaSettings;
  updatedAt?: string;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    settings?: SiteMediaSettings;
    updatedAt?: string;
    error?: string;
  }>('/api/admin/site-settings', {
    method: 'PUT',
    body: JSON.stringify({ settings }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    settings: res.data?.settings,
    updatedAt: res.data?.updatedAt,
    error: res.error || res.data?.error,
  };
}

export interface CocoOfficialContext {
  historyTourism: string;
  newsEvents: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export async function apiFetchAdminCocoContext(): Promise<{
  ok: boolean;
  context?: CocoOfficialContext;
  limits?: {
    historyTourismMaxChars: number;
    newsEventsMaxChars: number;
  };
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    context?: CocoOfficialContext;
    limits?: {
      historyTourismMaxChars: number;
      newsEventsMaxChars: number;
    };
    error?: string;
  }>('/api/admin/coco-context');
  return {
    ok: Boolean(res.ok && res.data?.ok),
    context: res.data?.context,
    limits: res.data?.limits,
    error: res.error || res.data?.error,
  };
}

export async function apiSaveAdminCocoContext(payload: {
  historyTourism: string;
  newsEvents: string;
}): Promise<{
  ok: boolean;
  status: number;
  context?: CocoOfficialContext;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    context?: CocoOfficialContext;
    error?: string;
  }>('/api/admin/coco-context', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.status === 200 && res.data?.ok),
    status: res.status,
    context: res.data?.context,
    error: res.error || res.data?.error,
  };
}

// ==================== CUMPLIMIENTO LEGAL (LEY 1581 & PQRS) ====================

export async function apiRecordLegalConsent(payload: {
  user_id?: string;
  role: 'buyer' | 'owner' | 'courier' | 'superadmin' | 'guest';
  consent_type: string;
  policy_version?: string;
  accepted: boolean;
}): Promise<{
  ok: boolean;
  consent?: {
    id: string;
    user_id: string;
    role: string;
    consent_type: string;
    policy_version: string;
    accepted_at: string;
  };
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    consent?: {
      id: string;
      user_id: string;
      role: string;
      consent_type: string;
      policy_version: string;
      accepted_at: string;
    };
    error?: string;
  }>('/api/legal-consents', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      policy_version: payload.policy_version || '2026-04-v1',
    }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    consent: res.data?.consent,
    error: res.error || res.data?.error,
  };
}

export interface PqrsTicketResponse {
  id: number | string;
  radicado: string;
  full_name: string;
  email: string;
  phone: string;
  document_id: string;
  type: 'Petición' | 'Queja' | 'Reclamo' | 'Sugerencia';
  subject: string;
  description: string;
  status: string;
  due_date_utc: string;
  created_at_utc: string;
  admin_response?: string | null;
  responded_by?: string | null;
  responded_at_col?: string | null;
  updated_at_utc?: string | null;
}

export async function apiSubmitPqrs(payload: {
  full_name: string;
  email: string;
  phone: string;
  document_id: string;
  type: 'Petición' | 'Queja' | 'Reclamo' | 'Sugerencia';
  subject: string;
  description: string;
}): Promise<{
  ok: boolean;
  radicado?: string;
  ticket?: PqrsTicketResponse;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    radicado?: string;
    ticket?: PqrsTicketResponse;
    error?: string;
  }>('/api/pqrs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok && res.data?.radicado),
    radicado: res.data?.radicado,
    ticket: res.data?.ticket,
    error: res.error || res.data?.error,
  };
}

/**
 * Crea una cuenta de mandadero en el backend desde la Torre de Control
 * sin sobrescribir la cookie HttpOnly ni el token JWT del Super Administrador.
 */
export async function apiAdminRegisterCourier(payload: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ ok: boolean; user?: ServerUser; error?: string }> {
  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'courier',
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        password: payload.password,
        accepted: true,
        legalConsentAccepted: true,
        consent_type: 'courier_kyb_biometric_gps',
        policy_version: '2026-04-v1',
      }),
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      user?: ServerUser;
      error?: string;
    } | null;
    if (!response.ok || !data?.ok || !data?.user) {
      return {
        ok: false,
        error:
          data?.error ||
          'No fue posible crear la cuenta del mandadero en el servidor.',
      };
    }
    return { ok: true, user: data.user };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Error de red al crear la cuenta del mandadero.',
    };
  }
}

export interface ServerOwnerRecord {
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  merchantId?: string;
  status?: string;
  tempPassword?: string;
  createdAt: number;
}

export async function apiFetchAdminOwners(): Promise<{
  ok: boolean;
  owners: ServerOwnerRecord[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    owners?: ServerOwnerRecord[];
    error?: string;
  }>('/api/admin/owners');
  if (!res.ok || !res.data || !Array.isArray(res.data.owners)) {
    return { ok: false, owners: [], error: res.error || res.data?.error };
  }
  return { ok: true, owners: res.data.owners };
}

export async function apiAdminAssignOwner(payload: {
  businessId: string;
  owner: {
    id?: string;
    nombre: string;
    email: string;
    telefono?: string;
    password: string;
  };
}): Promise<{
  ok: boolean;
  owner?: ServerOwnerRecord;
  merchant?: Record<string, unknown>;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    owner?: ServerOwnerRecord;
    merchant?: Record<string, unknown>;
    error?: string;
  }>('/api/admin/owners/assign', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok && res.data?.owner),
    owner: res.data?.owner,
    merchant: res.data?.merchant,
    error: res.error || res.data?.error,
  };
}

export async function apiAdminGenerateLaunchOwners(
  items: Array<{
    businessId: string;
    owner: {
      id?: string;
      nombre: string;
      email: string;
      telefono?: string;
      password: string;
    };
  }>,
): Promise<{
  ok: boolean;
  count: number;
  createdOwners: ServerOwnerRecord[];
  updatedMerchants: Record<string, unknown>[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    count?: number;
    createdOwners?: ServerOwnerRecord[];
    updatedMerchants?: Record<string, unknown>[];
    error?: string;
  }>('/api/admin/owners/generate-launch', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    count: Number(res.data?.count || 0),
    createdOwners: Array.isArray(res.data?.createdOwners)
      ? res.data.createdOwners
      : [],
    updatedMerchants: Array.isArray(res.data?.updatedMerchants)
      ? res.data.updatedMerchants
      : [],
    error: res.error || res.data?.error,
  };
}

export async function apiFetchDailyTags<T = Record<string, unknown>>(): Promise<{
  ok: boolean;
  initialized: boolean;
  tags: T[] | null;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    initialized?: boolean;
    tags?: T[] | null;
    error?: string;
  }>('/api/daily-tags');
  if (!res.ok || !res.data) {
    return {
      ok: false,
      initialized: false,
      tags: null,
      error: res.error || res.data?.error,
    };
  }
  return {
    ok: true,
    initialized: Boolean(res.data.initialized),
    tags: Array.isArray(res.data.tags) ? res.data.tags : null,
  };
}

export async function apiSaveDailyTags<T = Record<string, unknown>>(
  tags: T[],
): Promise<{
  ok: boolean;
  tags?: T[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    tags?: T[];
    error?: string;
  }>('/api/admin/daily-tags', {
    method: 'PUT',
    body: JSON.stringify({ tags }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    tags: Array.isArray(res.data?.tags) ? res.data.tags : undefined,
    error: res.error || res.data?.error,
  };
}

export async function apiAdminUpdateUserCredentials(
  userId: string,
  payload: {
    role: 'owner' | 'courier' | 'buyer';
    businessId?: string;
    nombre?: string;
    email?: string;
    telefono?: string;
    password: string;
  },
): Promise<{
  ok: boolean;
  user?: ServerOwnerRecord & { role?: string };
  merchant?: Record<string, unknown>;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    user?: ServerOwnerRecord & { role?: string };
    merchant?: Record<string, unknown>;
    error?: string;
  }>(`/api/admin/users/${encodeURIComponent(userId)}/credentials`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok && res.data?.user),
    user: res.data?.user,
    merchant: res.data?.merchant,
    error: res.error || res.data?.error,
  };
}

export async function apiFetchAdminWompiConfig<T = Record<string, unknown>>(): Promise<{
  ok: boolean;
  config: T | null;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    config?: T | null;
    error?: string;
  }>('/api/admin/wompi-config');
  if (!res.ok || !res.data) {
    return { ok: false, config: null, error: res.error || res.data?.error };
  }
  return { ok: true, config: res.data.config ?? null };
}

export async function apiSaveAdminWompiConfig<T = Record<string, unknown>>(
  config: T,
): Promise<{
  ok: boolean;
  config?: T;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    config?: T;
    error?: string;
  }>('/api/admin/wompi-config', {
    method: 'PUT',
    body: JSON.stringify({ config }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    config: res.data?.config,
    error: res.error || res.data?.error,
  };
}

export async function apiFetchAdminAuditSettings<T = Record<string, unknown>>(): Promise<{
  ok: boolean;
  settings: T | null;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    settings?: T | null;
    error?: string;
  }>('/api/admin/audit-settings');
  if (!res.ok || !res.data) {
    return { ok: false, settings: null, error: res.error || res.data?.error };
  }
  return { ok: true, settings: res.data.settings ?? null };
}

export async function apiSaveAdminAuditSettings<T = Record<string, unknown>>(
  settings: T,
): Promise<{
  ok: boolean;
  settings?: T;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    settings?: T;
    error?: string;
  }>('/api/admin/audit-settings', {
    method: 'PUT',
    body: JSON.stringify({ settings }),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    settings: res.data?.settings,
    error: res.error || res.data?.error,
  };
}

export interface ServerMerchantWalletTransaction {
  id: string;
  businessId: string;
  type: 'bank_payout' | 'membership_offset' | 'escrow_hold' | 'escrow_release';
  concept: string;
  amount: number;
  status: 'En Custodia' | 'Disponible' | 'Procesada';
  createdAt: string;
  reference?: string;
}

export async function apiFetchMerchantWalletTransactions(): Promise<{
  ok: boolean;
  transactions: ServerMerchantWalletTransaction[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    transactions?: ServerMerchantWalletTransaction[];
    error?: string;
  }>('/api/merchants/wallet-transactions');
  if (!res.ok || !res.data?.ok) {
    return {
      ok: false,
      transactions: [],
      error: res.error || res.data?.error,
    };
  }
  return {
    ok: true,
    transactions: Array.isArray(res.data.transactions)
      ? res.data.transactions
      : [],
  };
}

export async function apiCreateMerchantWalletTransaction(
  businessId: string,
  payload: {
    type: 'bank_payout' | 'membership_offset';
    amountCop?: number;
    targetPlan?: 'parcero' | 'socio' | 'padrino';
  },
): Promise<{
  ok: boolean;
  transaction?: ServerMerchantWalletTransaction;
  availableBalanceCop?: number;
  plan?: string;
  planValidUntil?: number;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    transaction?: ServerMerchantWalletTransaction;
    availableBalanceCop?: number;
    plan?: string;
    planValidUntil?: number;
    error?: string;
  }>(`/api/merchants/${encodeURIComponent(businessId)}/wallet-transactions`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    transaction: res.data?.transaction,
    availableBalanceCop: res.data?.availableBalanceCop,
    plan: res.data?.plan,
    planValidUntil: res.data?.planValidUntil,
    error: res.error || res.data?.error,
  };
}

export async function apiFetchAdminStaffProfiles<T = Record<string, unknown>>(): Promise<{
  ok: boolean;
  profiles: T[];
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    profiles?: T[];
    error?: string;
  }>('/api/admin/staff-profiles');
  if (!res.ok || !res.data?.ok) {
    return { ok: false, profiles: [], error: res.error || res.data?.error };
  }
  return {
    ok: true,
    profiles: Array.isArray(res.data.profiles) ? res.data.profiles : [],
  };
}

export async function apiCreateAdminStaffProfile<T = Record<string, unknown>>(payload: {
  nombre: string;
  email: string;
  telefono?: string;
  cargo: string;
  permissions?: Record<string, unknown>;
  password: string;
}): Promise<{
  ok: boolean;
  profile?: T;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    profile?: T;
    error?: string;
  }>('/api/admin/staff-profiles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    profile: res.data?.profile,
    error: res.error || res.data?.error,
  };
}

export async function apiUpdateAdminStaffProfile<T = Record<string, unknown>>(
  profileId: string,
  patch: {
    permissions?: Record<string, unknown>;
    activo?: boolean;
    password?: string;
    cargo?: string;
  },
): Promise<{
  ok: boolean;
  profile?: T;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    profile?: T;
    error?: string;
  }>(`/api/admin/staff-profiles/${encodeURIComponent(profileId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    profile: res.data?.profile,
    error: res.error || res.data?.error,
  };
}

export async function apiDeleteAdminStaffProfile(
  profileId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest<{ ok: boolean; error?: string }>(
    `/api/admin/staff-profiles/${encodeURIComponent(profileId)}`,
    { method: 'DELETE' },
  );
  return {
    ok: Boolean(res.ok && res.data?.ok),
    error: res.error || res.data?.error,
  };
}

export async function apiChangeOwnPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean; message?: string; error?: string }> {
  const res = await apiRequest<{
    ok: boolean;
    token?: string;
    message?: string;
    error?: string;
  }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.ok && res.data?.ok && res.data.token) {
    setApiAuthToken(res.data.token);
  }
  return {
    ok: Boolean(res.ok && res.data?.ok),
    message: res.data?.message,
    error: res.error || res.data?.error,
  };
}

export async function apiReconcileWompiPayment(payload: {
  reference?: string;
  transactionId?: string;
}): Promise<{
  ok: boolean;
  reference?: string;
  transactionId?: string | null;
  wompiStatus?: string;
  status?: string;
  payment_status?: string;
  reconciledViaApi?: boolean;
  networkError?: boolean;
  error?: string;
}> {
  const res = await apiRequest<{
    ok: boolean;
    reference?: string;
    transactionId?: string | null;
    wompiStatus?: string;
    status?: string;
    payment_status?: string;
    reconciledViaApi?: boolean;
    error?: string;
  }>('/api/wompi/reconcile', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 12_000,
  });
  return {
    ok: Boolean(res.ok && res.data?.ok),
    reference: res.data?.reference,
    transactionId: res.data?.transactionId,
    wompiStatus: res.data?.wompiStatus,
    status: res.data?.status,
    payment_status: res.data?.payment_status,
    reconciledViaApi: res.data?.reconciledViaApi,
    networkError: res.status === 0,
    error: res.error || res.data?.error,
  };
}




