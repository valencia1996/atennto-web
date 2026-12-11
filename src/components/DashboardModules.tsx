import { useEffect, useRef, useState, type FormEvent } from 'react';
import imgFondaCafe from '../assets/images/biz_fonda_cafe_1794939495246.jpg';
import imgHeroRailroad from '../assets/images/hero_cisneros_railroad_1794938401763.jpg';
import imgCharcosNus from '../assets/images/biz_charcos_nus_1794939496720.jpg';
import imgHotelNus from '../assets/images/biz_hotel_nus_1794939496413.jpg';
import imgComercioTaller from '../assets/images/biz_comercio_taller_1794939496970.jpg';
import imgAquiFue from '../assets/images/ecosistema_aqui_fue_1794938402836.jpg';
import {
  Lock,
  ArrowUpRight,
  Plus,
  Trash2,
  CheckCircle2,
  Send,
  AlertTriangle,
  MessageSquare,
  ImagePlus,
  RotateCcw,
  MapPin,
  Clock,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import {
  KYB_PENDING_MAX_ITEM_PRICE_COP,
  PAYMENT_METHOD_LABELS,
  formatCop,
  isBusinessPendingKyb,
  parseCopPrice,
  type BrandColors,
  type BusinessPlan,
  type BusinessRating,
  type BusinessRecord,
  type CatalogItem,
  type ErpData,
  type OmnichannelMessage,
  type OrderRecord,
  type OrderStatus,
  type SocialLinks,
} from '../data/directory';
import {
  COCO_AVATARS,
  COCO_CISNEROS_SCENE,
  normalizeCocoMood,
  type CocoMood,
} from '../data/cocoAvatars';
import { apiAskCocoAdvisor } from '../utils/apiClient';
import { ResilientImage } from './ResilientImage';
import { CocoRubberStamp } from './CocoStamp';
import { getOrderBreakdown } from '../utils/dispatchRouting';

interface LockedFeatureCardProps {
  featureName: string;
  requiredPlan: 'Parcero' | 'Socio' | 'Padrino';
  requiredPrice: string;
  benefits: string[];
  onUpgradeClick: () => void;
}

export function LockedFeatureCard({
  featureName,
  requiredPlan,
  requiredPrice,
  benefits,
  onUpgradeClick,
}: LockedFeatureCardProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-lg bg-[#6B1724]/10 text-[#6B1724] flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#6B1724]">
            Disponible desde Plan {requiredPlan} ({requiredPrice})
          </p>
          <h3 className="font-display text-xl font-bold text-[#1D3557]">
            Desbloquea {featureName} para tu negocio
          </h3>
        </div>
      </div>

      <ul className="space-y-2 text-sm text-slate-600 border-t border-b border-slate-100 py-4">
        {benefits.map((b) => (
          <li key={b} className="flex items-start gap-2">
            <span className="text-[#1B4332] font-bold">•</span>
            <span>{b}</span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onUpgradeClick}
        className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors min-h-[44px]"
      >
        <span>Subir a Plan {requiredPlan} ahora</span>
        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

type ModuleSaveResult = { ok: boolean; error?: string } | void;

/* ---------- TAB: REDES SOCIALES (Parcero+) ---------- */
export function SocialsTabPanel({
  business,
  onSaveRedes,
}: {
  business: BusinessRecord;
  onSaveRedes: (redes: SocialLinks) => Promise<ModuleSaveResult> | void;
}) {
  const [instagram, setInstagram] = useState(business.redes?.instagram || '');
  const [facebook, setFacebook] = useState(business.redes?.facebook || '');
  const [tiktok, setTiktok] = useState(business.redes?.tiktok || '');
  const [web, setWeb] = useState(business.redes?.web || '');
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaved(false);
    const result = await onSaveRedes({
      instagram: instagram.trim() || undefined,
      facebook: facebook.trim() || undefined,
      tiktok: tiktok.trim() || undefined,
      web: web.trim() || undefined,
    });
    if (result && result.ok === false) {
      setSaveError(
        result.error || 'No se pudieron guardar los enlaces de redes en el servidor.',
      );
      return;
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2600);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-3xl space-y-5"
    >
      <div>
        <h2 className="font-display text-xl font-bold text-[#1D3557]">
          Botones Directos a Redes Sociales
        </h2>
        <p className="text-sm text-slate-600">
          Estos enlaces aparecen en tu tarjeta y ficha pública del directorio
          para llevar visitantes directo a tus canales.
        </p>
      </div>

      {saveError && (
        <div
          role="alert"
          className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-4 py-2.5 font-medium"
        >
          {saveError}
        </div>
      )}

      {saved && (
        <div
          role="status"
          className="flex items-center gap-2 text-xs sm:text-sm text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-4 py-2.5 font-medium"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Enlaces de redes actualizados en la vitrina pública.</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label
            htmlFor="red-ig"
            className="block text-xs font-semibold text-[#1D3557]"
          >
            Instagram (URL completa)
          </label>
          <input
            id="red-ig"
            type="url"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            placeholder="https://instagram.com/tunegocio"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="red-fb"
            className="block text-xs font-semibold text-[#1D3557]"
          >
            Facebook (URL completa)
          </label>
          <input
            id="red-fb"
            type="url"
            value={facebook}
            onChange={(e) => setFacebook(e.target.value)}
            placeholder="https://facebook.com/tunegocio"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="red-tt"
            className="block text-xs font-semibold text-[#1D3557]"
          >
            TikTok (URL completa)
          </label>
          <input
            id="red-tt"
            type="url"
            value={tiktok}
            onChange={(e) => setTiktok(e.target.value)}
            placeholder="https://tiktok.com/@tunegocio"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="red-web"
            className="block text-xs font-semibold text-[#1D3557]"
          >
            Sitio Web propio
          </label>
          <input
            id="red-web"
            type="url"
            value={web}
            onChange={(e) => setWeb(e.target.value)}
            placeholder="https://tunegocio.co"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        className="px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-semibold min-h-[44px]"
      >
        Guardar redes en mi vitrina
      </button>
    </form>
  );
}

/* ---------- TAB: MARCA Y COLORES (Parcero+) ---------- */
const BRAND_PRESETS: Array<{ label: string; colors: BrandColors }> = [
  { label: 'Vinotinto Clásico', colors: { primary: '#6B1724', accent: '#1B4332' } },
  { label: 'Café del Nus', colors: { primary: '#5C3A21', accent: '#2D6A4F' } },
  { label: 'Azul Cordillera', colors: { primary: '#1D3557', accent: '#457B9D' } },
  { label: 'Verde Montaña', colors: { primary: '#1B4332', accent: '#6B1724' } },
];

export function BrandTabPanel({
  business,
  onSaveColors,
}: {
  business: BusinessRecord;
  onSaveColors: (colors: BrandColors) => Promise<ModuleSaveResult> | void;
}) {
  const [primary, setPrimary] = useState(
    business.brandColors?.primary || '#6B1724',
  );
  const [accent, setAccent] = useState(
    business.brandColors?.accent || '#1B4332',
  );
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaved(false);
    const result = await onSaveColors({ primary, accent });
    if (result && result.ok === false) {
      setSaveError(
        result.error || 'No se pudieron guardar los colores de marca en el servidor.',
      );
      return;
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2600);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-xl font-bold text-[#1D3557]">
            Colores Personalizados de Marca
          </h2>
          <p className="text-sm text-slate-600">
            Tu tarjeta y tu ficha pública en ATENNTO reflejarán los colores de
            tu negocio.
          </p>
        </div>

        {saveError && (
          <div
            role="alert"
            className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-4 py-2.5 font-medium"
          >
            {saveError}
          </div>
        )}

        {saved && (
          <div
            role="status"
            className="flex items-center gap-2 text-xs sm:text-sm text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-4 py-2.5 font-medium"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Colores de marca aplicados a tu ficha pública.</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="brand-primary"
              className="block text-xs font-semibold text-[#1D3557]"
            >
              Color Principal
            </label>
            <div className="flex items-center gap-2">
              <input
                id="brand-primary"
                type="color"
                value={primary}
                onChange={(e) => setPrimary(e.target.value)}
                className="w-11 h-10 rounded border border-slate-300 cursor-pointer"
              />
              <span className="font-mono text-xs text-slate-600 uppercase">
                {primary}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="brand-accent"
              className="block text-xs font-semibold text-[#1D3557]"
            >
              Color Secundario / Botones
            </label>
            <div className="flex items-center gap-2">
              <input
                id="brand-accent"
                type="color"
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
                className="w-11 h-10 rounded border border-slate-300 cursor-pointer"
              />
              <span className="font-mono text-xs text-slate-600 uppercase">
                {accent}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-600">
            Paletas sugeridas:
          </p>
          <div className="flex flex-wrap gap-2">
            {BRAND_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setPrimary(preset.colors.primary);
                  setAccent(preset.colors.accent);
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-medium text-slate-700"
              >
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: preset.colors.primary }}
                />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold min-h-[44px]"
        >
          Aplicar colores a mi marca
        </button>
      </form>

      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <p className="text-xs font-semibold text-slate-500">
          Vista previa en vitrina pública
        </p>
        <div
          className="rounded-xl border-2 overflow-hidden bg-white"
          style={{ borderColor: primary }}
        >
          <div className="h-2 w-full" style={{ backgroundColor: primary }} />
          <div className="p-4 space-y-2">
            <p className="text-xs font-semibold" style={{ color: accent }}>
              {business.sector}
            </p>
            <h3
              className="font-display text-lg font-bold"
              style={{ color: primary }}
            >
              {business.nombre}
            </h3>
            <p className="text-xs text-slate-600">{business.direccion}</p>
            <div className="pt-2">
              <span
                className="inline-block px-3 py-1.5 rounded-lg text-white text-xs font-semibold"
                style={{ backgroundColor: accent }}
              >
                Botón con tu identidad
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- TAB: CATÁLOGO CRUD (Parcero+, máx 3 fotos c/u) ---------- */
const REGIONAL_GALLERY_PHOTOS = [
  {
    label: 'Café y Desayuno',
    url: imgFondaCafe,
  },
  {
    label: 'Estación y Rieles',
    url: imgHeroRailroad,
  },
  {
    label: 'Charcos del Nus',
    url: imgCharcosNus,
  },
  {
    label: 'Habitación Boutique',
    url: imgHotelNus,
  },
  {
    label: 'Ferretería y Taller',
    url: imgComercioTaller,
  },
  {
    label: 'Tienda y Domicilios',
    url: imgAquiFue,
  },
];

export function CatalogTabPanel({
  business,
  onSaveCatalog,
}: {
  business: BusinessRecord;
  onSaveCatalog: (catalog: CatalogItem[]) => Promise<ModuleSaveResult> | void;
}) {
  const items = business.catalog ?? [];
  const [offerType, setOfferType] = useState<'PRODUCTO_FISICO' | 'SERVICIO_CITA'>('PRODUCTO_FISICO');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [precio, setPrecio] = useState('');
  const [escala, setEscala] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [enLocal, setEnLocal] = useState(true);
  const [aDomicilio, setADomicilio] = useState(true);
  const [homeServiceExtraCop, setHomeServiceExtraCop] = useState('0');
  const [fotos, setFotos] = useState<string[]>(
    business.foto ? [business.foto] : [],
  );
  const [error, setError] = useState<string | null>(null);

  const canDirectSell = business.plan === 'socio' || business.plan === 'padrino';
  const isPendingKyb = isBusinessPendingKyb(business);

  const handleTogglePhoto = (url: string) => {
    setError(null);
    if (fotos.includes(url)) {
      setFotos((prev) => prev.filter((f) => f !== url));
    } else if (fotos.length >= 3) {
      setError('Máximo 3 fotos por producto o servicio.');
    } else {
      setFotos((prev) => [...prev, url]);
    }
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (nombre.trim().length < 2 || precio.trim().length < 2) {
      setError('Ingresa el nombre y el precio o escala del ítem.');
      return;
    }

    if (offerType === 'SERVICIO_CITA' && !enLocal && !aDomicilio) {
      setError('Activa al menos una modalidad: En local o A domicilio.');
      return;
    }

    if (isPendingKyb) {
      const parsedAmount = parseCopPrice(precio.trim());
      if (parsedAmount > KYB_PENDING_MAX_ITEM_PRICE_COP) {
        setError(
          `Tu comercio está en proceso de verificación KYB. No puedes publicar productos superiores a ${formatCop(KYB_PENDING_MAX_ITEM_PRICE_COP)} hasta ser auditado y aprobado por ATENNTO.`,
        );
        return;
      }
    }

    const parsedDuration = Math.max(15, Number.parseInt(durationMinutes, 10) || 45);
    const parsedExtra = Math.max(0, Number.parseInt(homeServiceExtraCop, 10) || 0);

    const newItem: CatalogItem = {
      id: `cat-${Date.now()}`,
      nombre: nombre.trim(),
      descripcion:
        descripcion.trim() ||
        (offerType === 'SERVICIO_CITA'
          ? 'Servicio profesional con cita previa en Cisneros.'
          : 'Disponible en nuestro local de Cisneros.'),
      precio: precio.trim(),
      escala:
        escala.trim() ||
        (offerType === 'SERVICIO_CITA' ? `Sesión ${parsedDuration} min` : undefined),
      fotos: fotos.slice(0, 3),
      offerType,
      ...(offerType === 'SERVICIO_CITA'
        ? {
            durationMinutes: parsedDuration,
            simultaneousCapacity: 1,
            serviceModalities: {
              enLocal,
              aDomicilio,
            },
            homeServiceExtraCop: parsedExtra > 0 ? parsedExtra : undefined,
          }
        : {}),
    };

    const result = await onSaveCatalog([newItem, ...items]);
    if (result && result.ok === false) {
      setError(
        result.error || 'No se pudo guardar el ítem del catálogo en el servidor.',
      );
      return;
    }
    setNombre('');
    setDescripcion('');
    setPrecio('');
    setEscala('');
    setDurationMinutes('45');
    setHomeServiceExtraCop('0');
    setFotos(business.foto ? [business.foto] : []);
  };

  const handleDeleteItem = async (id: string) => {
    setError(null);
    const result = await onSaveCatalog(items.filter((i) => i.id !== id));
    if (result && result.ok === false) {
      setError(
        result.error || 'No se pudo eliminar el ítem del catálogo en el servidor.',
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#1D3557]">
            Catálogo de Productos y Servicios ({items.length})
          </h2>
          <p className="text-sm text-slate-600">
            {canDirectSell
              ? 'Tu plan habilita el botón "Pedir / Comprar" directamente sobre cada ítem.'
              : 'En Plan Parcero tu catálogo es una vitrina informativa (hasta 3 fotos por ítem, sin venta directa).'}
          </p>
        </div>
        {isPendingKyb && (
          <div className="bg-amber-50 border border-amber-300 rounded-lg px-3.5 py-2 text-xs font-semibold text-amber-950 shrink-0">
            Verificación pendiente · Tope máx.{' '}
            <span className="font-mono tabular-nums">
              {formatCop(KYB_PENDING_MAX_ITEM_PRICE_COP)}
            </span>{' '}
            por producto
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAddItem}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit"
          noValidate
        >
          <h3 className="font-display text-lg font-bold text-[#1D3557]">
            Agregar producto o servicio
          </h3>

          {error && (
            <p
              role="alert"
              className="text-xs text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#1D3557]">
              Tipo de oferta *
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOfferType('PRODUCTO_FISICO')}
                className={`px-3 py-2 rounded-lg border text-xs font-bold transition-colors ${
                  offerType === 'PRODUCTO_FISICO'
                    ? 'bg-[#6B1724] text-white border-[#6B1724]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Producto físico
              </button>
              <button
                type="button"
                onClick={() => setOfferType('SERVICIO_CITA')}
                className={`px-3 py-2 rounded-lg border text-xs font-bold transition-colors ${
                  offerType === 'SERVICIO_CITA'
                    ? 'bg-[#1B4332] text-white border-[#1B4332]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Servicio con cita
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="cat-name"
              className="block text-xs font-semibold text-[#1D3557]"
            >
              {offerType === 'SERVICIO_CITA'
                ? 'Nombre del servicio *'
                : 'Nombre del producto o servicio *'}
            </label>
            <input
              id="cat-name"
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder={
                offerType === 'SERVICIO_CITA'
                  ? 'Ej. Corte + Barba o Valoración Odontológica'
                  : 'Ej. Bandeja Montañera'
              }
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          {offerType === 'SERVICIO_CITA' && (
            <div className="rounded-xl bg-[#F9F8F6] border border-slate-200 p-3.5 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="cat-duration"
                    className="block text-[11px] font-semibold text-[#1D3557]"
                  >
                    Duración (minutos)
                  </label>
                  <input
                    id="cat-duration"
                    type="number"
                    min={15}
                    max={240}
                    step={15}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="cat-home-extra"
                    className="block text-[11px] font-semibold text-[#1D3557]"
                  >
                    Recargo extra domicilio
                  </label>
                  <input
                    id="cat-home-extra"
                    type="number"
                    min={0}
                    step={1000}
                    value={homeServiceExtraCop}
                    onChange={(e) => setHomeServiceExtraCop(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1D3557] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enLocal}
                    onChange={(e) => setEnLocal(e.target.checked)}
                    className="accent-[#6B1724]"
                  />
                  <span>Atención en local</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1B4332] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aDomicilio}
                    onChange={(e) => setADomicilio(e.target.checked)}
                    className="accent-[#1B4332]"
                  />
                  <span>Atención a domicilio</span>
                </label>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="cat-price"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Precio o rango *
              </label>
              <input
                id="cat-price"
                type="text"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                placeholder="$28.000 COP"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="cat-scale"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Escala / Unidad
              </label>
              <input
                id="cat-scale"
                type="text"
                value={escala}
                onChange={(e) => setEscala(e.target.value)}
                placeholder="Por porción / hora"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="cat-desc"
              className="block text-xs font-semibold text-[#1D3557]"
            >
              Descripción
            </label>
            <textarea
              id="cat-desc"
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Detalles, ingredientes o qué incluye..."
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1D3557] inline-flex items-center gap-1">
                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fotos del ítem ({fotos.length}/3 máx.)</span>
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {REGIONAL_GALLERY_PHOTOS.map((opt) => {
                const picked = fotos.includes(opt.url);
                return (
                  <button
                    key={opt.url}
                    type="button"
                    onClick={() => handleTogglePhoto(opt.url)}
                    className={`rounded-lg overflow-hidden border-2 text-left transition-all ${
                      picked
                        ? 'border-[#6B1724] ring-1 ring-[#6B1724]'
                        : 'border-slate-200 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-slate-100">
                      <ResilientImage
                        src={opt.url}
                        alt={opt.label}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="text-[10px] font-medium px-1.5 py-1 truncate bg-white">
                      {opt.label}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold min-h-[44px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Agregar al catálogo</span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {items.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
              Aún no tienes ítems en tu catálogo. Agrega el primero desde el
              formulario.
            </div>
          ) : (
            items.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="font-display text-base font-bold text-[#1D3557]">
                        {item.nombre}
                      </h4>
                      {item.offerType === 'SERVICIO_CITA' && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-[#1B4332] border border-emerald-200">
                          Cita previa · {item.durationMinutes || 45} min
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono font-semibold text-[#1B4332]">
                      {item.precio}
                      {item.escala ? ` · ${item.escala}` : ''}
                    </p>
                    {item.offerType === 'SERVICIO_CITA' && (
                      <p className="text-[11px] font-semibold text-slate-600">
                        Modalidad:{' '}
                        {[
                          item.serviceModalities?.enLocal !== false ? 'En local' : null,
                          item.serviceModalities?.aDomicilio ? 'A domicilio' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    <p className="text-sm text-slate-600">{item.descripcion}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id)}
                    aria-label={`Eliminar ${item.nombre}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-[#6B1724] hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {item.fotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {item.fotos.slice(0, 3).map((fotoUrl, i) => (
                      <div
                        key={`${item.id}-${i}`}
                        className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                      >
                        <ResilientImage
                          src={fotoUrl}
                          alt={`${item.nombre} ${i + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- TAB: GESTIÓN DE PEDIDOS & OMNICANALIDAD (Socio+ / Padrino) ---------- */
const NEXT_STATUS_ACTION: Partial<
  Record<OrderStatus, { next: OrderStatus; label: string; colorClass: string }>
> = {
  'Despacho Solicitado': {
    next: 'En Preparación',
    label: 'Alistar comanda',
    colorClass: 'bg-[#6B1724] hover:bg-[#58121D] text-white',
  },
  Recibido: {
    next: 'En Preparación',
    label: 'Alistar comanda',
    colorClass: 'bg-[#6B1724] hover:bg-[#58121D] text-white',
  },
  Aceptado: {
    next: 'En Preparación',
    label: 'En preparación',
    colorClass: 'bg-[#6B1724] hover:bg-[#58121D] text-white',
  },
  'En Preparación': {
    next: 'Listo / En Camino',
    label: 'Listo para mandadero',
    colorClass: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  'Listo / En Camino': {
    next: 'Entregado',
    label: 'Marcar Entregado y Pagado',
    colorClass: 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white',
  },
};

export function SalesTabPanel({
  business,
  orders,
  ratings,
  omnichannelMessages,
  onUpdateOrderStatus,
  onInspectOrderTracker: _onInspectOrderTracker,
  onSaveAdHeadline,
  onUpdateOmnichannelMessage,
  onUpgradeToPadrino,
}: {
  business: BusinessRecord;
  orders: OrderRecord[];
  ratings: BusinessRating[];
  omnichannelMessages: OmnichannelMessage[];
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onInspectOrderTracker: (orderId: string) => void;
  onSaveAdHeadline: (headline: string) => Promise<ModuleSaveResult> | void;
  onUpdateOmnichannelMessage: (msg: OmnichannelMessage) => void;
  onUpgradeToPadrino: () => void;
}) {
  const [adHeadline, setAdHeadline] = useState(
    business.adHeadline || business.descripcion,
  );
  const [adSaved, setAdSaved] = useState(false);
  const [draftLoadingId, setDraftLoadingId] = useState<string | null>(null);
  const [omniError, setOmniError] = useState<string | null>(null);

  const isPadrino = business.plan === 'padrino';

  // Privacidad estricta del comerciante: filtrar SOLO pedidos de su propia tienda
  const ownStoreOrders = orders.filter((o) => o.businessId === business.id);

  // Ordenar cola operativa: activos antes que entregados, prioridad Alta primero, luego hora de llegada más reciente
  const sortedComanda = [...ownStoreOrders].sort((a, b) => {
    const aDone = a.status === 'Entregado' ? 1 : 0;
    const bDone = b.status === 'Entregado' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    const aPrio = a.priority === 'Alta' ? 0 : 1;
    const bPrio = b.priority === 'Alta' ? 0 : 1;
    if (aPrio !== bPrio) return aPrio - bPrio;
    return (b.createdAtTs ?? 0) - (a.createdAtTs ?? 0);
  });

  const handleSaveAd = async (e: FormEvent) => {
    e.preventDefault();
    setOmniError(null);
    setAdSaved(false);
    const result = await onSaveAdHeadline(adHeadline.trim());
    if (result && result.ok === false) {
      setOmniError(
        result.error || 'No se pudo guardar el mensaje destacado en el servidor.',
      );
      return;
    }
    setAdSaved(true);
    window.setTimeout(() => setAdSaved(false), 2500);
  };

  const handleGenerateCocoDraft = async (msg: OmnichannelMessage) => {
    setOmniError(null);
    setDraftLoadingId(msg.id);
    try {
      const parsed = await apiAskCocoAdvisor({
        message: `Redacta una respuesta corta, cálida (paisa y amable) y vendedora para responder este mensaje que llegó por ${msg.channel} de ${msg.sender}: "${msg.text}"`,
        history: [],
        businessContext: {
          nombre: business.nombre,
          sector: business.sector,
          horario: business.horario,
          catalogo: business.catalog?.map((c) => `${c.nombre} (${c.precio})`),
        },
      });
      if (!parsed.ok || !parsed.reply) {
        throw new Error(
          parsed.error || 'No fue posible generar la respuesta.',
        );
      }
      onUpdateOmnichannelMessage({
        ...msg,
        cocoDraft: parsed.reply,
      });
    } catch (err) {
      setOmniError(
        err instanceof Error ? err.message : 'Error generando borrador.',
      );
    } finally {
      setDraftLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tablero Operativo tipo Comanda / Cola */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[#1D3557]">
              Comandas / Pedidos Recibidos ({ownStoreOrders.length})
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Vista privada de tu comercio: solo ves los productos de{' '}
              <strong>{business.nombre}</strong> y los datos esenciales del
              cliente para preparación y despacho.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#1B4332]">
            {ownStoreOrders.filter((o) => o.status !== 'Entregado').length}{' '}
            activos en cola
          </span>
        </div>

        {sortedComanda.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Aún no hay pedidos directos registrados para este comercio.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {sortedComanda.map((ord) => {
              const nextAction = NEXT_STATUS_ACTION[ord.status];
              const orderRating = ratings.find((r) => r.orderId === ord.id);
              const breakdown = getOrderBreakdown(ord);

              return (
                <article
                  key={ord.id}
                  className={`rounded-xl border p-4 sm:p-5 space-y-3.5 transition-colors ${
                    ord.status === 'Entregado'
                      ? 'bg-[#F8F9FA] border-slate-200'
                      : ord.priority === 'Alta'
                        ? 'bg-white border-[#6B1724]/50 shadow-sm'
                        : 'bg-white border-slate-200 shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#1D3557] text-white">
                          {ord.code}
                        </span>
                        {ord.priority === 'Alta' &&
                          ord.status !== 'Entregado' && (
                            <span className="font-semibold text-[#6B1724]">
                              Prioridad Alta
                            </span>
                          )}
                        <span
                          className={`font-semibold px-2 py-0.5 rounded ${
                            ord.status === 'Entregado' || ord.paidOnDelivery
                              ? 'bg-emerald-50 text-[#1B4332]'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {ord.status === 'Entregado' || ord.paidOnDelivery
                            ? 'Entregado y Pagado'
                            : 'Pago Contra Entrega'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[#1A1D20]">
                        {ord.itemName} (x{ord.quantity})
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono text-base font-bold text-[#1B4332] tabular-nums">
                        {formatCop(breakdown.productsSubtotal)}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        100% tu local · {ord.status}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1 border-t border-slate-100 pt-2.5">
                    <p className="flex items-center gap-1.5">
                      <Clock
                        className="w-3.5 h-3.5 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{ord.customerName}</strong> ({ord.customerPhone}) ·{' '}
                        {ord.createdAt}
                      </span>
                    </p>
                    <p className="flex items-start gap-1.5">
                      <MapPin
                        className="w-3.5 h-3.5 text-[#6B1724] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        {ord.deliveryZone ? `${ord.deliveryZone} — ` : ''}
                        {ord.customerAddress}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-500">
                      <ShieldCheck
                        className="w-3.5 h-3.5 text-[#1B4332] shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {PAYMENT_METHOD_LABELS[ord.paymentMethod]}
                        {ord.paymentMethod === 'contra_entrega' &&
                        ord.cashGivenAmount
                          ? ` (billete ${formatCop(ord.cashGivenAmount)})`
                          : ''}
                      </span>
                    </p>
                    {ord.notes && (
                      <p className="text-slate-500 italic">
                        Nota: {ord.notes}
                      </p>
                    )}
                  </div>

                  {(() => {
                    // Privacidad Carriel: aislar ÚNICAMENTE los productos pertenecientes a este comercio
                    const scopedPockets = (ord.bolsillos ?? [])
                      .map((b) => ({
                        ...b,
                        items: b.items.filter(
                          (it) =>
                            !it.comercioId || it.comercioId === business.id,
                        ),
                      }))
                      .filter((b) => b.items.length > 0);
                    if (scopedPockets.length === 0) return null;
                    return (
                      <div className="bg-[#FAF6F0] border border-[#8C4A27]/25 rounded-lg p-3 space-y-2">
                        <p className="text-[11px] font-bold text-[#5C2E14]">
                          Productos de tu local en el Carriel (
                          {scopedPockets.length} bolsillo
                          {scopedPockets.length === 1 ? '' : 's'})
                        </p>
                        <div className="space-y-1.5">
                          {scopedPockets.map((b) => (
                            <div
                              key={b.bolsilloId}
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#1D3557]">
                                  {b.bolsilloIcono} {b.bolsilloNombre}
                                </span>
                                <span className="text-[11px] text-[#1B4332] font-semibold">
                                  {b.zonaLabel}
                                </span>
                              </div>
                              <ul className="text-[11px] text-slate-600 space-y-0.5">
                                {b.items.map((it, idx) => (
                                  <li
                                    key={`${b.bolsilloId}-${it.productoId}-${idx}`}
                                    className="flex justify-between gap-2"
                                  >
                                    <span className="truncate">
                                      • {it.nombre} (x{it.cantidad})
                                    </span>
                                    <span className="font-mono tabular-nums shrink-0">
                                      {formatCop(it.unitAmount * it.cantidad)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {orderRating && (
                    <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg p-2.5">
                      <CocoRubberStamp score={orderRating.score} size="sm" />
                      <div className="text-xs min-w-0">
                        <p className="font-bold text-[#1D3557]">
                          Sello COCO del cliente (solo lectura)
                        </p>
                        {orderRating.comment && (
                          <p className="text-slate-600 truncate">
                            “{orderRating.comment}”
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {nextAction ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateOrderStatus(ord.id, nextAction.next)
                        }
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors min-h-[40px] ${nextAction.colorClass}`}
                      >
                        <span>{nextAction.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332]">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {ord.customerConfirmed
                            ? 'Confirmado por el cliente'
                            : 'Entregado (esperando confirmación cliente)'}
                        </span>
                      </span>
                    )}

                    {/* Privacidad logística: el comerciante no accede a la ruta GPS completa del mandadero */}
                    <span className="text-[11px] font-semibold text-slate-500">
                      {ord.status === 'Listo / En Camino'
                        ? 'En despacho con Aquí Fue'
                        : ord.status === 'Entregado'
                          ? 'Despacho completado'
                          : 'Flujo: Aceptar → En preparación → Listo para despacho'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Espacio destacado publicidad ATENNTO */}
      <form
        onSubmit={handleSaveAd}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D3557]">
              Espacio Destacado en Publicidad General de ATENNTO
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Tu titular aparece en el bloque superior de la vitrina pública.
            </p>
          </div>
          {adSaved && (
            <span className="text-xs font-semibold text-[#1B4332]">
              Anuncio actualizado
            </span>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={adHeadline}
            onChange={(e) => setAdHeadline(e.target.value)}
            className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
            placeholder="Titular promocional destacado..."
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold shrink-0"
          >
            Actualizar anuncio
          </button>
        </div>
      </form>


      {/* Integración Omnicanal COCO IA: Exclusivo Padrino */}
      {isPadrino ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#1B4332]">
                Exclusivo Plan Padrino · COCO IA
              </p>
              <h3 className="font-display text-lg font-bold text-[#1D3557]">
                Bandeja Omnicanal (WhatsApp, Instagram y Facebook)
              </h3>
            </div>
          </div>

          {omniError && (
            <p
              role="alert"
              className="text-xs text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
            >
              {omniError}
            </p>
          )}

          {omnichannelMessages.length === 0 ? (
            <p className="text-sm text-slate-500">
              No hay mensajes pendientes en tus canales conectados.
            </p>
          ) : (
            <div className="space-y-4">
              {omnichannelMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#1D3557]">
                      {msg.channel} · {msg.sender}
                    </span>
                    <span className="text-slate-500">{msg.timestamp}</span>
                  </div>
                  <p className="text-sm text-slate-700">{msg.text}</p>

                  {msg.cocoDraft && (
                    <div className="bg-white border border-[#1B4332]/30 rounded-lg p-3 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 shrink-0 bg-[#F8F9FA]">
                        <ResilientImage
                          src={COCO_AVATARS.amable.src}
                          alt={COCO_AVATARS.amable.alt}
                          className="w-full h-full object-cover object-top"
                          fallbackLabel="COCO"
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] font-semibold text-[#1B4332]">
                          Respuesta sugerida por COCO IA:
                        </p>
                        <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line">
                          {msg.cocoDraft}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={draftLoadingId === msg.id}
                      onClick={() => void handleGenerateCocoDraft(msg)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold disabled:opacity-60"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {draftLoadingId === msg.id
                          ? 'Redactando con COCO...'
                          : 'Responder con COCO IA'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateOmnichannelMessage({
                          ...msg,
                          replied: !msg.replied,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                        msg.replied
                          ? 'bg-emerald-50 border-[#1B4332]/30 text-[#1B4332]'
                          : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {msg.replied ? 'Atendido ✓' : 'Marcar atendido'}
                      </span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#6B1724]">
              Integración Omnicanal con COCO IA
            </p>
            <p className="text-sm text-slate-600">
              Centraliza y responde mensajes de WhatsApp, Instagram y Facebook
              con ayuda de COCO pasando al Plan Padrino.
            </p>
          </div>
          <button
            type="button"
            onClick={onUpgradeToPadrino}
            className="px-4 py-2.5 rounded-lg bg-[#6B1724] text-white text-xs sm:text-sm font-semibold shrink-0"
          >
            Ver Plan Padrino
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- TAB: GESTIÓN ERP (Exclusivo Padrino) ---------- */
export function ErpTabPanel({
  business,
  onSaveErp,
}: {
  business: BusinessRecord;
  onSaveErp: (erp: ErpData) => Promise<ModuleSaveResult> | void;
}) {
  const erp: ErpData = business.erp ?? {
    staff: [],
    inventory: [],
    accounting: [],
  };

  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const staffShift = 'Tiempo completo';

  const [invName, setInvName] = useState('');
  const [invStock, setInvStock] = useState('10');
  const invMin = '5';
  const invUnit = 'unidades';

  const [accConcept, setAccConcept] = useState('');
  const [accType, setAccType] = useState<'Ingreso' | 'Egreso'>('Ingreso');
  const [accAmount, setAccAmount] = useState('');
  const [erpError, setErpError] = useState('');

  const totalIngresos = erp.accounting
    .filter((a) => a.tipo === 'Ingreso')
    .reduce((sum, a) => sum + a.monto, 0);
  const totalEgresos = erp.accounting
    .filter((a) => a.tipo === 'Egreso')
    .reduce((sum, a) => sum + a.monto, 0);
  const balanceNeto = totalIngresos - totalEgresos;

  const formatCOP = (val: number) =>
    `$${val.toLocaleString('es-CO')} COP`;

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (staffName.trim().length < 2) return;
    setErpError('');
    const result = await onSaveErp({
      ...erp,
      staff: [
        ...erp.staff,
        {
          id: `st-${Date.now()}`,
          nombre: staffName.trim(),
          cargo: staffRole.trim() || 'Colaborador',
          turno: staffShift,
          activo: true,
        },
      ],
    });
    if (result && result.ok === false) {
      setErpError(result.error || 'No se pudo guardar el registro de personal en el servidor.');
      return;
    }
    setStaffName('');
    setStaffRole('');
  };

  const handleAddInventory = async (e: FormEvent) => {
    e.preventDefault();
    if (invName.trim().length < 2) return;
    setErpError('');
    const result = await onSaveErp({
      ...erp,
      inventory: [
        ...erp.inventory,
        {
          id: `inv-${Date.now()}`,
          producto: invName.trim(),
          stock: Math.max(0, Number(invStock) || 0),
          minimo: Math.max(0, Number(invMin) || 0),
          unidad: invUnit.trim() || 'unidades',
        },
      ],
    });
    if (result && result.ok === false) {
      setErpError(result.error || 'No se pudo guardar el producto en inventario.');
      return;
    }
    setInvName('');
  };

  const handleAdjustStock = async (id: string, delta: number) => {
    setErpError('');
    const result = await onSaveErp({
      ...erp,
      inventory: erp.inventory.map((item) =>
        item.id === id
          ? { ...item, stock: Math.max(0, item.stock + delta) }
          : item,
      ),
    });
    if (result && result.ok === false) {
      setErpError(result.error || 'No se pudo actualizar el inventario en el servidor.');
    }
  };

  const handleAddAccounting = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(accAmount);
    if (accConcept.trim().length < 2 || !numeric || numeric <= 0) return;
    setErpError('');
    const result = await onSaveErp({
      ...erp,
      accounting: [
        {
          id: `acc-${Date.now()}`,
          concepto: accConcept.trim(),
          tipo: accType,
          monto: numeric,
          fecha: new Date().toISOString().slice(0, 10),
        },
        ...erp.accounting,
      ],
    });
    if (result && result.ok === false) {
      setErpError(result.error || 'No se pudo registrar el movimiento contable en el servidor.');
      return;
    }
    setAccConcept('');
    setAccAmount('');
  };

  return (
    <div className="space-y-6">
      {erpError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          {erpError}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Ingresos</p>
          <p className="font-mono text-xl font-bold text-[#1B4332] tabular-nums mt-1">
            {formatCOP(totalIngresos)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Egresos</p>
          <p className="font-mono text-xl font-bold text-[#6B1724] tabular-nums mt-1">
            {formatCOP(totalEgresos)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Balance Neto</p>
          <p className="font-mono text-xl font-bold text-[#1D3557] tabular-nums mt-1">
            {formatCOP(balanceNeto)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Personal */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#1D3557]">
            Personal y Turnos ({erp.staff.length})
          </h3>
          <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Nombre"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
            />
            <input
              type="text"
              placeholder="Cargo"
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-[#1D3557] text-white text-xs sm:text-sm font-semibold"
            >
              + Agregar
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {erp.staff.map((member) => (
              <div
                key={member.id}
                className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <div>
                  <p className="font-semibold text-[#1A1D20]">
                    {member.nombre}
                  </p>
                  <p className="text-xs text-slate-500">
                    {member.cargo} · {member.turno}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSaveErp({
                      ...erp,
                      staff: erp.staff.map((s) =>
                        s.id === member.id ? { ...s, activo: !s.activo } : s,
                      ),
                    })
                  }
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                    member.activo
                      ? 'bg-emerald-50 text-[#1B4332]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {member.activo ? 'Activo' : 'Descanso'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Inventarios */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#1D3557]">
            Control de Inventarios ({erp.inventory.length})
          </h3>
          <form
            onSubmit={handleAddInventory}
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              placeholder="Producto / Insumo"
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              className="col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm"
            />
            <input
              type="number"
              placeholder="Stock"
              value={invStock}
              onChange={(e) => setInvStock(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm font-mono"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-[#1B4332] text-white text-xs sm:text-sm font-semibold"
            >
              + Ítem
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {erp.inventory.map((item) => {
              const low = item.stock <= item.minimo;
              return (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#1A1D20] flex items-center gap-1.5">
                      <span>{item.producto}</span>
                      {low && (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-[#6B1724]"
                          aria-label="Stock bajo"
                        />
                      )}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Mínimo: {item.minimo} {item.unidad}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item.id, -1)}
                      className="w-7 h-7 rounded border border-slate-300 text-slate-700 font-bold"
                    >
                      -
                    </button>
                    <span
                      className={`font-mono font-bold tabular-nums min-w-[3.5rem] text-center ${
                        low ? 'text-[#6B1724]' : 'text-[#1B4332]'
                      }`}
                    >
                      {item.stock} {item.unidad}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item.id, 1)}
                      className="w-7 h-7 rounded border border-slate-300 text-slate-700 font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Contabilidad */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-lg font-bold text-[#1D3557]">
          Movimientos Contables
        </h3>
        <form
          onSubmit={handleAddAccounting}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
        >
          <input
            type="text"
            placeholder="Concepto (ej. Ventas del día)"
            value={accConcept}
            onChange={(e) => setAccConcept(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <select
            value={accType}
            onChange={(e) =>
              setAccType(e.target.value as 'Ingreso' | 'Egreso')
            }
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="Ingreso">Ingreso</option>
            <option value="Egreso">Egreso</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              placeholder="Monto COP"
              value={accAmount}
              onChange={(e) => setAccAmount(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#6B1724] text-white text-sm font-semibold shrink-0"
            >
              Registrar
            </button>
          </div>
        </form>

        <div className="divide-y divide-slate-100">
          {erp.accounting.map((entry) => (
            <div
              key={entry.id}
              className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <div>
                <p className="font-medium text-[#1A1D20]">{entry.concepto}</p>
                <p className="text-xs text-slate-500 font-mono">{entry.fecha}</p>
              </div>
              <span
                className={`font-mono font-bold tabular-nums ${
                  entry.tipo === 'Ingreso'
                    ? 'text-[#1B4332]'
                    : 'text-[#6B1724]'
                }`}
              >
                {entry.tipo === 'Ingreso' ? '+' : '-'}
                {formatCOP(entry.monto)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- TAB: COCO ASESOR (Exclusivo Padrino) ---------- */
const ADVISOR_STARTERS = [
  '¿Cómo mejorar mis ventas este puente festivo en Cisneros?',
  'Revisa mi inventario actual y dime qué debo reponer primero',
  'Dame 3 ideas de promociones para atraer más clientes esta semana',
];

export function CocoAdvisorTabPanel({
  business,
  orders,
}: {
  business: BusinessRecord;
  orders: OrderRecord[];
}) {
  const createWelcome = (): {
    id: string;
    role: 'model';
    text: string;
    mood: CocoMood;
  } => ({
    id: 'advisor-welcome',
    role: 'model',
    mood: 'amable',
    text: `¡Hola! Soy Cocoliso, tu guía asesor en ATENNTO. Tengo a la vista los datos de "${business.nombre}" (${business.sector}): tus ${business.catalog?.length ?? 0} ítems de catálogo, tus pedidos y tu inventario. ¿En qué estrategia trabajamos hoy?`,
  });

  const [messages, setMessages] = useState<
    Array<{ id: string; role: 'user' | 'model'; text: string; mood?: CocoMood }>
  >([createWelcome()]);
  const [input, setInput] = useState('');
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastMood, setLastMood] = useState<CocoMood>('amable');
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    setMessages([createWelcome()]);
    setError(null);
    setLastMood('amable');
  }, [business.id]);

  const activeMood: CocoMood = error
    ? 'confundido'
    : loading || (isInputFocused && input.trim().length > 0)
      ? 'escuchando'
      : lastMood;

  const activeAvatar = COCO_AVATARS[activeMood];

  const sendAdvisorMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading || inFlightRef.current) return;

    inFlightRef.current = true;
    setError(null);
    const historyPayload = messages
      .filter((m) => m.id !== 'advisor-welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
    ]);
    setInput('');
    setLoading(true);

    try {
      const compactCatalog = (business.catalog ?? []).slice(0, 25).map((item) => ({
        nombre: item.nombre,
        precio: item.precio,
        escala: item.escala,
        offerType: item.offerType || 'PRODUCTO_FISICO',
        durationMinutes: item.durationMinutes,
        serviceModalities: item.serviceModalities,
        descripcion:
          typeof item.descripcion === 'string'
            ? item.descripcion.slice(0, 140)
            : '',
      }));
      const compactOrders = orders.slice(0, 15).map((o) => ({
        codigo: o.code,
        estado: o.status,
        totalCop: o.totalAmount,
        metodoPago: o.paymentMethod,
        articulo: o.itemName,
        cantidad: o.quantity,
        fecha: o.createdAt,
      }));
      const parsed = await apiAskCocoAdvisor({
        message: trimmed,
        history: historyPayload,
        businessContext: {
          nombre: business.nombre,
          sector: business.sector,
          plan: business.plan,
          direccion: business.direccion,
          horario: business.horario,
          bookingConfig: business.bookingConfig
            ? {
                enabled: business.bookingConfig.enabled,
                allowEnLocal: business.bookingConfig.allowEnLocal,
                allowADomicilio: business.bookingConfig.allowADomicilio,
              }
            : undefined,
          catalogo: compactCatalog,
          pedidosRecientes: compactOrders,
          erp: business.erp
            ? {
                staffCount: business.erp.staff?.length ?? 0,
                inventoryLowStock: (business.erp.inventory ?? [])
                  .filter((inv) => inv.stock <= inv.minimo)
                  .slice(0, 10),
                accountingRecent: (business.erp.accounting ?? []).slice(0, 12),
              }
            : undefined,
        },
      });
      if (!parsed.ok || !parsed.reply) {
        throw new Error(parsed.error || 'No se pudo consultar a Cocoliso Asesor.');
      }

      const resolvedMood = normalizeCocoMood(parsed.mood);
      setLastMood(resolvedMood);
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: parsed.reply as string,
          mood: resolvedMood,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error consultando a Cocoliso Asesor.',
      );
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden max-w-4xl">
      <div className="bg-[#1D3557] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white/40 bg-[#F8F9FA] shrink-0 transition-transform duration-200">
            <ResilientImage
              src={activeAvatar.src}
              alt={activeAvatar.alt}
              className="w-full h-full object-cover object-top"
              fallbackLabel="COCO"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-sky-200 truncate">
              Tu guía en ATENNTO · Consultor Plan Padrino
            </p>
            <h2 className="font-display text-base sm:text-lg font-bold truncate">
              Cocoliso Asesor — Estrategia para {business.nombre}
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setMessages([createWelcome()]);
            setError(null);
            setLastMood('amable');
          }}
          title="Reiniciar asesoría"
          aria-label="Reiniciar conversación con Cocoliso Asesor"
          className="p-2 rounded-lg text-sky-100 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-5 bg-[#F8F9FA] space-y-3.5 min-h-[280px] max-h-[480px] overflow-y-auto">
        {messages.length === 1 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
            <div className="sm:col-span-5 aspect-[4/3] sm:aspect-auto bg-slate-100">
              <ResilientImage
                src={COCO_CISNEROS_SCENE.src}
                alt={COCO_CISNEROS_SCENE.alt}
                className="w-full h-full object-cover object-top"
                fallbackLabel="COCO Asesor · Cisneros"
              />
            </div>
            <div className="sm:col-span-7 p-4 flex flex-col justify-center space-y-1.5">
              <p className="text-xs font-semibold text-[#1B4332]">
                Acompañamiento comercial desde Cisneros
              </p>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557]">
                Tu aliado inteligente para vender más en el Nordeste
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Analizo en tiempo real tu catálogo, pedidos y movimientos del
                ERP para proponerte promociones, reposición de inventario y
                mensajes de venta.
              </p>
            </div>
          </div>
        )}

        {messages.map((m) => {
          const msgAvatar = COCO_AVATARS[m.mood ?? 'amable'];
          return (
            <div
              key={m.id}
              className={`flex items-end gap-2.5 ${
                m.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {m.role === 'model' && (
                <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-white shrink-0">
                  <ResilientImage
                    src={msgAvatar.src}
                    alt={msgAvatar.alt}
                    className="w-full h-full object-cover object-top"
                    fallbackLabel="COCO"
                  />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#6B1724] text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {m.text}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-2.5 justify-start">
            <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-white shrink-0">
              <ResilientImage
                src={COCO_AVATARS.escuchando.src}
                alt={COCO_AVATARS.escuchando.alt}
                className="w-full h-full object-cover object-top"
                fallbackLabel="COCO"
              />
            </div>
            <p className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-500">
              Cocoliso Asesor está analizando los indicadores de tu negocio...
            </p>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="text-xs text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
          >
            {error}
          </p>
        )}

        {messages.length === 1 && !loading && (
          <div className="flex flex-wrap gap-2 pt-1">
            {ADVISOR_STARTERS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendAdvisorMessage(q)}
                className="text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1D3557] text-[#1D3557]"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendAdvisorMessage(input);
        }}
        className="p-3.5 bg-white border-t border-slate-200 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onFocus={() => setIsInputFocused(true)}
          onBlur={() => setIsInputFocused(false)}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Consulta sobre ventas, precios, inventario o campañas..."
          disabled={loading}
          className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-semibold disabled:opacity-40"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>Consultar</span>
        </button>
      </form>
    </div>
  );
}

export function canAccessFeature(
  plan: BusinessPlan,
  minPlan: 'vecino' | 'parcero' | 'socio' | 'padrino',
): boolean {
  const rank: Record<BusinessPlan, number> = {
    vecino: 1,
    parcero: 2,
    socio: 3,
    padrino: 4,
  };
  return rank[plan] >= rank[minPlan];
}
