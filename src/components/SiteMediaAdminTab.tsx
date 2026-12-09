import { useEffect, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MacroSector } from '../data/directory';
import { compressImageUnder500Kb } from '../services/repositories/mediaService';
import {
  DEFAULT_SITE_MEDIA_SETTINGS,
  sanitizeClientImageUrl,
  type PromoBannerItem,
  type SiteMediaSettings,
} from '../utils/siteSettings';
import heroRailroadImg from '../assets/images/hero_cisneros_railroad_1794938401763.jpg';

interface SiteMediaAdminTabProps {
  settings: SiteMediaSettings;
  onSave: (
    next: SiteMediaSettings,
  ) => Promise<{ ok: boolean; error?: string; savedLocallyOnly?: boolean }>;
  readOnly?: boolean;
}

const SECTOR_CARDS: Array<{
  id: MacroSector;
  label: string;
  hint: string;
}> = [
  { id: 'Gastronomía', label: 'Gastronomía', hint: 'Fondas, restaurantes y cafés' },
  { id: 'Hospedaje', label: 'Hospedaje', hint: 'Hoteles, fincas y hostales' },
  { id: 'Comercio', label: 'Comercio', hint: 'Tiendas, ferreterías y moda' },
  {
    id: 'Servicios y Envíos',
    label: 'Transporte y Envíos',
    hint: 'Mandaderos, transporte y servicios',
  },
  {
    id: 'Turismo y Rieles',
    label: 'Turismo y Rieles',
    hint: 'Charcos, rutas y tren de Cisneros',
  },
];

async function readImageFilePreservingTransparency(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (PNG, JPG o WebP).');
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('Por seguridad, sube imágenes en formato PNG, JPG o WebP.');
  }
  // Keep lightweight PNGs untouched to preserve transparent logos/shields
  if (file.type === 'image/png' && file.size <= 450 * 1024) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer el archivo PNG.'));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
  }
  const compressed = await compressImageUnder500Kb(file);
  return compressed.dataUrl;
}

