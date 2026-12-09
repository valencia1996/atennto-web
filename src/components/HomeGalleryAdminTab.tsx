import { useEffect, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Images,
  Link2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { AutoImageSlider } from './AutoImageSlider';
import heroRailroadImg from '../assets/images/hero_cisneros_railroad_1794938401763.jpg';
import softwareRuralTechImg from '../assets/images/software_ruraltech_1794938401960.jpg';
import { COCO_CISNEROS_SCENE } from '../data/cocoAvatars';
import {
  DEFAULT_SITE_MEDIA_SETTINGS,
  HOME_GALLERY_INTERVAL_OPTIONS,
  MAX_IMAGES_PER_GALLERY_SLOT,
  sanitizeClientImageUrl,
  type HomeGallerySlotConfig,
  type HomeGallerySlotId,
  type SiteMediaSettings,
} from '../utils/siteSettings';

interface HomeGalleryAdminTabProps {
  settings: SiteMediaSettings;
  onSave: (
    next: SiteMediaSettings,
  ) => Promise<{ ok: boolean; error?: string; savedLocallyOnly?: boolean }>;
  readOnly?: boolean;
}

interface GallerySlotMeta {
  id: HomeGallerySlotId;
  badge: string;
  title: string;
  locationHint: string;
  fallbackSrc: string;
  fallbackLabel: string;
  bgClass: string;
  overlayGradient: string;
  overlayCaption?: string;
  overlayHeadline: string;
  defaultImageClassName?: string;
}

const MAX_GALLERY_PHOTO_BYTES = 320 * 1024; // ~320 KB ligero para SQLite + localStorage
const MAX_GALLERY_DIMENSION = 1280;

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  return Math.ceil(((dataUrl.length - commaIdx - 1) * 3) / 4);
}

/**
 * Comprime una foto local a WebP ligero (o JPEG si el navegador no soporta WebP en canvas)
 * manteniendo buena nitidez y peso bajo para no saturar el almacenamiento.
 */
