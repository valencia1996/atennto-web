import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Megaphone,
  Moon,
  Pin,
  PinOff,
  Search,
  Send,
  ShieldAlert,
  Store,
  Truck,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  formatContactDisplay,
  TRANSPORT_MODES,
  type BusinessRecord,
  type CourierRecord,
  type OwnerRecord,
} from '../data/directory';
import type {
  GlobalBroadcastAudience,
  GlobalBroadcastCategory,
  GlobalBroadcastRecord,
  NotificationPermissionState,
  UserPushSubscriptionRecord,
} from '../utils/webNotifications';

interface PushNotificationsControlPanelProps {
  owners: OwnerRecord[];
  businesses: BusinessRecord[];
  couriers: CourierRecord[];
  pushRegistry: Record<string, UserPushSubscriptionRecord>;
  currentBrowserPermission: NotificationPermissionState;
  globalBroadcasts: GlobalBroadcastRecord[];
  onSendGlobalBroadcast: (payload: {
    category: GlobalBroadcastCategory;
    audience: GlobalBroadcastAudience;
    title: string;
    message: string;
    pinnedBanner: boolean;
  }) => { ok: boolean; error?: string; record?: GlobalBroadcastRecord };
  onUnpinGlobalBroadcast?: (broadcastId: string) => void;
  onNotify?: (message: string) => void;
}

type RoleFilter = 'todos' | 'courier' | 'merchant';
type StatusFilter =
  | 'todos'
  | 'granted_active'
  | 'granted_paused'
  | 'default'
  | 'denied'
  | 'unsupported';

interface UnifiedPushUserRow {
  key: string;
  userId: string;
  role: 'merchant' | 'courier';
  nombre: string;
  email: string;
  telefono: string;
  contextLabel: string;
  isOnlineOrActive: boolean;
  permission: NotificationPermissionState;
  enabled: boolean;
  soundEnabled: boolean;
  quietHoursEnabled: boolean;
  updatedAt: number | null;
  hasSyncedRecord: boolean;
}

const CATEGORY_META: Record<
  GlobalBroadcastCategory,
  {
    label: string;
    badgeClasses: string;
    activeButtonClasses: string;
    icon: typeof Wrench;
  }
> = {
  mantenimiento: {
    label: 'Mantenimiento',
    badgeClasses: 'bg-amber-50 text-amber-900 border-amber-300',
    activeButtonClasses: 'bg-amber-700 text-white border-amber-700',
    icon: Wrench,
  },
  aviso_torre: {
    label: 'Aviso Torre de Control',
    badgeClasses: 'bg-slate-100 text-[#1D3557] border-slate-300',
    activeButtonClasses: 'bg-[#1D3557] text-white border-[#1D3557]',
    icon: Megaphone,
  },
  seguridad: {
    label: 'Seguridad y Protocolo',
    badgeClasses: 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30',
    activeButtonClasses: 'bg-[#6B1724] text-white border-[#6B1724]',
    icon: ShieldAlert,
  },
  operativo: {
    label: 'Aviso Operativo',
    badgeClasses: 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/30',
    activeButtonClasses: 'bg-[#1B4332] text-white border-[#1B4332]',
    icon: BellRing,
  },
};

const AUDIENCE_LABELS: Record<GlobalBroadcastAudience, string> = {
  todos: 'Todos (Mandaderos y Comerciantes)',
  mandaderos: 'Solo Mandaderos («Aquí Fue»)',
  comerciantes: 'Solo Comerciantes',
};

const BROADCAST_TEMPLATES: Array<{
  id: string;
  label: string;
  category: GlobalBroadcastCategory;
  audience: GlobalBroadcastAudience;
  title: string;
  message: string;
  pinnedBanner: boolean;
}> = [
  {
    id: 'mantenimiento_ventana',
    label: 'Mantenimiento programado',
    category: 'mantenimiento',
    audience: 'todos',
    title: 'Mantenimiento programado de ATENNTO',
    message:
      'Realizaremos una actualización técnica breve hoy entre 11:00 p. m. y 11:30 p. m. para mejorar la velocidad del sistema. Por favor finaliza tus despachos activos antes de esa hora.',
    pinnedBanner: true,
  },
  {
    id: 'aviso_alta_demanda',
    label: 'Alta demanda en Cisneros',
    category: 'operativo',
    audience: 'mandaderos',
    title: 'Alta demanda de domicilios en Cisneros',
    message:
      'La Torre de Control reporta incremento de pedidos en zona centro y veredas cercanas. Activa tu estado En Servicio y mantén las notificaciones push encendidas para tomar rutas.',
    pinnedBanner: true,
  },
  {
    id: 'aviso_seguridad_pin',
    label: 'Recordatorio protocolo PIN OTP',
    category: 'seguridad',
    audience: 'todos',
    title: 'Recordatorio de seguridad · Validación de entregas',
    message:
      'Recuerda verificar siempre el código PIN OTP de entrega y sellar correctamente los empaques antes del despacho. Ante cualquier novedad comunícate con la Torre de Control.',
    pinnedBanner: false,
  },
];