export function SiteMediaAdminTab({
  settings,
  onSave,
  readOnly = false,
}: SiteMediaAdminTabProps) {
  const [draft, setDraft] = useState<SiteMediaSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setDraft(settings);
    setDirty(false);
  }, [settings]);

  const patchDraft = (updater: (prev: SiteMediaSettings) => SiteMediaSettings) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setFeedback(null);
  };

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    applyUrl: (dataUrl: string) => void,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || readOnly) return;
    try {
      const dataUrl = await readImageFilePreservingTransparency(file);
      applyUrl(dataUrl);
      setDirty(true);
      setFeedback({
        type: 'ok',
        text: `Imagen "${file.name}" cargada en vista previa. Pulsa "Guardar cambios visuales" para publicarla.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No fue posible procesar la imagen seleccionada.',
      });
    }
  };

  const handleAddBanner = () => {
    if (readOnly) return;
    const newBanner: PromoBannerItem = {
      id: `banner-${Date.now()}`,
      title: 'Descubre Cisneros y el Corredor del Río Nus',
      subtitle: 'Apoya el comercio local y planea tu ruta turística este fin de semana.',
      linkUrl: '#directorio',
      imageUrl: '',
      active: true,
    };
    patchDraft((prev) => ({
      ...prev,
      promoBanners: [...prev.promoBanners, newBanner].slice(0, 10),
    }));
  };

  const handleUpdateBanner = (
    bannerId: string,
    patch: Partial<PromoBannerItem>,
  ) => {
    patchDraft((prev) => ({
      ...prev,
      promoBanners: prev.promoBanners.map((b) =>
        b.id === bannerId ? { ...b, ...patch } : b,
      ),
    }));
  };

  const handleRemoveBanner = (bannerId: string) => {
    patchDraft((prev) => ({
      ...prev,
      promoBanners: prev.promoBanners.filter((b) => b.id !== bannerId),
    }));
  };

  const handleSaveAll = async () => {
    if (readOnly || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await onSave(draft);
      if (res.ok && !res.savedLocallyOnly) {
        setDirty(false);
        setFeedback({
          type: 'ok',
          text: 'Cambios visuales guardados en el servidor y publicados en el portal público.',
        });
      } else if (res.ok && res.savedLocallyOnly) {
        setDirty(false);
        setFeedback({
          type: 'ok',
          text:
            res.error ||
            'Cambios guardados en el navegador (respaldo local). Inicia sesión con tu cuenta de Super Administrador para sincronizar con el servidor.',
        });
      } else {
        setFeedback({
          type: 'error',
          text:
            res.error ||
            'No se pudieron guardar los cambios en el servidor. Verifica tu sesión de administrador.',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'Error de conexión al guardar la configuración multimedia.',
      });
    } finally {
      setSaving(false);
    }
  };

  const previewHeroUrl =
    sanitizeClientImageUrl(draft.heroBackgroundUrl) || heroRailroadImg;
  const previewBrandLogoUrl =
    sanitizeClientImageUrl(draft.brandLogoUrl) || '/logo-atennto.png';
  const previewShieldUrl = sanitizeClientImageUrl(draft.institutionalShieldUrl);

  return (
    <div className="space-y-6">
      {/* Cabecera de acción rápida */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#6B1724]">
            <Palette className="w-4 h-4" aria-hidden="true" />
            <span>CMS Visual · Gestión de Medios y Banners</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
            Banners y Multimedia del Portal Público
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            Actualiza en tiempo real la fotografía del Hero de Cisneros, el logo
            y escudo institucional, los banners rotativos y las miniaturas de
            sectores. Puedes pegar URLs directas o subir archivos locales.
          </p>
        </div>

        <button
          type="button"
          disabled={readOnly || saving}
          onClick={handleSaveAll}
          className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold transition-colors shrink-0 min-h-[44px] ${
            readOnly || saving
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : 'bg-[#6B1724] hover:bg-[#58121D] text-white shadow-sm'
          }`}
        >
          <Save className="w-4 h-4" aria-hidden="true" />
          <span>
            {saving
              ? 'Guardando...'
              : dirty
                ? 'Guardar cambios visuales *'
                : 'Guardar cambios visuales'}
          </span>
        </button>
      </section>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-[#1B4332]/30 text-[#1B4332]'
              : 'bg-rose-50 border-[#6B1724]/30 text-[#6B1724]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* A) IMAGEN DE FONDO DEL HERO PRINCIPAL */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#1D3557]">
              1. Imagen de Fondo del Hero Principal (Cisneros)
            </h3>
            <p className="text-xs text-slate-500">
              Fotografía principal que recibe a los visitantes en la portada de
              atennto.co.
            </p>
          </div>
          {draft.heroBackgroundUrl && !readOnly && (
            <button
              type="button"
              onClick={() =>
                patchDraft((prev) => ({ ...prev, heroBackgroundUrl: '' }))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restaurar foto por defecto</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#1D3557]">
                URL directa de la imagen o archivo subido
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  disabled={readOnly}
                  value={draft.heroBackgroundUrl}
                  onChange={(e) =>
                    patchDraft((prev) => ({
                      ...prev,
                      heroBackgroundUrl: e.target.value,
                    }))
                  }
                  placeholder="https://... o sube una foto local de Cisneros"
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 min-h-[44px]"
                />
                <label
                  className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold min-h-[44px] whitespace-nowrap ${
                    readOnly
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : 'bg-[#1D3557] hover:bg-[#162944] text-white border-[#1D3557] cursor-pointer'
                  }`}
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Subir foto</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={readOnly}
                    className="sr-only"
                    onChange={(e) =>
                      handleFileUpload(e, (url) =>
                        patchDraft((prev) => ({
                          ...prev,
                          heroBackgroundUrl: url,
                        })),
                      )
                    }
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Subtítulo / Ubicación en la foto
                </label>
                <input
                  type="text"
                  disabled={readOnly}
                  value={draft.heroCaption}
                  onChange={(e) =>
                    patchDraft((prev) => ({
                      ...prev,
                      heroCaption: e.target.value,
                    }))
                  }
                  placeholder={DEFAULT_SITE_MEDIA_SETTINGS.heroCaption}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 min-h-[44px]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Frase destacada sobre la foto
                </label>
                <input
                  type="text"
                  disabled={readOnly}
                  value={draft.heroHeadline}
                  onChange={(e) =>
                    patchDraft((prev) => ({
                      ...prev,
                      heroHeadline: e.target.value,
                    }))
                  }
                  placeholder={DEFAULT_SITE_MEDIA_SETTINGS.heroHeadline}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 min-h-[44px]"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
              Vista previa inmediata del Hero
            </p>
            <div className="relative h-48 rounded-xl overflow-hidden border border-slate-200 bg-[#1B4332]">
              <img
                src={previewHeroUrl}
                alt="Vista previa Hero Cisneros"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-4 text-white space-y-0.5">
                <p className="text-[11px] font-medium text-emerald-200 truncate">
                  {draft.heroCaption || DEFAULT_SITE_MEDIA_SETTINGS.heroCaption}
                </p>
                <p className="font-display text-sm font-bold leading-snug line-clamp-2">
                  {draft.heroHeadline || DEFAULT_SITE_MEDIA_SETTINGS.heroHeadline}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B) LOGO Y ESCUDO INSTITUCIONAL */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#1D3557]">
            2. Logo de Marca y Escudo Institucional
          </h3>
          <p className="text-xs text-slate-500">
            Personaliza el logotipo principal de ATENNTO y agrega un escudo
            municipal o institucional opcional para la cabecera.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Logo Principal */}
          <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
                <span>Logo Principal de ATENNTO</span>
              </span>
              {draft.brandLogoUrl && !readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    patchDraft((prev) => ({ ...prev, brandLogoUrl: '' }))
                  }
                  className="text-[11px] font-semibold text-[#6B1724] hover:underline"
                >
                  Usar logo oficial
                </button>
              )}
            </div>

            <div className="h-28 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-3">
              <img
                src={previewBrandLogoUrl}
                alt="Vista previa Logo ATENNTO"
                className="max-h-full max-w-full object-contain"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                disabled={readOnly}
                value={draft.brandLogoUrl}
                onChange={(e) =>
                  patchDraft((prev) => ({
                    ...prev,
                    brandLogoUrl: e.target.value,
                  }))
                }
                placeholder="/logo-atennto.png (por defecto)"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white disabled:bg-slate-100 min-h-[42px]"
              />
              <label
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold min-h-[42px] whitespace-nowrap ${
                  readOnly
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    : 'bg-white hover:bg-slate-100 text-[#1D3557] border-slate-300 cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Subir logo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={readOnly}
                  className="sr-only"
                  onChange={(e) =>
                    handleFileUpload(e, (url) =>
                      patchDraft((prev) => ({ ...prev, brandLogoUrl: url })),
                    )
                  }
                />
              </label>
            </div>
          </div>

          {/* Escudo Institucional */}
          <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
                <span>Escudo Institucional (Opcional)</span>
              </span>
              {draft.institutionalShieldUrl && !readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    patchDraft((prev) => ({
                      ...prev,
                      institutionalShieldUrl: '',
                    }))
                  }
                  className="text-[11px] font-semibold text-[#6B1724] hover:underline"
                >
                  Quitar escudo
                </button>
              )}
            </div>

            <div className="h-28 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-3">
              {previewShieldUrl ? (
                <img
                  src={previewShieldUrl}
                  alt="Vista previa Escudo Institucional"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400 text-center">
                  Sin escudo adicional configurado (se muestra el sello de
                  Cisneros por defecto)
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                disabled={readOnly}
                value={draft.institutionalShieldUrl}
                onChange={(e) =>
                  patchDraft((prev) => ({
                    ...prev,
                    institutionalShieldUrl: e.target.value,
                  }))
                }
                placeholder="https://... (escudo municipal o entidad aliada)"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white disabled:bg-slate-100 min-h-[42px]"
              />
              <label
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold min-h-[42px] whitespace-nowrap ${
                  readOnly
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    : 'bg-white hover:bg-slate-100 text-[#1D3557] border-slate-300 cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Subir escudo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={readOnly}
                  className="sr-only"
                  onChange={(e) =>
                    handleFileUpload(e, (url) =>
                      patchDraft((prev) => ({
                        ...prev,
                        institutionalShieldUrl: url,
                      })),
                    )
                  }
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* C) BANNERS PROMOCIONALES / TURÍSTICOS ROTATIVOS */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#1D3557]">
              3. Banners Promocionales y Turísticos Rotativos (
              {draft.promoBanners.length}/10)
            </h3>
            <p className="text-xs text-slate-500">
              Aparecen en el carrusel rotativo debajo del Hero principal para
              promover ferias, rutas turísticas o campañas comerciales.
            </p>
          </div>
          <button
            type="button"
            disabled={readOnly || draft.promoBanners.length >= 10}
            onClick={handleAddBanner}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold min-h-[44px] shrink-0 ${
              readOnly || draft.promoBanners.length >= 10
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white'
            }`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Agregar banner</span>
          </button>
        </div>

        {draft.promoBanners.length === 0 ? (
          <div className="bg-[#F8FAFC] border border-dashed border-slate-300 rounded-xl p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[#1D3557]">
              Aún no hay banners promocionales activos
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Cuando agregues al menos un banner con título y fotografía, se
              activará automáticamente el carrusel rotativo en la portada.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {draft.promoBanners.map((banner, index) => {
              const safeImg = sanitizeClientImageUrl(banner.imageUrl);
              return (
                <div
                  key={banner.id}
                  className={`border rounded-xl p-4 space-y-3.5 ${
                    banner.active
                      ? 'bg-[#F8FAFC] border-slate-200'
                      : 'bg-slate-50/60 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1D3557]">
                      Banner #{index + 1}{' '}
                      <span
                        className={
                          banner.active ? 'text-[#1B4332]' : 'text-slate-400'
                        }
                      >
                        · {banner.active ? 'Visible en portada' : 'Oculto'}
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          handleUpdateBanner(banner.id, {
                            active: !banner.active,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#1D3557]"
                      >
                        {banner.active ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{banner.active ? 'Pausar' : 'Activar'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => handleRemoveBanner(banner.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-[#6B1724]"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-8 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-[#1D3557]">
                            Título del banner
                          </label>
                          <input
                            type="text"
                            disabled={readOnly}
                            value={banner.title}
                            onChange={(e) =>
                              handleUpdateBanner(banner.id, {
                                title: e.target.value,
                              })
                            }
                            placeholder="Ej. Fiestas del Ferrocarril en Cisneros"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 min-h-[42px]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D3557]">
                            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Enlace de destino</span>
                          </label>
                          <input
                            type="text"
                            disabled={readOnly}
                            value={banner.linkUrl}
                            onChange={(e) =>
                              handleUpdateBanner(banner.id, {
                                linkUrl: e.target.value,
                              })
                            }
                            placeholder="#directorio o https://..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 min-h-[42px]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[#1D3557]">
                          Descripción breve (opcional)
                        </label>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={banner.subtitle}
                          onChange={(e) =>
                            handleUpdateBanner(banner.id, {
                              subtitle: e.target.value,
                            })
                          }
                          placeholder="Información clave de fechas, promoción o recorrido..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 min-h-[42px]"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          disabled={readOnly}
                          value={banner.imageUrl}
                          onChange={(e) =>
                            handleUpdateBanner(banner.id, {
                              imageUrl: e.target.value,
                            })
                          }
                          placeholder="URL directa de la fotografía del banner"
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white disabled:bg-slate-100 min-h-[42px]"
                        />
                        <label
                          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold min-h-[42px] whitespace-nowrap ${
                            readOnly
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                              : 'bg-white hover:bg-slate-100 text-[#1D3557] border-slate-300 cursor-pointer'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Subir foto</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            disabled={readOnly}
                            className="sr-only"
                            onChange={(e) =>
                              handleFileUpload(e, (url) =>
                                handleUpdateBanner(banner.id, {
                                  imageUrl: url,
                                }),
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>

                    <div className="lg:col-span-4">
                      <div className="relative h-36 rounded-xl overflow-hidden border border-slate-200 bg-[#162944]">
                        {safeImg ? (
                          <img
                            src={safeImg}
                            alt={banner.title || `Banner ${index + 1}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-slate-300 px-4 text-center">
                            Agrega una URL o sube una foto para este banner
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                        <div className="absolute bottom-0 inset-x-0 p-3 text-white">
                          <p className="text-xs font-bold line-clamp-1">
                            {banner.title || 'Título del banner'}
                          </p>
                          <p className="text-[10px] text-emerald-200 inline-flex items-center gap-1 mt-0.5 truncate max-w-full">
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {banner.linkUrl || '#directorio'}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* D) MINIATURAS DE SECTORES MACRO */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#1D3557]">
            4. Miniaturas de Sectores Macro
          </h3>
          <p className="text-xs text-slate-500">
            Asigna fotografías reales para Gastronomía, Hospedaje, Comercio,
            Transporte y Turismo. Si un campo queda vacío, se muestra su ícono
            vectorial por defecto.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {SECTOR_CARDS.map((sector) => {
            const currentUrl = draft.sectorThumbnails[sector.id] ?? '';
            const safePreview = sanitizeClientImageUrl(currentUrl);
            return (
              <div
                key={sector.id}
                className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#1D3557]">
                      {sector.label}
                    </p>
                    <p className="text-[11px] text-slate-500">{sector.hint}</p>
                  </div>
                  {currentUrl && !readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft((prev) => {
                          const next = { ...prev.sectorThumbnails };
                          delete next[sector.id];
                          return { ...prev, sectorThumbnails: next };
                        })
                      }
                      className="text-[11px] font-semibold text-[#6B1724] hover:underline"
                    >
                      Quitar
                    </button>
                  )}
                </div>

                <div className="h-24 rounded-lg overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                  {safePreview ? (
                    <img
                      src={safePreview}
                      alt={`Miniatura ${sector.label}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">
                      Usando ícono por defecto
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={currentUrl}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        sectorThumbnails: {
                          ...prev.sectorThumbnails,
                          [sector.id]: e.target.value,
                        },
                      }))
                    }
                    placeholder="URL directa de foto..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white disabled:bg-slate-100 min-h-[40px]"
                  />
                  <label
                    className={`inline-flex items-center justify-center px-3 py-2 rounded-lg border text-xs font-semibold min-h-[40px] shrink-0 ${
                      readOnly
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'bg-white hover:bg-slate-100 text-[#1D3557] border-slate-300 cursor-pointer'
                    }`}
                    title={`Subir foto para ${sector.label}`}
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={readOnly}
                      className="sr-only"
                      onChange={(e) =>
                        handleFileUpload(e, (url) =>
                          patchDraft((prev) => ({
                            ...prev,
                            sectorThumbnails: {
                              ...prev.sectorThumbnails,
                              [sector.id]: url,
                            },
                          })),
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Botón inferior de guardado */}
      <div className="flex justify-end">
        <button
          type="button"
          disabled={readOnly || saving}
          onClick={handleSaveAll}
          className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-colors min-h-[44px] ${
            readOnly || saving
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : 'bg-[#6B1724] hover:bg-[#58121D] text-white shadow-sm'
          }`}
        >
          <Save className="w-4 h-4" aria-hidden="true" />
          <span>{saving ? 'Guardando...' : 'Guardar cambios visuales'}</span>
        </button>
      </div>
    </div>
  );
}
