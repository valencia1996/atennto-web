import type { AppointmentRecord, OrderRecord } from '../data/directory';

export type NotificationPermissionState =
  | 'default'
  | 'granted'
  | 'denied'
  | 'unsupported';

export type QuietDayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface QuietHoursConfig {
  enabled: boolean;
  /** Formato 24h HH:MM, ej. "21:00" */
  startTime: string;
  /** Formato 24h HH:MM, ej. "07:00" */
  endTime: string;
  /** Días de la semana (0 = Domingo ... 6 = Sábado) */
  days: QuietDayIndex[];
  /** true = silencia sonido y envía push en modo silencioso; false = también pausa notificaciones del navegador */
  muteSoundOnly: boolean;
}

export interface PushNotificationPrefs {
  merchantEnabled: boolean;
  courierEnabled: boolean;
  soundEnabled: boolean;
  merchantQuietHours: QuietHoursConfig;
  courierQuietHours: QuietHoursConfig;
}

export interface LivePushAlertItem {
  id: string;
  role: 'merchant' | 'courier' | 'system';
  title: string;
  body: string;
  orderId?: string;
  businessId?: string;
  createdAt: number;
  deliveredViaOs: boolean;
  silencedByQuietHours?: boolean;
}

export interface UserPushSubscriptionRecord {
  userId: string;
  role: 'merchant' | 'courier';
  permission: NotificationPermissionState;
  enabled: boolean;
  soundEnabled: boolean;
  quietHoursEnabled: boolean;
  updatedAt: number;
}

export type GlobalBroadcastCategory =
  | 'mantenimiento'
  | 'aviso_torre'
  | 'seguridad'
  | 'operativo';

export type GlobalBroadcastAudience = 'todos' | 'mandaderos' | 'comerciantes';

export interface GlobalBroadcastRecord {
  id: string;
  category: GlobalBroadcastCategory;
  audience: GlobalBroadcastAudience;
  title: string;
  message: string;
  pinnedBanner: boolean;
  sentByName: string;
  sentByEmail: string;
  createdAt: number;
  createdAtLabel: string;
  targetedUsersCount: number;
  grantedPushCount: number;
  deliveredViaOs: boolean;
}

export type OrdersBroadcastMessage =
  | {
      type: 'NEW_ORDERS';
      orders: OrderRecord[];
      emittedAt: number;
    }
  | {
      type: 'ORDER_READY_FOR_COURIER';
      order: OrderRecord;
      emittedAt: number;
    }
  | {
      type: 'GLOBAL_ADMIN_BROADCAST';
      broadcast: GlobalBroadcastRecord;
      emittedAt: number;
    }
  | {
      type: 'NEW_APPOINTMENT';
      appointment: AppointmentRecord;
      emittedAt: number;
    };

const PUSH_PREFS_STORAGE_KEY = 'atennto_push_prefs_live_v1';
const NOTIFIED_KEYS_SESSION_KEY = 'atennto_notified_events_v1';
const ORDERS_BROADCAST_CHANNEL = 'atennto_orders_live_v1';

export const ALL_QUIET_DAYS: QuietDayIndex[] = [0, 1, 2, 3, 4, 5, 6];

export const DEFAULT_MERCHANT_QUIET_HOURS: QuietHoursConfig = {
  enabled: false,
  startTime: '21:00',
  endTime: '07:00',
  days: [...ALL_QUIET_DAYS],
  muteSoundOnly: true,
};

export const DEFAULT_COURIER_QUIET_HOURS: QuietHoursConfig = {
  enabled: false,
  startTime: '21:00',
  endTime: '06:30',
  days: [...ALL_QUIET_DAYS],
  muteSoundOnly: true,
};

export const QUIET_HOURS_PRESETS: Array<{
  id: string;
  label: string;
  hint: string;
  startTime: string;
  endTime: string;
  days: QuietDayIndex[];
}> = [
  {
    id: 'nocturno',
    label: 'Nocturno',
    hint: '9:00 p. m. – 7:00 a. m.',
    startTime: '21:00',
    endTime: '07:00',
    days: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'fuera_jornada',
    label: 'Fuera de jornada',
    hint: '8:00 p. m. – 8:00 a. m.',
    startTime: '20:00',
    endTime: '08:00',
    days: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'madrugada',
    label: 'Solo madrugada',
    hint: '10:30 p. m. – 6:00 a. m.',
    startTime: '22:30',
    endTime: '06:00',
    days: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'fin_semana',
    label: 'Fines de semana',
    hint: '7:00 p. m. – 9:00 a. m.',
    startTime: '19:00',
    endTime: '09:00',
    days: [0, 6],
  },
];

