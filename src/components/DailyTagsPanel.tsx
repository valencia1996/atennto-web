import { useMemo, useState, type FormEvent } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  DIRECTORY_TAGS,
  MACRO_SECTORS,
  normalizeDirectoryHashtag,
  toLocalDateIso,
  type BusinessRecord,
  type DailyTagRecord,
  type DirectoryTag,
  type MacroSector,
} from '../data/directory';

export interface CreateDailyTagPayload {
  tag: DirectoryTag;
  label: string;
  description?: string;
  expiresMode: 'solo_hoy' | 'permanente';
  sectorHint: MacroSector | 'Todos';
  autoAssignToSector: boolean;
}

interface DailyTagsPanelProps {
  dailyTags: DailyTagRecord[];
  businesses: BusinessRecord[];
  onCreateDailyTag: (payload: CreateDailyTagPayload) => {
    ok: boolean;
    error?: string;
  };
  onToggleDailyTagActive: (tagId: string) => void;
  onRenewDailyTagForToday: (tagId: string) => void;
  onDeleteDailyTag: (tagId: string) => void;
  onAssignTagToBusinesses: (tag: DirectoryTag, businessIds: string[]) => void;
  onNotify?: (message: string) => void;
}

interface SuggestedTagIdea {
  label: string;
  description: string;
  sectorHint: MacroSector | 'Todos';
}

const WEEKDAY_TAG_IDEAS: Record<number, SuggestedTagIdea[]> = {
  0: [
    {
      label: 'SancochoDeDomingo',
      description: 'Fondas y restaurantes con sancocho tradicional hoy',
      sectorHint: 'Gastronomía',
    },
    {
      label: 'PaseoEnCharcos',
      description: 'Planes de río, charcos y turismo rural para el domingo',
      sectorHint: 'Turismo y Rieles',
    },
    {
      label: 'AlmuerzoFamiliar',
      description: 'Mesas abiertas para familias y visitantes en Cisneros',
      sectorHint: 'Gastronomía',
    },
  ],
  1: [
    {
      label: 'MenúEjecutivoHoy',
      description: 'Almuerzos caseros y ejecutivos para arrancar semana',
      sectorHint: 'Gastronomía',
    },
    {
      label: 'DomiciliosDeLunes',
      description: 'Comercios con despacho rápido desde primera hora',
      sectorHint: 'Servicios y Envíos',
    },
    {
      label: 'SurteTuDespensa',
      description: 'Tiendas y mercados con precios frescos de inicio de semana',
      sectorHint: 'Comercio',
    },
  ],
  2: [
    {
      label: 'MartesDeFerretería',
      description: 'Herramientas, insumos del campo y reparaciones locales',
      sectorHint: 'Comercio',
    },
    {
      label: 'CaféDelNordeste',
      description: 'Cafeterías y panaderías con cosecha recién tostada',
      sectorHint: 'Gastronomía',
    },
    {
      label: 'TallerAlDía',
      description: 'Servicios técnicos y mecánica sin fila hoy',
      sectorHint: 'Servicios y Envíos',
    },
  ],
  3: [
    {
      label: 'MiércolesDeMercado',
      description: 'Frutas, verduras y mercado campesino fresco hoy',
      sectorHint: 'Comercio',
    },
    {
      label: 'EnvíosVeredales',
      description: 'Despachos activos hacia veredas con Aquí Fue',
      sectorHint: 'Servicios y Envíos',
    },
    {
      label: 'AntojosDeTarde',
      description: 'Empanadas, buñuelos y mecato caliente en Cisneros',
      sectorHint: 'Gastronomía',
    },
  ],
  4: [
    {
      label: 'JuevesDeCafé',
      description: 'Encuentros y tardes de café alrededor del parque',
      sectorHint: 'Gastronomía',
    },
    {
      label: 'ReservaFinDeSemana',
      description: 'Hoteles y fincas listas para recibir viajeros',
      sectorHint: 'Hospedaje',
    },
    {
      label: 'PromoLocalHoy',
      description: 'Descuentos directos en comercios aliados del pueblo',
      sectorHint: 'Comercio',
    },
  ],
  5: [
    {
      label: 'ViernesDeFonda',
      description: 'Comida típica, música y ambiente tradicional esta noche',
      sectorHint: 'Gastronomía',
    },
    {
      label: 'PlanFinDeSemana',
      description: 'Hospedajes, rieles y gastronomía para turistas',
      sectorHint: 'Turismo y Rieles',
    },
    {
      label: 'DomiciliosNocturnos',
      description: 'Comercios con atención y envíos extendidos hoy',
      sectorHint: 'Servicios y Envíos',
    },
  ],
  6: [
    {
      label: 'MercadoCampesino',
      description: 'Productos de finca y comercio tradicional del sábado',
      sectorHint: 'Comercio',
    },
    {
      label: 'TurismoFerrocarril',
      description: 'Recorridos en motorrodillos y estación del ferrocarril',
      sectorHint: 'Turismo y Rieles',
    },
    {
      label: 'NocheEnCisneros',
      description: 'Restaurantes, hospedaje y vida local del sábado',
      sectorHint: 'Hospedaje',
    },
  ],
};

