/**
 * Platform & Native Bridge Utilities (Web / Standalone PWA / Capacitor Android & iOS)
 * Encapsulates environment detection, safe external link handling, and Web Share API
 * without hard-requiring Capacitor native plugins in browser bundles.
 */

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => 'ios' | 'android' | 'web';
  };
}

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') {
    return cap.isNativePlatform();
  }
  const platform = typeof cap.getPlatform === 'function' ? cap.getPlatform() : 'web';
  return platform === 'ios' || platform === 'android';
}

export function getRuntimePlatform(): 'ios-native' | 'android-native' | 'pwa' | 'web' {
  if (typeof window === 'undefined') return 'web';
  const cap = (window as CapacitorWindow).Capacitor;
  if (isNativeCapacitorApp() && cap?.getPlatform) {
    const p = cap.getPlatform();
    if (p === 'ios') return 'ios-native';
    if (p === 'android') return 'android-native';
  }
  if (isStandalonePwa()) return 'pwa';
  return 'web';
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const byDisplayMode =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches);
  const byIosStandalone = nav.standalone === true;
  const byAndroidReferrer =
    typeof document !== 'undefined' && document.referrer.startsWith('android-app://');
  return Boolean(byDisplayMode || byIosStandalone || byAndroidReferrer);
}

export function isIOSDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isClassicIOS = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isClassicIOS || isIPadOS;
}

/**
 * Safe external link navigation compatible with web, standalone PWA, and Capacitor WebView.
 * Uses an anchor click rather than window.open to comply with strict WebView/iframe policies.
 */
export function openExternalUrlSafe(url: string): void {
  if (!url || typeof document === 'undefined') return;
  try {
    const parsed = new URL(url, window.location.origin);
    const allowedProtocols = ['https:', 'http:', 'tel:', 'mailto:', 'whatsapp:'];
    if (!allowedProtocols.includes(parsed.protocol)) return;

    const anchor = document.createElement('a');
    anchor.href = parsed.toString();
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } catch {
    // Ignore malformed URLs safely
  }
}

export interface SharePayload {
  title: string;
  text: string;
  url?: string;
}

/**
 * Shares content using native Web Share API when supported, falling back to clipboard copy.
 */
export async function shareContentNativeOrWeb(
  payload: SharePayload
): Promise<'shared' | 'copied' | 'unsupported'> {
  if (typeof navigator === 'undefined') return 'unsupported';
  const shareUrl = payload.url || (typeof window !== 'undefined' ? window.location.href : '');

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: shareUrl,
      });
      return 'shared';
    } catch {
      // User dismissed native share sheet or browser blocked it
      return 'unsupported';
    }
  }

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(`${payload.title} — ${shareUrl}`);
      return 'copied';
    } catch {
      return 'unsupported';
    }
  }

  return 'unsupported';
}