const DEFAULT_PUSH_PREFS: PushNotificationPrefs = {
  merchantEnabled: true,
  courierEnabled: true,
  soundEnabled: true,
  merchantQuietHours: DEFAULT_MERCHANT_QUIET_HOURS,
  courierQuietHours: DEFAULT_COURIER_QUIET_HOURS,
};

function isValidTimeString(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^([01]\d|2[0-3]):([0-5]\d)$/.test(value.trim())
  );
}

function normalizeQuietHours(
  raw: unknown,
  fallback: QuietHoursConfig,
): QuietHoursConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback, days: [...fallback.days] };
  const r = raw as Partial<QuietHoursConfig>;
  const validDays = Array.isArray(r.days)
    ? Array.from(
        new Set(
          r.days.filter(
            (d): d is QuietDayIndex =>
              typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6,
          ),
        ),
      ).sort((a, b) => a - b)
    : [...fallback.days];

  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : fallback.enabled,
    startTime: isValidTimeString(r.startTime)
      ? r.startTime.trim()
      : fallback.startTime,
    endTime: isValidTimeString(r.endTime) ? r.endTime.trim() : fallback.endTime,
    days: validDays,
    muteSoundOnly:
      typeof r.muteSoundOnly === 'boolean'
        ? r.muteSoundOnly
        : fallback.muteSoundOnly,
  };
}

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

export function formatQuietTime12h(hhmm: string): string {
  if (!isValidTimeString(hhmm)) return hhmm;
  const [hStr, mStr] = hhmm.split(':');
  const hour24 = Number(hStr);
  const suffix = hour24 >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

/**
 * Evalúa si la hora actual está dentro del horario de silencio configurado,
 * soportando correctamente rangos nocturnos que cruzan la medianoche (ej. 21:00 -> 07:00).
 */
function getColombiaClockParts(now: Date): { minutes: number; dayIndex: QuietDayIndex } {
  try {
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    const weekdayShort = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Bogota',
      weekday: 'short',
    }).format(now);
    const dayMap: Record<string, QuietDayIndex> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    return {
      minutes: parseTimeToMinutes(timeParts),
      dayIndex: dayMap[weekdayShort] ?? (now.getUTCDay() as QuietDayIndex),
    };
  } catch {
    const co = new Date(now.getTime() - 5 * 60 * 60 * 1000);
    return {
      minutes: co.getUTCHours() * 60 + co.getUTCMinutes(),
      dayIndex: co.getUTCDay() as QuietDayIndex,
    };
  }
}

export function isWithinQuietHours(
  config: QuietHoursConfig | undefined,
  now: Date = new Date(),
): boolean {
  if (!config || !config.enabled || config.days.length === 0) return false;

  const startMin = parseTimeToMinutes(config.startTime);
  const endMin = parseTimeToMinutes(config.endTime);
  const { minutes: currentMin, dayIndex: today } = getColombiaClockParts(now);

  if (startMin === endMin) {
    return config.days.includes(today);
  }

  // Rango en el mismo día (ej. 13:00 -> 15:00)
  if (startMin < endMin) {
    return (
      config.days.includes(today) &&
      currentMin >= startMin &&
      currentMin < endMin
    );
  }

  // Rango nocturno que cruza medianoche (ej. 21:00 -> 07:00)
  if (currentMin >= startMin) {
    return config.days.includes(today);
  }
  if (currentMin < endMin) {
    const yesterday = ((today + 6) % 7) as QuietDayIndex;
    return config.days.includes(yesterday);
  }

  return false;
}

function buildBrandIconDataUri(role: 'merchant' | 'courier' | 'system'): string {
  const bg =
    role === 'merchant'
      ? '%236B1724'
      : role === 'courier'
        ? '%231B4332'
        : '%231D3557';
  const accent = '%23F59E0B';
  return (
    `data:image/svg+xml;utf8,` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
    `<rect width="96" height="96" rx="22" fill="${bg}"/>` +
    `<circle cx="48" cy="48" r="34" fill="none" stroke="${accent}" stroke-width="4" opacity="0.9"/>` +
    `<path d="M48 24c-10 0-17 7.5-17 17.5V54l-5 7h44l-5-7V41.5C65 31.5 58 24 48 24zm0 50a7.5 7.5 0 0 0 7.2-5.5H40.8A7.5 7.5 0 0 0 48 74z" fill="%23FFFFFF"/>` +
    `</svg>`
  );
}