const ROTATING_DAILY_IDEAS: SuggestedTagIdea[] = [
  {
    label: 'AbiertoHoy',
    description: 'Comercios con atención confirmada durante la jornada',
    sectorHint: 'Todos',
  },
  {
    label: 'HechoEnCisneros',
    description: 'Emprendimientos y productos originarios del municipio',
    sectorHint: 'Comercio',
  },
  {
    label: 'OfertaDelDía',
    description: 'Promociones especiales válidas únicamente por hoy',
    sectorHint: 'Todos',
  },
  {
    label: 'RutaDelFerrocarril',
    description: 'Paradas recomendadas cerca a la línea férrea',
    sectorHint: 'Turismo y Rieles',
  },
  {
    label: 'ReciénHorneado',
    description: 'Panadería, repostería y arepas salidas del fogón',
    sectorHint: 'Gastronomía',
  },
  {
    label: 'FleteRápido',
    description: 'Comercios conectados con entrega prioritaria Aquí Fue',
    sectorHint: 'Servicios y Envíos',
  },
];

function getDailySuggestionsForDate(date: Date): SuggestedTagIdea[] {
  const weekday = date.getDay();
  const dayOfYearSeed =
    date.getFullYear() * 366 + date.getMonth() * 31 + date.getDate();
  const baseIdeas = WEEKDAY_TAG_IDEAS[weekday] ?? WEEKDAY_TAG_IDEAS[1];
  const rotatedExtra1 =
    ROTATING_DAILY_IDEAS[dayOfYearSeed % ROTATING_DAILY_IDEAS.length];
  const rotatedExtra2 =
    ROTATING_DAILY_IDEAS[(dayOfYearSeed + 2) % ROTATING_DAILY_IDEAS.length];
  return [...baseIdeas, rotatedExtra1, rotatedExtra2];
}