function formatSyncTimestamp(ts: number | null): string {
  if (!ts) return 'Sin registro en navegador aún';
  try {
    return new Date(ts).toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return 'Registrado recientemente';
  }
}

function getPermissionBadgeMeta(
  permission: NotificationPermissionState,
  enabled: boolean,
): { label: string; classes: string; icon: typeof BellRing } {
  if (permission === 'granted' && enabled) {
    return {
      label: 'Concedido · Activo',
      classes: 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/30',
      icon: BellRing,
    };
  }
  if (permission === 'granted' && !enabled) {
    return {
      label: 'Concedido · Pausado',
      classes: 'bg-amber-50 text-amber-900 border-amber-300',
      icon: BellOff,
    };
  }
  if (permission === 'denied') {
    return {
      label: 'Bloqueado en navegador',
      classes: 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30',
      icon: BellOff,
    };
  }
  if (permission === 'unsupported') {
    return {
      label: 'Navegador no compatible',
      classes: 'bg-slate-100 text-slate-600 border-slate-300',
      icon: AlertTriangle,
    };
  }
  return {
    label: 'Pendiente de autorizar',
    classes: 'bg-slate-100 text-[#1D3557] border-slate-300',
    icon: Bell,
  };
}

export function PushNotificationsControlPanel({
  owners,
  businesses,
  couriers,
  pushRegistry,
  currentBrowserPermission,
  globalBroadcasts,
  onSendGlobalBroadcast,
  onUnpinGlobalBroadcast,
  onNotify,
}: PushNotificationsControlPanelProps) {
  // Broadcast composer state
  const [category, setCategory] =
    useState<GlobalBroadcastCategory>('mantenimiento');
  const [audience, setAudience] = useState<GlobalBroadcastAudience>('todos');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [pinnedBanner, setPinnedBanner] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // User registry filters
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('todos');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(25);

  const businessesByOwner = useMemo(() => {
    const map = new Map<string, BusinessRecord[]>();
    businesses.forEach((biz) => {
      if (!biz.ownerId) return;
      const list = map.get(biz.ownerId) ?? [];
      list.push(biz);
      map.set(biz.ownerId, list);
    });
    return map;
  }, [businesses]);

  const transportLabelById = useMemo(() => {
    const map = new Map<string, string>();
    TRANSPORT_MODES.forEach((m) => {
      map.set(m.id, `${m.emoji} ${m.label}`);
    });
    return map;
  }, []);

  const unifiedUsers = useMemo<UnifiedPushUserRow[]>(() => {
    const rows: UnifiedPushUserRow[] = [];

    // 1. Mandaderos registrados
    couriers.forEach((courier) => {
      const regKey = `courier:${courier.id}`;
      const record = pushRegistry[regKey];
      const transportLabel =
        transportLabelById.get(courier.transportMode) ?? courier.transportMode;
      rows.push({
        key: regKey,
        userId: courier.id,
        role: 'courier',
        nombre: courier.nombre,
        email: courier.email,
        telefono: courier.telefono,
        contextLabel: `${transportLabel}${courier.inService ? ' · En servicio' : ' · Fuera de turno'}`,
        isOnlineOrActive: Boolean(courier.inService),
        permission: record?.permission ?? 'default',
        enabled: record ? record.enabled : true,
        soundEnabled: record ? record.soundEnabled : true,
        quietHoursEnabled: record ? record.quietHoursEnabled : false,
        updatedAt: record?.updatedAt ?? null,
        hasSyncedRecord: Boolean(record),
      });
    });

    // 2. Comerciantes registrados (excluyendo superadmin)
    owners
      .filter((owner) => owner.role !== 'superadmin')
      .forEach((owner) => {
        const regKey = `merchant:${owner.id}`;
        const record = pushRegistry[regKey];
        const linked = businessesByOwner.get(owner.id) ?? [];
        const contextLabel =
          linked.length === 0
            ? 'Sin comercio vinculado aún'
            : linked.length === 1
              ? linked[0].nombre
              : `${linked[0].nombre} (+${linked.length - 1} más)`;
        const hasActiveBiz = linked.some(
          (b) => !b.publicStatus || b.publicStatus === 'activo',
        );
        rows.push({
          key: regKey,
          userId: owner.id,
          role: 'merchant',
          nombre: owner.nombre,
          email: owner.email,
          telefono: owner.telefono,
          contextLabel,
          isOnlineOrActive: hasActiveBiz,
          permission: record?.permission ?? 'default',
          enabled: record ? record.enabled : true,
          soundEnabled: record ? record.soundEnabled : true,
          quietHoursEnabled: record ? record.quietHoursEnabled : false,
          updatedAt: record?.updatedAt ?? null,
          hasSyncedRecord: Boolean(record),
        });
      });

    // Ordenar: primero los que ya sincronizaron permiso en navegador (concedido/denegado), luego por fecha reciente y nombre
    return rows.sort((a, b) => {
      if (a.hasSyncedRecord !== b.hasSyncedRecord) {
        return a.hasSyncedRecord ? -1 : 1;
      }
      if ((b.updatedAt ?? 0) !== (a.updatedAt ?? 0)) {
        return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
      }
      return a.nombre.localeCompare(b.nombre, 'es');
    });
  }, [couriers, owners, pushRegistry, businessesByOwner, transportLabelById]);

  const metrics = useMemo(() => {
    const totalCouriers = unifiedUsers.filter(
      (u) => u.role === 'courier',
    ).length;
    const totalMerchants = unifiedUsers.filter(
      (u) => u.role === 'merchant',
    ).length;
    const grantedActive = unifiedUsers.filter(
      (u) => u.permission === 'granted' && u.enabled,
    ).length;
    const grantedPaused = unifiedUsers.filter(
      (u) => u.permission === 'granted' && !u.enabled,
    ).length;
    const pendingDefault = unifiedUsers.filter(
      (u) => u.permission === 'default',
    ).length;
    const deniedOrUnsupported = unifiedUsers.filter(
      (u) => u.permission === 'denied' || u.permission === 'unsupported',
    ).length;
    const pinnedCount = globalBroadcasts.filter((b) => b.pinnedBanner).length;

    return {
      totalUsers: unifiedUsers.length,
      totalCouriers,
      totalMerchants,
      grantedActive,
      grantedPaused,
      pendingDefault,
      deniedOrUnsupported,
      pinnedCount,
    };
  }, [unifiedUsers, globalBroadcasts]);

  const audiencePreviewStats = useMemo(() => {
    const scoped = unifiedUsers.filter((u) => {
      if (audience === 'mandaderos') return u.role === 'courier';
      if (audience === 'comerciantes') return u.role === 'merchant';
      return true;
    });
    const grantedCount = scoped.filter(
      (u) => u.permission === 'granted' && u.enabled,
    ).length;
    return {
      total: scoped.length,
      granted: grantedCount,
    };
  }, [unifiedUsers, audience]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedUsers.filter((u) => {
      if (roleFilter !== 'todos' && u.role !== roleFilter) return false;
      if (statusFilter === 'granted_active') {
        if (!(u.permission === 'granted' && u.enabled)) return false;
      } else if (statusFilter === 'granted_paused') {
        if (!(u.permission === 'granted' && !u.enabled)) return false;
      } else if (statusFilter !== 'todos') {
        if (u.permission !== statusFilter) return false;
      }

      if (!q) return true;
      return (
        u.nombre.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.telefono.toLowerCase().includes(q) ||
        u.contextLabel.toLowerCase().includes(q)
      );
    });
  }, [unifiedUsers, roleFilter, statusFilter, searchQuery]);

  const visibleUsers = filteredUsers.slice(0, visibleLimit);

  const handleApplyTemplate = (
    tpl: (typeof BROADCAST_TEMPLATES)[number],
  ) => {
    setCategory(tpl.category);
    setAudience(tpl.audience);
    setTitle(tpl.title);
    setMessage(tpl.message);
    setPinnedBanner(tpl.pinnedBanner);
    setFormError(null);
    setFormSuccess(null);
  };

  const handleSubmitBroadcast = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const cleanTitle = title.trim();
    const cleanMessage = message.trim();

    if (cleanTitle.length < 4) {
      setFormError('Escribe un título de al menos 4 caracteres para el aviso.');
      return;
    }
    if (cleanMessage.length < 10) {
      setFormError(
        'Escribe un mensaje claro de al menos 10 caracteres para los usuarios.',
      );
      return;
    }

    const result = onSendGlobalBroadcast({
      category,
      audience,
      title: cleanTitle,
      message: cleanMessage,
      pinnedBanner,
    });

    if (!result.ok) {
      setFormError(
        result.error || 'No se pudo emitir la notificación global.',
      );
      return;
    }

    const summaryMsg = `Notificación global "${cleanTitle}" emitida para ${AUDIENCE_LABELS[audience]} (${result.record?.targetedUsersCount ?? audiencePreviewStats.total} destinatarios).`;
    setFormSuccess(summaryMsg);
    onNotify?.(summaryMsg);
    setTitle('');
    setMessage('');
  };

  const browserStatusLabel =
    currentBrowserPermission === 'granted'
      ? 'Navegador actual: Push autorizado'
      : currentBrowserPermission === 'denied'
        ? 'Navegador actual: Push bloqueado'
        : currentBrowserPermission === 'unsupported'
          ? 'Navegador actual: No compatible'
          : 'Navegador actual: Pendiente de permiso';

  return (
    <section className="space-y-6">
      {/* Cabecera y KPIs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6B1724]">
              Centro de Comunicaciones y Alertas Push · Torre de Control
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1D3557]">
              Estado de Notificaciones Push y Avisos Globales
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              Supervisa el permiso de notificaciones web de todos los mandaderos
              y comerciantes registrados, y emite avisos globales de mantenimiento
              o comunicados urgentes en tiempo real.
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
              currentBrowserPermission === 'granted'
                ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/30'
                : currentBrowserPermission === 'denied'
                  ? 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30'
                  : 'bg-slate-50 text-[#1D3557] border-slate-200'
            }`}
          >
            <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{browserStatusLabel}</span>
          </span>
        </div>

        {/* Tarjetas KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#1D3557]">
              <span>Usuarios Registrados</span>
              <Users className="w-4 h-4 text-[#1D3557]" aria-hidden="true" />
            </div>
            <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
              {metrics.totalUsers}
            </p>
            <p className="text-[11px] text-slate-500">
              {metrics.totalCouriers} mandaderos · {metrics.totalMerchants}{' '}
              comerciantes
            </p>
          </div>

          <div className="bg-emerald-50/70 border border-[#1B4332]/25 rounded-xl p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#1B4332]">
              <span>Push Concedido</span>
              <BellRing className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
            </div>
            <p className="font-mono text-2xl font-bold text-[#1B4332] tabular-nums">
              {metrics.grantedActive}
            </p>
            <p className="text-[11px] text-[#1B4332]/80">
              Listos para recibir alertas web
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Pendientes</span>
              <Clock className="w-4 h-4 text-slate-500" aria-hidden="true" />
            </div>
            <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
              {metrics.pendingDefault}
            </p>
            <p className="text-[11px] text-slate-500">
              Aún sin autorizar en navegador
            </p>
          </div>

          <div className="bg-rose-50/70 border border-[#6B1724]/25 rounded-xl p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#6B1724]">
              <span>Denegados / Pausados</span>
              <BellOff className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
            </div>
            <p className="font-mono text-2xl font-bold text-[#6B1724] tabular-nums">
              {metrics.deniedOrUnsupported + metrics.grantedPaused}
            </p>
            <p className="text-[11px] text-[#6B1724]/80">
              {metrics.deniedOrUnsupported} bloqueados · {metrics.grantedPaused}{' '}
              pausados
            </p>
          </div>

          <div className="bg-[#1D3557] text-white border border-[#1D3557] rounded-xl p-3.5 space-y-1 col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
              <span>Avisos Emitidos</span>
              <Megaphone className="w-4 h-4 text-amber-300" aria-hidden="true" />
            </div>
            <p className="font-mono text-2xl font-bold text-white tabular-nums">
              {globalBroadcasts.length}
            </p>
            <p className="text-[11px] text-slate-300">
              {metrics.pinnedCount} fijado(s) en paneles
            </p>
          </div>
        </div>
      </div>

      {/* Emisor de Notificaciones Globales + Historial */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Formulario emisor */}
        <form
          onSubmit={handleSubmitBroadcast}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="space-y-0.5">
              <h3 className="font-display text-lg font-bold text-[#1D3557] flex items-center gap-2">
                <Megaphone
                  className="w-5 h-5 text-[#6B1724]"
                  aria-hidden="true"
                />
                <span>Enviar Notificación Global</span>
              </h3>
              <p className="text-xs text-slate-500">
                Envía avisos de mantenimiento o comunicados de la Torre de
                Control a todas las sesiones activas y paneles.
              </p>
            </div>
          </div>

          {/* Plantillas rápidas */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Plantillas rápidas de un clic
            </span>
            <div className="flex flex-wrap gap-2">
              {BROADCAST_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557] transition-colors"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Categoría */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1D3557]">
              Tipo de comunicado
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                Object.keys(CATEGORY_META) as GlobalBroadcastCategory[]
              ).map((catKey) => {
                const meta = CATEGORY_META[catKey];
                const Icon = meta.icon;
                const isSelected = category === catKey;
                return (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => setCategory(catKey)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                      isSelected
                        ? meta.activeButtonClasses
                        : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audiencia */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#1D3557]">
                Audiencia destinataria
              </label>
              <span className="text-[11px] font-semibold text-[#1B4332]">
                Alcance: {audiencePreviewStats.total} usuario(s) ·{' '}
                {audiencePreviewStats.granted} con push activo
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                ['todos', 'mandaderos', 'comerciantes'] as GlobalBroadcastAudience[]
              ).map((aud) => {
                const isSelected = audience === aud;
                return (
                  <button
                    key={aud}
                    type="button"
                    onClick={() => setAudience(aud)}
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold text-left transition-colors ${
                      isSelected
                        ? 'bg-[#1D3557] text-white border-[#1D3557]'
                        : 'bg-white text-[#1D3557] border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {AUDIENCE_LABELS[aud]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Título */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="global-broadcast-title"
                className="text-xs font-bold text-[#1D3557]"
              >
                Título de la notificación
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {title.length}/90
              </span>
            </div>
            <input
              id="global-broadcast-title"
              type="text"
              maxLength={90}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Ventana de mantenimiento programado hoy 11:00 p. m."
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-[#1D3557] focus:outline-none focus:ring-2 focus:ring-[#6B1724]/30 focus:border-[#6B1724]"
            />
          </div>

          {/* Mensaje */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="global-broadcast-message"
                className="text-xs font-bold text-[#1D3557]"
              >
                Mensaje del comunicado
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {message.length}/360
              </span>
            </div>
            <textarea
              id="global-broadcast-message"
              rows={3}
              maxLength={360}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Redacta el aviso operativo o de mantenimiento que verán los mandaderos y comerciantes..."
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-[#1D3557] focus:outline-none focus:ring-2 focus:ring-[#6B1724]/30 focus:border-[#6B1724] resize-y"
            />
          </div>

          {/* Fijar banner */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-[#F8F9FA] cursor-pointer">
            <input
              type="checkbox"
              checked={pinnedBanner}
              onChange={(e) => setPinnedBanner(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#6B1724] focus:ring-[#6B1724]"
            />
            <span className="text-xs text-slate-700 leading-relaxed">
              <strong className="text-[#1D3557]">
                Fijar aviso visible en paneles de Mandaderos y Comerciantes
              </strong>{' '}
              — garantiza que usuarios con notificaciones bloqueadas o pendientes
              también lean el comunicado al ingresar a su cuenta.
            </span>
          </label>

          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-[#6B1724]/30 text-xs font-semibold text-[#6B1724] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-[#1B4332]/30 text-xs font-semibold text-[#1B4332] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setTitle('');
                setMessage('');
                setFormError(null);
                setFormSuccess(null);
              }}
              className="px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Limpiar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Enviar Notificación Global</span>
            </button>
          </div>
        </form>

        {/* Historial de avisos globales */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#1D3557]">
                Historial de Avisos Globales
              </h3>
              <p className="text-xs text-slate-500">
                Últimos comunicados emitidos desde la Torre de Control
              </p>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-slate-100 text-[#1D3557] tabular-nums">
              {globalBroadcasts.length}
            </span>
          </div>

          {globalBroadcasts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-[#F8F9FA] rounded-xl border border-dashed border-slate-300 space-y-2">
              <Megaphone
                className="w-8 h-8 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-[#1D3557]">
                Aún no se han emitido avisos globales
              </p>
              <p className="text-xs text-slate-500 max-w-xs">
                Usa el formulario de la izquierda para enviar alertas de
                mantenimiento o comunicados operativos a mandaderos y
                comerciantes.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {globalBroadcasts.map((item) => {
                const catMeta = CATEGORY_META[item.category];
                const CatIcon = catMeta.icon;
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${catMeta.badgeClasses}`}
                      >
                        <CatIcon className="w-3 h-3" aria-hidden="true" />
                        <span>{catMeta.label}</span>
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {item.createdAtLabel}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#1D3557]">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.message}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 text-[11px] text-slate-500">
                      <span>
                        Para:{' '}
                        <strong className="text-[#1D3557]">
                          {AUDIENCE_LABELS[item.audience]}
                        </strong>{' '}
                        ({item.targetedUsersCount} usuarios ·{' '}
                        {item.grantedPushCount} push)
                      </span>

                      {item.pinnedBanner ? (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[#1B4332] font-bold">
                            <Pin className="w-3 h-3" aria-hidden="true" />
                            <span>Fijado</span>
                          </span>
                          {onUnpinGlobalBroadcast && (
                            <button
                              type="button"
                              onClick={() => {
                                onUnpinGlobalBroadcast(item.id);
                                onNotify?.(
                                  `Se retiró el banner fijado "${item.title}".`,
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-rose-50 hover:text-[#6B1724] text-[11px] font-semibold text-slate-700 transition-colors"
                            >
                              <PinOff className="w-3 h-3" aria-hidden="true" />
                              <span>Retirar banner</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">
                          Solo notificación puntual
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Directorio de Estado de Permisos Push por Usuario */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-lg font-bold text-[#1D3557]">
              Estado de Permisos Push por Usuario Registrado
            </h3>
            <p className="text-xs text-slate-500">
              El estado de cada usuario se sincroniza automáticamente cuando
              inicia sesión o actualiza sus preferencias de notificación en su
              panel.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            Mostrando {visibleUsers.length} de {filteredUsers.length} usuario(s)
          </span>
        </div>

        {/* Barra de filtros */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleLimit(25);
              }}
              placeholder="Buscar por nombre, comercio, correo o WhatsApp..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm text-[#1D3557] focus:outline-none focus:ring-2 focus:ring-[#1D3557]/20"
            />
          </div>

          <div className="md:col-span-4 flex flex-wrap gap-1.5">
            {[
              {
                id: 'todos' as RoleFilter,
                label: `Todos (${metrics.totalUsers})`,
              },
              {
                id: 'courier' as RoleFilter,
                label: `Mandaderos (${metrics.totalCouriers})`,
              },
              {
                id: 'merchant' as RoleFilter,
                label: `Comerciantes (${metrics.totalMerchants})`,
              },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setRoleFilter(btn.id);
                  setVisibleLimit(25);
                }}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  roleFilter === btn.id
                    ? 'bg-[#1D3557] text-white border-[#1D3557]'
                    : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:bg-slate-100'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filtrar por estado de permiso push"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                setVisibleLimit(25);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-[#1D3557]"
            >
              <option value="todos">Todos los estados push</option>
              <option value="granted_active">Concedido (Activo)</option>
              <option value="granted_paused">Concedido (Pausado)</option>
              <option value="default">Pendiente de autorizar</option>
              <option value="denied">Bloqueado en navegador</option>
              <option value="unsupported">No compatible</option>
            </select>
          </div>
        </div>

        {/* Tabla responsiva */}
        {visibleUsers.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-[#F8F9FA] border border-dashed border-slate-300 text-xs sm:text-sm text-slate-600">
            No se encontraron usuarios con los filtros seleccionados.
          </div>
        ) : (
          <>
            {/* Vista en tarjetas para móvil (< 768px) */}
            <div className="md:hidden border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden bg-white">
              {visibleUsers.map((user) => {
                const badge = getPermissionBadgeMeta(
                  user.permission,
                  user.enabled,
                );
                const BadgeIcon = badge.icon;
                return (
                  <article key={`mobile-${user.key}`} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F172A] truncate">
                          {user.nombre}
                        </p>
                        <p className="text-xs text-slate-600 truncate">
                          {user.contextLabel}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                          user.role === 'courier'
                            ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                            : 'bg-rose-50 text-[#6B1724] border-[#6B1724]/25'
                        }`}
                      >
                        {user.role === 'courier' ? (
                          <Truck className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Store className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>
                          {user.role === 'courier' ? 'Mandadero' : 'Comerciante'}
                        </span>
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      <p className="font-mono truncate">
                        {user.email || 'Sin correo'}
                      </p>
                      <p className="tabular-nums text-slate-500">
                        {user.telefono
                          ? formatContactDisplay(user.telefono)
                          : 'Sin WhatsApp'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${badge.classes}`}
                      >
                        <BadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{badge.label}</span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${
                          user.soundEnabled
                            ? 'bg-slate-50 text-[#1D3557] border-slate-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {user.soundEnabled ? (
                          <Volume2 className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <VolumeX className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{user.soundEnabled ? 'Sonido ON' : 'Silenciado'}</span>
                      </span>

                      {user.quietHoursEnabled && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-indigo-50 text-indigo-800 border-indigo-200 text-[10px] font-semibold">
                          <Moon className="w-3 h-3" aria-hidden="true" />
                          <span>Silencio nocturno</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Última sincronización: {formatSyncTimestamp(user.updatedAt)}
                    </p>
                  </article>
                );
              })}
            </div>

            {/* Tabla en tablet y escritorio (>= 768px) */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Usuario y Rol</th>
                    <th className="py-3 px-4">Comercio / Operación</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Permiso Push</th>
                    <th className="py-3 px-4">Preferencias</th>
                    <th className="py-3 px-4">Última sincronización</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleUsers.map((user) => {
                    const badge = getPermissionBadgeMeta(
                      user.permission,
                      user.enabled,
                    );
                    const BadgeIcon = badge.icon;
                    return (
                      <tr
                        key={user.key}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#0F172A]">
                            {user.nombre}
                          </div>
                          <span
                            className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                              user.role === 'courier'
                                ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                                : 'bg-rose-50 text-[#6B1724] border-[#6B1724]/25'
                            }`}
                          >
                            {user.role === 'courier' ? (
                              <Truck className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Store className="w-3 h-3" aria-hidden="true" />
                            )}
                            <span>
                              {user.role === 'courier'
                                ? 'Mandadero'
                                : 'Comerciante'}
                            </span>
                          </span>
                        </td>

                        <td className="py-3 px-4 text-slate-700 max-w-[220px]">
                          <p className="font-medium truncate">
                            {user.contextLabel}
                          </p>
                        </td>

                        <td className="py-3 px-4 text-slate-600">
                          <p className="font-mono text-[11px] truncate max-w-[200px]">
                            {user.email || 'Sin correo'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {user.telefono
                              ? formatContactDisplay(user.telefono)
                              : 'Sin WhatsApp'}
                          </p>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap ${badge.classes}`}
                          >
                            <BadgeIcon
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{badge.label}</span>
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                user.soundEnabled
                                  ? 'bg-slate-50 text-[#1D3557] border-slate-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {user.soundEnabled ? (
                                <Volume2 className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <VolumeX className="w-3 h-3" aria-hidden="true" />
                              )}
                              <span>
                                {user.soundEnabled ? 'Sonido ON' : 'Silenciado'}
                              </span>
                            </span>

                            {user.quietHoursEnabled && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-indigo-50 text-indigo-800 border-indigo-200 text-[10px] font-semibold">
                                <Moon className="w-3 h-3" aria-hidden="true" />
                                <span>Silencio nocturno</span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                          {formatSyncTimestamp(user.updatedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {filteredUsers.length > visibleLimit && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + 25)}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557]"
            >
              Mostrar más usuarios ({filteredUsers.length - visibleLimit}{' '}
              restantes)
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