export function isWebNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermissionState(): NotificationPermissionState {
  if (!isWebNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function readPushPrefs(): PushNotificationPrefs {
  try {
    const raw = window.localStorage.getItem(PUSH_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PUSH_PREFS;
    const parsed = JSON.parse(raw) as Partial<PushNotificationPrefs>;
    return {
      merchantEnabled:
        typeof parsed.merchantEnabled === 'boolean'
          ? parsed.merchantEnabled
          : DEFAULT_PUSH_PREFS.merchantEnabled,
      courierEnabled:
        typeof parsed.courierEnabled === 'boolean'
          ? parsed.courierEnabled
          : DEFAULT_PUSH_PREFS.courierEnabled,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_PUSH_PREFS.soundEnabled,
      merchantQuietHours: normalizeQuietHours(
        parsed.merchantQuietHours,
        DEFAULT_MERCHANT_QUIET_HOURS,
      ),
      courierQuietHours: normalizeQuietHours(
        parsed.courierQuietHours,
        DEFAULT_COURIER_QUIET_HOURS,
      ),
    };
  } catch {
    return DEFAULT_PUSH_PREFS;
  }
}

export function savePushPrefs(prefs: PushNotificationPrefs): void {
  try {
    window.localStorage.setItem(PUSH_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage write errors
  }
}

export async function requestWebNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isWebNotificationSupported()) return 'unsupported';
  try {
    if (window.Notification.permission === 'granted') return 'granted';
    if (window.Notification.permission === 'denied') return 'denied';
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return getNotificationPermissionState();
  }
}

export interface SendWebNotificationOptions {
  role: 'merchant' | 'courier' | 'system';
  title: string;
  body: string;
  tag: string;
  requireInteraction?: boolean;
  silent?: boolean;
  onClick?: () => void;
}

export function sendWebNotification(
  options: SendWebNotificationOptions,
): { delivered: boolean; reason?: string } {
  if (!isWebNotificationSupported()) {
    return { delivered: false, reason: 'unsupported' };
  }
  if (window.Notification.permission !== 'granted') {
    return { delivered: false, reason: window.Notification.permission };
  }

  try {
    const icon = buildBrandIconDataUri(options.role);
    const notification = new window.Notification(options.title, {
      body: options.body,
      icon,
      badge: icon,
      tag: options.tag,
      silent: options.silent ?? false,
      requireInteraction: options.requireInteraction ?? false,
    });

    notification.onclick = () => {
      try {
        window.focus();
        notification.close();
      } catch {
        // Ignore focus errors in restricted frames
      }
      options.onClick?.();
    };

    return { delivered: true };
  } catch {
    return { delivered: false, reason: 'blocked_in_context' };
  }
}

export function playNotificationChime(
  role: 'merchant' | 'courier' | 'system',
): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes =
      role === 'merchant'
        ? [587.33, 880]
        : role === 'courier'
          ? [523.25, 783.99, 1046.5]
          : [440, 659.25, 880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.24);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 800);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

const memoryNotifiedEvents = new Set<string>();

function readNotifiedEventsSet(): Set<string> {
  const combined = new Set<string>(memoryNotifiedEvents);
  try {
    const raw = window.sessionStorage.getItem(NOTIFIED_KEYS_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        parsed.forEach((entry) => {
          if (typeof entry === 'string') combined.add(entry);
        });
      }
    }
  } catch {
    // Ignore sessionStorage errors
  }
  return combined;
}

export function hasNotifiedEvent(eventKey: string): boolean {
  return readNotifiedEventsSet().has(eventKey);
}

export function markEventNotified(eventKey: string): void {
  memoryNotifiedEvents.add(eventKey);
  try {
    const existing = Array.from(readNotifiedEventsSet());
    const trimmed = existing.slice(-200);
    window.sessionStorage.setItem(
      NOTIFIED_KEYS_SESSION_KEY,
      JSON.stringify(trimmed),
    );
  } catch {
    // Ignore sessionStorage errors
  }
}

export function broadcastOrderEvent(message: OrdersBroadcastMessage): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return;
  }
  try {
    const channel = new BroadcastChannel(ORDERS_BROADCAST_CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export function subscribeToOrderEvents(
  onMessage: (message: OrdersBroadcastMessage) => void,
): () => void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return () => undefined;
  }
  try {
    const channel = new BroadcastChannel(ORDERS_BROADCAST_CHANNEL);
    const handler = (event: MessageEvent<OrdersBroadcastMessage>) => {
      if (event.data && typeof event.data.type === 'string') {
        onMessage(event.data);
      }
    };
    channel.addEventListener('message', handler);
    return () => {
      channel.removeEventListener('message', handler);
      channel.close();
    };
  } catch {
    return () => undefined;
  }
}
