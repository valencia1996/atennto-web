import { sanitizeClientImageUrl, useSiteSettings } from '../utils/siteSettings';

interface AtenntoLogoProps {
  className?: string;
  variant?: 'default' | 'light';
}

export function AtenntoLogo({
  className = 'h-12 w-auto',
  variant = 'default',
}: AtenntoLogoProps) {
  const siteSettings = useSiteSettings();
  const logoSrc =
    sanitizeClientImageUrl(siteSettings.brandLogoUrl) || '/logo-atennto.png';

  if (variant === 'light') {
    return (
      <span className="inline-flex items-center justify-center rounded-xl bg-white px-2.5 py-1.5 shadow-sm shrink-0">
        <img
          src={logoSrc}
          alt="ATENNTO · Directorio Comercial Gratuito - Cisneros"
          className={`object-contain select-none ${className}`}
          decoding="async"
        />
      </span>
    );
  }

  return (
    <img
      src={logoSrc}
      alt="ATENNTO · Directorio Comercial Gratuito - Cisneros"
      className={`object-contain select-none mix-blend-multiply ${className}`}
      decoding="async"
    />
  );
}