async function compressGalleryPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" no es una imagen válida (usa JPG, PNG o WebP).`);
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('Por seguridad, sube fotografías en formato JPG, PNG o WebP.');
  }

  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`No se pudo leer "${file.name}".`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error(`"${file.name}" está dañado o no es una imagen compatible.`));
      img.onload = () => {
        const scale = Math.min(
          1,
          MAX_GALLERY_DIMENSION / Math.max(img.width, img.height),
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No fue posible optimizar la imagen en este navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        // Prefiere WebP si el navegador lo exporta realmente, si no JPEG
        const webpProbe = canvas.toDataURL('image/webp', 0.8);
        const mimeType = webpProbe.startsWith('data:image/webp')
          ? 'image/webp'
          : 'image/jpeg';

        let quality = 0.82;
        let dataUrl = canvas.toDataURL(mimeType, quality);
        let bytes = estimateDataUrlBytes(dataUrl);

        while (bytes > MAX_GALLERY_PHOTO_BYTES && quality > 0.36) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL(mimeType, quality);
          bytes = estimateDataUrlBytes(dataUrl);
        }

        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function HomeGalleryAdminTab({
  settings,
  onSave,
  readOnly = false,
}: HomeGalleryAdminTabProps) {
  const [draft, setDraft] = useState<SiteMediaSettings>(settings);
  const [urlInputs, setUrlInputs] = useState<Record<HomeGallerySlotId, string>>({
    hero: '',
    aquifue: '',
    ruraltech: '',
  });
  const [uploadingSlot, setUploadingSlot] = useState<HomeGallerySlotId | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setDraft(settings);
    setDirty(false);
  }, [settings]);

  const slotsMeta: GallerySlotMeta[] = [
    {
      id: 'hero',
      badge: 'Espacio 1 · Portada Principal',
      title: 'Hero / Portada Principal',
      locationHint:
        'Imagen derecha junto a "Comercio y tecnología de nuestra región, en un solo lugar". Conserva el degradado inferior y los textos de portada.',
      fallbackSrc:
        sanitizeClientImageUrl(draft.heroBackgroundUrl) || heroRailroadImg,
      fallbackLabel: 'Cisneros · Comercio y Turismo',
      bgClass: 'bg-[#1B4332]',
      overlayGradient: 'bg-gradient-to-t from-black/80 via-black/25 to-transparent',
      overlayCaption:
        draft.heroCaption || DEFAULT_SITE_MEDIA_SETTINGS.heroCaption,
      overlayHeadline:
        draft.heroHeadline || DEFAULT_SITE_MEDIA_SETTINGS.heroHeadline,
    },
    {
      id: 'aquifue',
      badge: 'Espacio 2 · Visión Regional',
      title: 'Ecosistema "Aquí Fue"',
      locationHint:
        'Imagen derecha de la sección "Visión Regional · 3 Fases — Ecosistema \'Aquí Fue\'". Conserva el degradado inferior y el botón de COCO.',
      fallbackSrc: COCO_CISNEROS_SCENE.src,
      fallbackLabel: 'COCO en Cisneros · Aquí Fue',
      bgClass: 'bg-[#F8FAFC]',
      overlayGradient: 'bg-gradient-to-t from-black/80 via-black/25 to-transparent',
      overlayCaption: 'COCO en Cisneros',
      overlayHeadline:
        'Visibilidad local, pedidos directos y entregas veredales.',
      defaultImageClassName: 'object-top',
    },
    {
      id: 'ruraltech',
      badge: 'Espacio 3 · Agencia de Software',
      title: 'Agencia RuralTech',
      locationHint:
        'Imagen derecha de la sección "Desarrollo web y RuralTech a la medida". Conserva el degradado y el texto "Ingeniería local con soporte directo en Cisneros."',
      fallbackSrc: softwareRuralTechImg,
      fallbackLabel: 'ATENNTO Software · RuralTech',
      bgClass: 'bg-[#162944]',
      overlayGradient:
        'bg-gradient-to-t from-[#0F1E33]/85 via-[#0F1E33]/25 to-transparent',
      overlayHeadline: 'Ingeniería local con soporte directo en Cisneros.',
    },
  ];

  const updateSlot = (
    slotId: HomeGallerySlotId,
    updater: (prevSlot: HomeGallerySlotConfig) => HomeGallerySlotConfig,
  ) => {
    setDraft((prev) => ({
      ...prev,
      homeGalleries: {
        ...prev.homeGalleries,
        [slotId]: updater(prev.homeGalleries[slotId]),
      },
    }));
    setDirty(true);
    setFeedback(null);
  };

  const handleUploadFiles = async (
    slotId: HomeGallerySlotId,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0 || readOnly) return;

    const currentCount = draft.homeGalleries[slotId].images.length;
    const remaining = MAX_IMAGES_PER_GALLERY_SLOT - currentCount;
    if (remaining <= 0) {
      setFeedback({
        type: 'warn',
        text: `Este espacio ya alcanzó el máximo de ${MAX_IMAGES_PER_GALLERY_SLOT} fotos. Elimina alguna para agregar nuevas.`,
      });
      return;
    }

    setUploadingSlot(slotId);
    setFeedback(null);
    const toProcess = fileList.slice(0, remaining);
    const added: string[] = [];
    const errors: string[] = [];

    for (const file of toProcess) {
      try {
        const compressedUrl = await compressGalleryPhoto(file);
        added.push(compressedUrl);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Error con "${file.name}".`,
        );
      }
    }

    setUploadingSlot(null);

    if (added.length > 0) {
      updateSlot(slotId, (slot) => ({
        ...slot,
        images: [...slot.images, ...added].slice(0, MAX_IMAGES_PER_GALLERY_SLOT),
      }));
      setFeedback({
        type: errors.length > 0 ? 'warn' : 'ok',
        text:
          errors.length > 0
            ? `Se cargaron ${added.length} foto(s) comprimidas. Algunas no se procesaron: ${errors[0]}`
            : `${added.length} foto(s) optimizadas en WebP/JPEG ligero. Pulsa "Guardar Galería Portada" para publicarlas.`,
      });
    } else if (errors.length > 0) {
      setFeedback({ type: 'error', text: errors[0] });
    }
  };

  const handleAddUrl = (slotId: HomeGallerySlotId) => {
    if (readOnly) return;
    const raw = urlInputs[slotId].trim();
    if (!raw) return;
    const clean = sanitizeClientImageUrl(raw);
    if (!clean) {
      setFeedback({
        type: 'error',
        text: 'URL de imagen inválida. Usa una dirección directa que comience por https:// o http://.',
      });
      return;
    }
    const current = draft.homeGalleries[slotId].images;
    if (current.length >= MAX_IMAGES_PER_GALLERY_SLOT) {
      setFeedback({
        type: 'warn',
        text: `Máximo ${MAX_IMAGES_PER_GALLERY_SLOT} fotos por espacio.`,
      });
      return;
    }
    updateSlot(slotId, (slot) => ({
      ...slot,
      images: [...slot.images, clean].slice(0, MAX_IMAGES_PER_GALLERY_SLOT),
    }));
    setUrlInputs((prev) => ({ ...prev, [slotId]: '' }));
    setFeedback({
      type: 'ok',
      text: 'Foto agregada por URL. Pulsa "Guardar Galería Portada" para aplicar el cambio.',
    });
  };

  const handleMovePhoto = (
    slotId: HomeGallerySlotId,
    index: number,
    direction: -1 | 1,
  ) => {
    if (readOnly) return;
    updateSlot(slotId, (slot) => {
      const target = index + direction;
      if (target < 0 || target >= slot.images.length) return slot;
      const copy = [...slot.images];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return { ...slot, images: copy };
    });
  };

  const handleRemovePhoto = (slotId: HomeGallerySlotId, index: number) => {
    if (readOnly) return;
    updateSlot(slotId, (slot) => ({
      ...slot,
      images: slot.images.filter((_, i) => i !== index),
    }));
  };

  const handleRestoreOriginal = (slotId: HomeGallerySlotId) => {
    if (readOnly) return;
    setDraft((prev) => ({
      ...prev,
      ...(slotId === 'hero' ? { heroBackgroundUrl: '' } : {}),
      homeGalleries: {
        ...prev.homeGalleries,
        [slotId]: {
          ...prev.homeGalleries[slotId],
          images: [],
        },
      },
    }));
    setDirty(true);
    setFeedback({
      type: 'ok',
      text: 'Imagen original restaurada en vista previa. Pulsa "Guardar Galería Portada" para confirmar.',
    });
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
          text: 'Galería Portada guardada en el servidor SQLite y publicada en la página de inicio.',
        });
      } else if (res.ok && res.savedLocallyOnly) {
        setDirty(false);
        setFeedback({
          type: 'warn',
          text:
            res.error ||
            'Galería Portada guardada en el navegador (respaldo local). Inicia sesión con tu cuenta de Super Administrador para sincronizar con el servidor SQLite.',
        });
      } else {
        setFeedback({
          type: 'error',
          text:
            res.error ||
            'No fue posible guardar la Galería Portada. Intenta nuevamente.',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'Error de conexión al guardar la Galería Portada.',
      });
    } finally {
      setSaving(false);
    }
  };

  const totalPhotosConfigured =
    draft.homeGalleries.hero.images.length +
    draft.homeGalleries.aquifue.images.length +
    draft.homeGalleries.ruraltech.images.length;

  return (
    <div className="space-y-6">
      {/* Cabecera principal */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#6B1724]">
            <Images className="w-4 h-4" aria-hidden="true" />
            <span>Carrusel de Portada · {totalPhotosConfigured} foto(s) personalizadas</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
            Galería Portada (Pase Automático)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            Administra múltiples fotografías en los 3 espacios visuales de la
            página de inicio. Si un espacio tiene 1 foto (o queda vacío), se
            muestra estático; con 2 o más fotos, rota suavemente con pausa al
            pasar el cursor.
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
                ? 'Guardar Galería Portada *'
                : 'Guardar Galería Portada'}
          </span>
        </button>
      </section>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-[#1B4332]/30 text-[#1B4332]'
              : feedback.type === 'warn'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-rose-50 border-[#6B1724]/30 text-[#6B1724]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 3 Bloques Independientes */}
      <div className="space-y-6">
        {slotsMeta.map((meta) => {
          const slot = draft.homeGalleries[meta.id];
          const isUploading = uploadingSlot === meta.id;
          const hasCustomPhotos = slot.images.length > 0;
          const canRestore =
            hasCustomPhotos ||
            (meta.id === 'hero' && Boolean(draft.heroBackgroundUrl));

          return (
            <section
              key={meta.id}
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
            >
              {/* Encabezado del bloque */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#1B4332]">
                    {meta.badge}
                  </p>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#1D3557]">
                    {meta.title}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-2xl">
                    {meta.locationHint}
                  </p>
                </div>

                {canRestore && !readOnly && (
                  <button
                    type="button"
                    onClick={() => handleRestoreOriginal(meta.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0 min-h-[38px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Restaurar imagen original</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Columna de controles y miniaturas */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Controles de carga: Subir múltiples fotos O pegar URL */}
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <label
                        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
                          readOnly || isUploading || slot.images.length >= MAX_IMAGES_PER_GALLERY_SLOT
                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            : 'bg-[#1D3557] hover:bg-[#162944] text-white cursor-pointer'
                        }`}
                      >
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {isUploading
                            ? 'Optimizando fotos...'
                            : 'Subir una o varias fotos'}
                        </span>
                        <input
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          disabled={
                            readOnly ||
                            isUploading ||
                            slot.images.length >= MAX_IMAGES_PER_GALLERY_SLOT
                          }
                          className="sr-only"
                          onChange={(e) => handleUploadFiles(meta.id, e)}
                        />
                      </label>

                      <div className="flex-1 flex gap-2">
                        <div className="relative flex-1">
                          <Link2
                            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="url"
                            disabled={readOnly}
                            value={urlInputs[meta.id]}
                            onChange={(e) =>
                              setUrlInputs((prev) => ({
                                ...prev,
                                [meta.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddUrl(meta.id);
                              }
                            }}
                            placeholder="O pega URL directa (https://...)"
                            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white disabled:bg-slate-100 min-h-[44px]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={
                            readOnly ||
                            !urlInputs[meta.id].trim() ||
                            slot.images.length >= MAX_IMAGES_PER_GALLERY_SLOT
                          }
                          onClick={() => handleAddUrl(meta.id)}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs sm:text-sm font-bold min-h-[44px] shrink-0"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          <span>Agregar</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500">
                      Las fotos subidas desde PC o celular se comprimen
                      automáticamente a WebP/JPEG ligero (máx.{' '}
                      {MAX_IMAGES_PER_GALLERY_SLOT} fotos por espacio).
                    </p>
                  </div>

                  {/* Controles de temporizador e interruptor de pase automático */}
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D3557]">
                        <Clock className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                        <span>Intervalo de cambio automático</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {HOME_GALLERY_INTERVAL_OPTIONS.map((sec) => {
                          const selected = slot.intervalSeconds === sec;
                          return (
                            <button
                              key={sec}
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                updateSlot(meta.id, (prev) => ({
                                  ...prev,
                                  intervalSeconds: sec,
                                }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors min-h-[34px] tabular-nums ${
                                selected
                                  ? 'bg-[#1D3557] text-white'
                                  : 'bg-white border border-slate-300 text-slate-700 hover:border-[#1D3557]'
                              }`}
                            >
                              {sec}s
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200">
                      <div className="text-left sm:text-right">
                        <p className="text-xs font-bold text-[#1D3557]">
                          Pase automático
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {slot.autoPlay ? 'Activo (pausa en hover)' : 'Pausado'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={slot.autoPlay}
                        aria-label={`Activar o pausar pase automático en ${meta.title}`}
                        disabled={readOnly}
                        onClick={() =>
                          updateSlot(meta.id, (prev) => ({
                            ...prev,
                            autoPlay: !prev.autoPlay,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors min-h-[38px] ${
                          slot.autoPlay
                            ? 'bg-[#1B4332] text-white hover:bg-[#2D6A4F]'
                            : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                        }`}
                      >
                        {slot.autoPlay ? (
                          <>
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Activo</span>
                          </>
                        ) : (
                          <>
                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pausado</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Lista / Miniaturas ordenables */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1D3557]">
                        Fotos cargadas ({slot.images.length}/
                        {MAX_IMAGES_PER_GALLERY_SLOT})
                      </span>
                      <span className="text-slate-500">
                        {slot.images.length === 0
                          ? 'Mostrando imagen original por defecto'
                          : slot.images.length === 1
                            ? 'Modo estático (agrega otra foto para activar carrusel)'
                            : `Carrusel activo · cada ${slot.intervalSeconds}s`}
                      </span>
                    </div>

                    {slot.images.length === 0 ? (
                      <div className="border border-dashed border-slate-300 rounded-xl p-4 bg-slate-50/70 text-xs text-slate-500">
                        Este espacio usa actualmente su imagen original por
                        defecto. Sube 1 foto para reemplazarla de forma estática
                        o sube 2 o más fotos para activar el carrusel automático.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {slot.images.map((imgUrl, idx) => (
                          <div
                            key={`${meta.id}-${idx}-${imgUrl.slice(0, 32)}`}
                            className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-white"
                          >
                            <div className="relative w-16 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                              <img
                                src={imgUrl}
                                alt={`${meta.title} foto ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute top-0.5 left-0.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white tabular-nums">
                                #{idx + 1}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#1D3557] truncate">
                                Foto #{idx + 1}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {imgUrl.startsWith('data:image/')
                                  ? 'Archivo optimizado local'
                                  : imgUrl}
                              </p>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={readOnly || idx === 0}
                                onClick={() => handleMovePhoto(meta.id, idx, -1)}
                                title="Subir orden"
                                aria-label={`Subir foto ${idx + 1}`}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  readOnly || idx === slot.images.length - 1
                                }
                                onClick={() => handleMovePhoto(meta.id, idx, 1)}
                                title="Bajar orden"
                                aria-label={`Bajar foto ${idx + 1}`}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={readOnly}
                                onClick={() => handleRemovePhoto(meta.id, idx)}
                                title="Eliminar foto"
                                aria-label={`Eliminar foto ${idx + 1}`}
                                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[#6B1724] hover:bg-rose-100 disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Columna de vista previa en vivo */}
                <div className="lg:col-span-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>Vista previa en vivo</span>
                    <span>
                      {slot.images.length >= 2
                        ? 'Pasa el cursor encima para pausar'
                        : 'Vista estática'}
                    </span>
                  </div>

                  <figure
                    className={`relative w-full h-56 rounded-xl overflow-hidden border border-slate-200 ${meta.bgClass}`}
                  >
                    <AutoImageSlider
                      images={slot.images}
                      fallbackSrc={meta.fallbackSrc}
                      alt={meta.title}
                      fallbackLabel={meta.fallbackLabel}
                      intervalSeconds={slot.intervalSeconds}
                      autoPlay={slot.autoPlay}
                      className="h-56"
                      imageClassName={
                        hasCustomPhotos ? '' : meta.defaultImageClassName ?? ''
                      }
                    >
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 z-10 ${meta.overlayGradient}`}
                      />
                      <figcaption className="absolute bottom-0 inset-x-0 z-10 p-4 text-white space-y-0.5">
                        {meta.overlayCaption && (
                          <p className="text-[11px] font-medium text-emerald-200">
                            {meta.overlayCaption}
                          </p>
                        )}
                        <p className="font-display text-sm font-bold leading-snug">
                          {meta.overlayHeadline}
                        </p>
                      </figcaption>
                    </AutoImageSlider>
                  </figure>
                </div>
              </div>
            </section>
          );
        })}
      </div>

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
          <span>{saving ? 'Guardando...' : 'Guardar Galería Portada'}</span>
        </button>
      </div>
    </div>
  );
}
