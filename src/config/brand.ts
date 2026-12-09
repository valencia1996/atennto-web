/**
 * Configuración centralizada de marca, variables de entorno y política de entorno
 * de ATENNTO (atennto.co).
 *
 * Todos los datos de contacto se pueden sobreescribir vía variables VITE_* en .env
 * sin tocar el código fuente.
 */

const rawEnv = import.meta.env as Record<string, string | boolean | undefined>;

function readEnvString(key: string, fallback: string): string {
  const val = rawEnv[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

/**
 * Bandera estricta de herramientas de desarrollo / sandbox.
 * En producción (import.meta.env.DEV === false) SIEMPRE es false.
 * En desarrollo solo se habilita explícitamente con VITE_ENABLE_SANDBOX=true.
 */
export const IS_DEV_SANDBOX: boolean = Boolean(
  import.meta.env.DEV && rawEnv.VITE_ENABLE_SANDBOX === 'true',
);

export const MIN_PASSWORD_LENGTH = 8;

export const BRAND_CONFIG = {
  name: 'ATENNTO',
  domain: 'atennto.co',
  tagline:
    'Tecnología, software y directorio local de Cisneros y el Nordeste antioqueño.',
  whatsapp: readEnvString('VITE_BRAND_WHATSAPP', '573222014658'),
  email: readEnvString('VITE_BRAND_EMAIL', 'contacto@atennto.co'),
  instagram: readEnvString('VITE_BRAND_INSTAGRAM', '@atennto_cisneros'),
  address: readEnvString(
    'VITE_BRAND_ADDRESS',
    'Cra. Bolívar, Cisneros, Antioquia',
  ),
} as const;

export function formatWhatsAppDisplay(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (clean.startsWith('57') && clean.length === 12) {
    return `+57 ${clean.slice(2, 5)} ${clean.slice(5, 8)} ${clean.slice(8)}`;
  }
  return `+${clean}`;
}

export interface PasswordStrengthFeedback {
  isValid: boolean;
  score: 0 | 1 | 2 | 3;
  label: string;
  barClass: string;
  textClass: string;
}

export function evaluatePasswordStrength(
  password: string,
): PasswordStrengthFeedback {
  const value = password || '';
  if (value.length === 0) {
    return {
      isValid: false,
      score: 0,
      label: `Mínimo ${MIN_PASSWORD_LENGTH} caracteres`,
      barClass: 'bg-slate-200',
      textClass: 'text-slate-500',
    };
  }
  if (value.length < MIN_PASSWORD_LENGTH) {
    const remaining = MIN_PASSWORD_LENGTH - value.length;
    return {
      isValid: false,
      score: 1,
      label: `Faltan ${remaining} ${remaining === 1 ? 'carácter' : 'caracteres'} (mínimo ${MIN_PASSWORD_LENGTH})`,
      barClass: 'bg-[#6B1724]',
      textClass: 'text-[#6B1724]',
    };
  }

  let complexity = 0;
  if (/[A-Z]/.test(value)) complexity += 1;
  if (/[0-9]/.test(value)) complexity += 1;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 12) complexity += 1;

  if (complexity >= 2) {
    return {
      isValid: true,
      score: 3,
      label: 'Contraseña segura',
      barClass: 'bg-[#059669]',
      textClass: 'text-[#059669]',
    };
  }

  return {
    isValid: true,
    score: 2,
    label: 'Válida (agrega números o mayúsculas para mayor seguridad)',
    barClass: 'bg-amber-500',
    textClass: 'text-amber-700',
  };
}
