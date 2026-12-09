/**
 * Capacitor hybrid app configuration for packaging ATENNTO (atennto.co)
 * into native Android and iOS builds (`npx cap add android` / `npx cap add ios`).
 */
interface AtenntoCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  backgroundColor: string;
  server: {
    androidScheme: 'https' | 'http';
    iosScheme: string;
    cleartext: boolean;
    allowNavigation: string[];
  };
  android: {
    allowMixedContent: boolean;
    captureInput: boolean;
    webContentsDebuggingEnabled: boolean;
  };
  ios: {
    contentInset: 'always' | 'automatic' | 'scrollableAxes' | 'never';
    scrollEnabled: boolean;
    preferredContentMode: 'mobile' | 'desktop' | 'recommended';
  };
  plugins: {
    SplashScreen: {
      launchShowDuration: number;
      launchAutoHide: boolean;
      backgroundColor: string;
      androidScaleType: string;
      showSpinner: boolean;
    };
    StatusBar: {
      style: 'DARK' | 'LIGHT';
      backgroundColor: string;
      overlaysWebView: boolean;
    };
    Keyboard: {
      resize: 'body' | 'ionic' | 'native' | 'none';
      resizeOnFullScreen: boolean;
    };
  };
}

const config: AtenntoCapacitorConfig = {
  appId: 'co.atennto.app',
  appName: 'ATENNTO',
  webDir: 'dist',
  backgroundColor: '#FFFFFF',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
    cleartext: false,
    allowNavigation: [
      'atennto.co',
      '*.atennto.co',
      'checkout.wompi.co',
      'production.wompi.co',
      '*.tile.openstreetmap.org',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'automatic',
    scrollEnabled: true,
    preferredContentMode: 'mobile',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1800,
      launchAutoHide: true,
      backgroundColor: '#6B1724',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#6B1724',
      overlaysWebView: false,
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