export function DailyTagsPanel({
  dailyTags,
  businesses,
  onCreateDailyTag,
  onToggleDailyTagActive,
  onRenewDailyTagForToday,
  onDeleteDailyTag,
  onAssignTagToBusinesses,
  onNotify,
}: DailyTagsPanelProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toLocalDateIso(today.getTime()), [today]);
  const todayFormatted = useMemo(
    () =>
      today.toLocaleDateString('es-CO', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [today],
  );

  const [rawTagInput, setRawTagInput] = useState('');
  const [description, setDescription] = useState('');
  const [expiresMode, setExpiresMode] = useState<'solo_hoy' | 'permanente'>(
    'solo_hoy',
  );
  const [sectorHint, setSectorHint] = useState<MacroSector | 'Todos'>('Todos');
  const [autoAssignToSector, setAutoAssignToSector] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [listFilter, setListFilter] = useState<
    'todas' | 'hoy' | 'permanentes' | 'pausadas'
  >('todas');
  const [assigningTag, setAssigningTag] = useState<DirectoryTag | null>(null);
  const [assignSearch, setAssignSearch] = useState('');

  const previewTag = useMemo(
    () => normalizeDirectoryHashtag(rawTagInput),
    [rawTagInput],
  );

  const existingTagSet = useMemo(() => {
    const set = new Set<string>(DIRECTORY_TAGS.map((t) => t.toLowerCase()));
    dailyTags.forEach((dt) => set.add(dt.tag.toLowerCase()));
    return set;
  }, [dailyTags]);

  const dailySuggestions = useMemo(
    () => getDailySuggestionsForDate(today),
    [today],
  );

  const tagUsageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    businesses.forEach((biz) => {
      biz.tags.forEach((t) => {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      });
    });
    return counts;
  }, [businesses]);

  const stats = useMemo(() => {
    const createdToday = dailyTags.filter(
      (t) => t.activeDateIso === todayIso,
    ).length;
    const activeVisible = dailyTags.filter(
      (t) =>
        t.active &&
        (t.expiresMode === 'permanente' || t.activeDateIso === todayIso),
    ).length;
    const pausedOrExpired = dailyTags.length - activeVisible;
    return {
      createdToday,
      activeVisible,
      pausedOrExpired,
      totalPublicDirectoryTags: DIRECTORY_TAGS.length + activeVisible,
    };
  }, [dailyTags, todayIso]);

  const filteredDailyTags = useMemo(() => {
    return [...dailyTags]
      .sort((a, b) => b.createdAtTs - a.createdAtTs)
      .filter((item) => {
        const isExpiredDaily =
          item.expiresMode === 'solo_hoy' && item.activeDateIso !== todayIso;
        if (listFilter === 'hoy') {
          return item.activeDateIso === todayIso;
        }
        if (listFilter === 'permanentes') {
          return item.expiresMode === 'permanente';
        }
        if (listFilter === 'pausadas') {
          return !item.active || isExpiredDaily;
        }
        return true;
      });
  }, [dailyTags, listFilter, todayIso]);

  const handleSubmitNewTag = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!previewTag || previewTag.length < 3) {
      setFormError('Escribe un nombre de al menos 2 caracteres para la etiqueta.');
      return;
    }

    const res = onCreateDailyTag({
      tag: previewTag,
      label: previewTag.replace(/^#/, ''),
      description: description.trim() || undefined,
      expiresMode,
      sectorHint,
      autoAssignToSector: sectorHint !== 'Todos' && autoAssignToSector,
    });

    if (!res.ok) {
      setFormError(res.error || 'No se pudo crear la etiqueta.');
      return;
    }

    const msg = `Etiqueta ${previewTag} publicada en el directorio y disponible para comercios.`;
    setFormSuccess(msg);
    onNotify?.(msg);
    setRawTagInput('');
    setDescription('');
    setAutoAssignToSector(false);
  };

  const handlePublishSuggestion = (idea: SuggestedTagIdea) => {
    setFormError(null);
    const formatted = normalizeDirectoryHashtag(idea.label);
    const res = onCreateDailyTag({
      tag: formatted,
      label: idea.label,
      description: idea.description,
      expiresMode: 'solo_hoy',
      sectorHint: idea.sectorHint,
      autoAssignToSector: false,
    });
    if (!res.ok) {
      setFormError(res.error || `La etiqueta ${formatted} ya existe.`);
      return;
    }
    const msg = `Etiqueta del día ${formatted} publicada al instante.`;
    setFormSuccess(msg);
    onNotify?.(msg);
  };

  const handlePublishDailyPack = () => {
    setFormError(null);
    const pending = dailySuggestions.filter(
      (idea) =>
        !existingTagSet.has(
          normalizeDirectoryHashtag(idea.label).toLowerCase(),
        ),
    );
    if (pending.length === 0) {
      setFormSuccess('Todas las sugerencias de hoy ya están publicadas.');
      return;
    }
    const batch = pending.slice(0, 3);
    let createdCount = 0;
    batch.forEach((idea) => {
      const formatted = normalizeDirectoryHashtag(idea.label);
      const res = onCreateDailyTag({
        tag: formatted,
        label: idea.label,
        description: idea.description,
        expiresMode: 'solo_hoy',
        sectorHint: idea.sectorHint,
        autoAssignToSector: false,
      });
      if (res.ok) createdCount += 1;
    });
    if (createdCount > 0) {
      const msg = `${createdCount} etiqueta(s) del día generadas y publicadas para ${todayIso}.`;
      setFormSuccess(msg);
      onNotify?.(msg);
    }
  };

  const assignTargetBusinesses = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    return businesses.filter((b) => {
      if (!q) return true;
      return `${b.nombre} ${b.sector} ${b.categoria || ''} ${b.direccion}`
        .toLowerCase()
        .includes(q);
    });
  }, [businesses, assignSearch]);

  const handleToggleBusinessForTag = (
    tag: DirectoryTag,
    businessId: string,
  ) => {
    const currentAssigned = businesses
      .filter((b) => b.tags.includes(tag))
      .map((b) => b.id);
    const nextIds = currentAssigned.includes(businessId)
      ? currentAssigned.filter((id) => id !== businessId)
      : [...currentAssigned, businessId];
    onAssignTagToBusinesses(tag, nextIds);
  };

  const handleAssignTagToWholeSector = (
    tag: DirectoryTag,
    sector: MacroSector,
  ) => {
    const currentAssigned = new Set(
      businesses.filter((b) => b.tags.includes(tag)).map((b) => b.id),
    );
    businesses
      .filter((b) => b.sector === sector)
      .forEach((b) => currentAssigned.add(b.id));
    const nextIds = Array.from(currentAssigned);
    onAssignTagToBusinesses(tag, nextIds);
    onNotify?.(
      `Etiqueta ${tag} asignada a los comercios del sector ${sector} (${nextIds.length} total).`,
    );
  };

  return (
    <section className="space-y-6">
      {/* KPIs del Generador Diario de Etiquetas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B1724]">
            <span>Etiquetas de hoy</span>
            <Calendar className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#6B1724] tabular-nums">
            {stats.createdToday}
          </p>
          <p className="text-[11px] text-slate-500 capitalize">
            {todayFormatted}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#1B4332]">
            <span>Personalizadas activas</span>
            <Tag className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#1B4332] tabular-nums">
            {stats.activeVisible}
          </p>
          <p className="text-[11px] text-slate-500">
            Visibles ahora en el directorio público
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#1D3557]">
            <span>Total en directorio</span>
            <Sparkles className="w-4 h-4 text-[#1D3557]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
            {stats.totalPublicDirectoryTags}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {DIRECTORY_TAGS.length} base + {stats.activeVisible} diarias/propias
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Pausadas / días previos</span>
            <PauseCircle className="w-4 h-4 text-slate-500" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
            {stats.pausedOrExpired}
          </p>
          <p className="text-[11px] text-slate-500">
            Renovables en 1 clic para hoy
          </p>
        </div>
      </div>

      {/* Formulario de creación + Sugerencias automáticas del día */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Crear etiqueta personalizada */}
        <form
          onSubmit={handleSubmitNewTag}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1D3557]">
                Crear Nueva Etiqueta del Día
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Publica etiquetas diarias o permanentes para destacar campañas,
                platos del día, ferias o promociones en Cisneros.
              </p>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 px-2.5 py-1 rounded-lg whitespace-nowrap tabular-nums">
              {todayIso}
            </span>
          </div>

          {formError && (
            <p
              role="alert"
              className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
            >
              {formError}
            </p>
          )}

          {formSuccess && (
            <p
              role="status"
              className="text-xs font-semibold text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-3.5 py-2.5 flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formSuccess}</span>
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="daily-tag-name"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Nombre de la etiqueta *
              </label>
              <input
                id="daily-tag-name"
                type="text"
                value={rawTagInput}
                onChange={(e) => setRawTagInput(e.target.value)}
                placeholder="Ej. Sancocho de Hoy, Promo Café, Feria..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
              />
              {previewTag && (
                <p className="text-[11px] text-slate-600">
                  Se publicará como:{' '}
                  <strong className="text-[#6B1724] font-mono">
                    {previewTag}
                  </strong>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="daily-tag-mode"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Vigencia de la etiqueta
              </label>
              <select
                id="daily-tag-mode"
                value={expiresMode}
                onChange={(e) =>
                  setExpiresMode(
                    e.target.value as 'solo_hoy' | 'permanente',
                  )
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#6B1724]"
              >
                <option value="solo_hoy">
                  Etiqueta del día (destacada solo hoy · {todayIso})
                </option>
                <option value="permanente">
                  Permanente (visible todos los días hasta pausar)
                </option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="daily-tag-sector"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Sector relacionado (opcional)
              </label>
              <select
                id="daily-tag-sector"
                value={sectorHint}
                onChange={(e) =>
                  setSectorHint(e.target.value as MacroSector | 'Todos')
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#6B1724]"
              >
                <option value="Todos">Todos los sectores de Cisneros</option>
                {MACRO_SECTORS.filter((s) => s.id !== 'Todos').map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="daily-tag-desc"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Nota o contexto de campaña (opcional)
              </label>
              <input
                id="daily-tag-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Especial domingo en parque principal"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
              />
            </div>
          </div>

          {sectorHint !== 'Todos' && (
            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-[#F8F9FA] border border-slate-200 cursor-pointer text-xs text-[#1D3557]">
              <input
                type="checkbox"
                checked={autoAssignToSector}
                onChange={(e) => setAutoAssignToSector(e.target.checked)}
                className="w-4 h-4 accent-[#6B1724] rounded"
              />
              <span>
                Asignar automáticamente esta etiqueta a todos los comercios del
                sector <strong>{sectorHint}</strong> (
                {businesses.filter((b) => b.sector === sectorHint).length}{' '}
                locales)
              </span>
            </label>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[42px]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Publicar etiqueta</span>
            </button>
          </div>
        </form>

        {/* Sugerencias inteligentes del día en 1 clic */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#1D3557] flex items-center gap-1.5">
                  <Sparkles
                    className="w-4 h-4 text-[#6B1724]"
                    aria-hidden="true"
                  />
                  <span>Sugerencias para Hoy</span>
                </h3>
                <p className="text-xs text-slate-600">
                  Rotan automáticamente cada día según la jornada comercial en
                  Cisneros.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePublishDailyPack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Generar lote del día</span>
              </button>
            </div>

            <div className="space-y-2">
              {dailySuggestions.map((idea) => {
                const formatted = normalizeDirectoryHashtag(idea.label);
                const alreadyExists = existingTagSet.has(
                  formatted.toLowerCase(),
                );
                return (
                  <div
                    key={idea.label}
                    className="p-3 rounded-lg border border-slate-200 bg-[#F8F9FA] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1D3557] font-mono">
                        {formatted}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {idea.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyExists}
                      onClick={() => handlePublishSuggestion(idea)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 whitespace-nowrap transition-colors ${
                        alreadyExists
                          ? 'bg-emerald-50 text-[#1B4332] border border-[#1B4332]/25 cursor-default'
                          : 'bg-white border border-slate-300 text-[#6B1724] hover:bg-rose-50 hover:border-[#6B1724]/40'
                      }`}
                    >
                      {alreadyExists ? (
                        <>
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Publicada</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          <span>Publicar hoy</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Listado de etiquetas creadas por administración + asignación a comercios */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#1D3557]">
              Etiquetas Generadas por Administración ({dailyTags.length})
            </h3>
            <p className="text-xs text-slate-600">
              Activa, pausa, renueva para hoy o asigna cualquier etiqueta a los
              comercios participantes en 1 clic.
            </p>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar etiquetas generadas"
          >
            {[
              { id: 'todas' as const, label: `Todas (${dailyTags.length})` },
              {
                id: 'hoy' as const,
                label: `Hoy (${stats.createdToday})`,
              },
              {
                id: 'permanentes' as const,
                label: `Permanentes (${dailyTags.filter((t) => t.expiresMode === 'permanente').length})`,
              },
              {
                id: 'pausadas' as const,
                label: `Pausadas/Previas (${stats.pausedOrExpired})`,
              },
            ].map((f) => {
              const active = listFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setListFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1D3557] text-white border-[#1D3557]'
                      : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:border-[#1D3557]/40'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredDailyTags.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center space-y-2 bg-[#F8F9FA]">
            <p className="text-sm font-semibold text-[#1D3557]">
              {dailyTags.length === 0
                ? 'Aún no has creado etiquetas diarias personalizadas.'
                : 'No hay etiquetas en esta vista filtrada.'}
            </p>
            <p className="text-xs text-slate-500">
              Crea una etiqueta arriba o usa "Generar lote del día" para
              publicar nuevas etiquetas hoy en el directorio.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredDailyTags.map((item) => {
              const isTodayTag = item.activeDateIso === todayIso;
              const isExpiredDaily =
                item.expiresMode === 'solo_hoy' && !isTodayTag;
              const isLiveNow = item.active && !isExpiredDaily;
              const assignedCount = tagUsageCounts.get(item.tag) ?? 0;
              const isAssignOpen = assigningTag === item.tag;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 space-y-3 transition-colors ${
                    isLiveNow
                      ? 'border-slate-200 bg-white'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#6B1724]">
                          {item.tag}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                            isLiveNow
                              ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                              : isExpiredDaily
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          {isLiveNow
                            ? item.expiresMode === 'solo_hoy'
                              ? `Activa hoy · ${item.activeDateIso}`
                              : 'Permanente activa'
                            : isExpiredDaily
                              ? `Jornada anterior · ${item.activeDateIso}`
                              : 'Pausada'}
                        </span>
                        {item.sectorHint && item.sectorHint !== 'Todos' && (
                          <span className="text-[11px] font-semibold text-[#1D3557]">
                            · Sector: {item.sectorHint}
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          · {assignedCount} comercio(s)
                        </span>
                      </div>

                      {item.description && (
                        <p className="text-xs text-slate-600">
                          {item.description}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500">
                        Creada: {item.createdAt} · Por: {item.createdBy}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setAssignSearch('');
                          setAssigningTag((prev) =>
                            prev === item.tag ? null : item.tag,
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                          isAssignOpen
                            ? 'bg-[#1D3557] text-white border-[#1D3557]'
                            : 'bg-[#F8F9FA] text-[#1D3557] border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <Store className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isAssignOpen
                            ? 'Cerrar comercios'
                            : `Asignar comercios (${assignedCount})`}
                        </span>
                      </button>

                      {isExpiredDaily && (
                        <button
                          type="button"
                          onClick={() => {
                            onRenewDailyTagForToday(item.id);
                            onNotify?.(
                              `Etiqueta ${item.tag} renovada y activada para hoy (${todayIso}).`,
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Renovar para hoy</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onToggleDailyTagActive(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
                      >
                        {item.active ? (
                          <>
                            <PauseCircle
                              className="w-3.5 h-3.5 text-amber-700"
                              aria-hidden="true"
                            />
                            <span>Pausar</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle
                              className="w-3.5 h-3.5 text-[#1B4332]"
                              aria-hidden="true"
                            />
                            <span>Activar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteDailyTag(item.id)}
                        aria-label={`Eliminar etiqueta ${item.tag}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-[#6B1724] transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>

                  {/* Panel expandible para asignar esta etiqueta a comercios específicos o por sector */}
                  {isAssignOpen && (
                    <div className="pt-3 border-t border-slate-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="relative flex-1 max-w-md">
                          <Search
                            className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            value={assignSearch}
                            onChange={(e) => setAssignSearch(e.target.value)}
                            placeholder="Buscar comercio para asignar esta etiqueta..."
                            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-[#F8F9FA]"
                          />
                        </div>

                        {item.sectorHint && item.sectorHint !== 'Todos' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAssignTagToWholeSector(
                                item.tag,
                                item.sectorHint as MacroSector,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-[11px] font-semibold whitespace-nowrap self-start sm:self-center"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>
                              Asignar a todo {item.sectorHint}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                        {assignTargetBusinesses.slice(0, 60).map((biz) => {
                          const hasTag = biz.tags.includes(item.tag);
                          return (
                            <label
                              key={biz.id}
                              className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                hasTag
                                  ? 'bg-rose-50/70 border-[#6B1724]/35 text-[#1D3557]'
                                  : 'bg-[#F8F9FA] border-slate-200 text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={hasTag}
                                onChange={() =>
                                  handleToggleBusinessForTag(item.tag, biz.id)
                                }
                                className="w-3.5 h-3.5 accent-[#6B1724] shrink-0"
                              />
                              <span className="truncate font-medium">
                                {biz.nombre}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Referencia de etiquetas base del sistema */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1D3557]">
            Etiquetas Base Permanentes del Directorio ({DIRECTORY_TAGS.length})
          </h3>
          <p className="text-xs text-slate-500">
            Siempre disponibles como estructura principal del ecosistema
            Cisneros.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {DIRECTORY_TAGS.map((baseTag) => (
            <span
              key={baseTag}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8F9FA] text-xs font-semibold text-[#1D3557]"
            >
              <span>{baseTag}</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({tagUsageCounts.get(baseTag) ?? 0})
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
