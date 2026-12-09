import { createContext, useContext } from 'react';
import type { MacroSector } from '../data/directory';

export interface PromoBannerItem {
  id: string;
  title: string;
  subtitle: string;
  linkUrl: string;
  imageUrl: string;
  active: boolean;
}

export type HomeGallerySlotId = 'hero' | 'aquifue' | 'ruraltech';

export interface HomeGallerySlotConfig {
  images: string[];
  intervalSeconds: number;
  autoPlay: boolean;
}

export type HomeGalleriesConfig = Record<
  HomeGallerySlotId,
  HomeGallerySlotConfig
>;

export const HOME_GALLERY_SLOTS: HomeGallerySlotId[] = [
  'hero',
  'aquifue',
  'ruraltech',
];

export const HOME_GALLERY_INTERVAL_OPTIONS = [3, 5, 8, 10] as const;
export const MAX_IMAGES_PER_GALLERY_SLOT = 12;

export const DEFAULT_HOME_GALLERY_SLOT: HomeGallerySlotConfig = {
  images: [],
  intervalSeconds: 5,
  autoPlay: true,
};

export const DEFAULT_HOME_GALLERIES: HomeGalleriesConfig = {
  hero: { ...DEFAULT_HOME_GALLERY_SLOT, images: [] },
  aquifue: { ...DEFAULT_HOME_GALLERY_SLOT, images: [] },
  ruraltech: { ...DEFAULT_HOME_GALLERY_SLOT, images: [] },
};

export interface SiteMediaSettings {
  heroBackgroundUrl: string;
  heroCaption: string;
  heroHeadline: string;
  brandLogoUrl: string;
  institutionalShieldUrl: string;
  promoBanners: PromoBannerItem[];
  sectorThumbnails: Partial<Record<MacroSector, string>>;
  homeGalleries: HomeGalleriesConfig;
}

export const SITE_SETTINGS_STORAGE_KEY = 'atennto_site_media_settings_v1';

export const DEFAULT_SITE_MEDIA_SETTINGS: SiteMediaSettings = {
  heroBackgroundUrl: '',
  heroCaption: 'Corredor del río Nus · Cisneros',
  heroHeadline: 'Todo el comercio local a un clic.',
  brandLogoUrl: '',
  institutionalShieldUrl: '',
  promoBanners: [],
  sectorThumbnails: {},
  homeGalleries: {
    hero: { images: [], intervalSeconds: 5, autoPlay: true },
    aquifue: { images: [], intervalSeconds: 5, autoPlay: true },
    ruraltech: { images: [], intervalSeconds: 5, autoPlay: true },
  },
};

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function sanitizeClientImageUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeClientBannerHref(raw?: string | null): string {
  if (typeof raw !== 'string') return '#directorio';
  const trimmed = raw.trim();
  if (!trimmed) return '#directorio';
  if (
    trimmed.startsWith('#') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#directorio';
  }
  return '#directorio';
}

function normalizeGallerySlot(
  raw?: Partial<HomeGallerySlotConfig> | null,
): HomeGallerySlotConfig {
  if (!raw || typeof raw !== 'object') {
    return { images: [], intervalSeconds: 5, autoPlay: true };
  }
  const images = Array.isArray(raw.images)
    ? raw.images
        .map((url) => sanitizeClientImageUrl(url))
        .filter((url): url is string => Boolean(url))
        .slice(0, MAX_IMAGES_PER_GALLERY_SLOT)
    : [];
  const rawSeconds = Number(raw.intervalSeconds);
  const intervalSeconds = Number.isFinite(rawSeconds)
    ? Math.max(2, Math.min(30, Math.round(rawSeconds)))
    : 5;
  const autoPlay = raw.autoPlay !== false;
  return { images, intervalSeconds, autoPlay };
}

export function normalizeSiteMediaSettings(
  raw?: Partial<SiteMediaSettings> | null,
): SiteMediaSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SITE_MEDIA_SETTINGS,
      promoBanners: [],
      sectorThumbnails: {},
      homeGalleries: {
        hero: { images: [], intervalSeconds: 5, autoPlay: true },
        aquifue: { images: [], intervalSeconds: 5, autoPlay: true },
        ruraltech: { images: [], intervalSeconds: 5, autoPlay: true },
      },
    };
  }

  const promoBanners: PromoBannerItem[] = Array.isArray(raw.promoBanners)
    ? raw.promoBanners.slice(0, 10).map((b, i) => ({
        id:
          typeof b?.id === 'string' && b.id.trim()
            ? b.id.trim()
            : `banner-${i + 1}`,
        title: typeof b?.title === 'string' ? b.title.trim() : '',
        subtitle: typeof b?.subtitle === 'string' ? b.subtitle.trim() : '',
        linkUrl: sanitizeClientBannerHref(b?.linkUrl),
        imageUrl: sanitizeClientImageUrl(b?.imageUrl),
        active: b?.active !== false,
      }))
    : [];

  const sectorThumbnails: Partial<Record<MacroSector, string>> = {};
  const allowedSectors: MacroSector[] = [
    'Gastronomía',
    'Hospedaje',
    'Comercio',
    'Servicios y Envíos',
    'Turismo y Rieles',
  ];
  if (raw.sectorThumbnails && typeof raw.sectorThumbnails === 'object') {
    for (const sector of allowedSectors) {
      const clean = sanitizeClientImageUrl(raw.sectorThumbnails[sector]);
      if (clean) sectorThumbnails[sector] = clean;
    }
  }

  const rawGalleries =
    raw.homeGalleries && typeof raw.homeGalleries === 'object'
      ? raw.homeGalleries
      : ({} as Partial<HomeGalleriesConfig>);

  const homeGalleries: HomeGalleriesConfig = {
    hero: normalizeGallerySlot(rawGalleries.hero),
    aquifue: normalizeGallerySlot(rawGalleries.aquifue),
    ruraltech: normalizeGallerySlot(rawGalleries.ruraltech),
  };

  return {
    heroBackgroundUrl: sanitizeClientImageUrl(raw.heroBackgroundUrl),
    heroCaption:
      typeof raw.heroCaption === 'string' && raw.heroCaption.trim()
        ? raw.heroCaption.trim()
        : DEFAULT_SITE_MEDIA_SETTINGS.heroCaption,
    heroHeadline:
      typeof raw.heroHeadline === 'string' && raw.heroHeadline.trim()
        ? raw.heroHeadline.trim()
        : DEFAULT_SITE_MEDIA_SETTINGS.heroHeadline,
    brandLogoUrl: sanitizeClientImageUrl(raw.brandLogoUrl),
    institutionalShieldUrl: sanitizeClientImageUrl(raw.institutionalShieldUrl),
    promoBanners,
    sectorThumbnails,
    homeGalleries,
  };
}

export function loadCachedSiteMediaSettings(): SiteMediaSettings {
  try {
    const raw = window.localStorage.getItem(SITE_SETTINGS_STORAGE_KEY);
    if (!raw) return normalizeSiteMediaSettings(null);
    return normalizeSiteMediaSettings(JSON.parse(raw));
  } catch {
    return normalizeSiteMediaSettings(null);
  }
}

export function saveCachedSiteMediaSettings(settings: SiteMediaSettings): void {
  try {
    window.localStorage.setItem(
      SITE_SETTINGS_STORAGE_KEY,
      JSON.stringify(settings),
    );
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export const SiteSettingsContext = createContext<SiteMediaSettings>(
  DEFAULT_SITE_MEDIA_SETTINGS,
);

export function useSiteSettings(): SiteMediaSettings {
  return useContext(SiteSettingsContext);
}
