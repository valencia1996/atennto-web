import { MapPin, MessageCircle, Mail, Globe } from 'lucide-react';
import { BRAND_CONFIG, formatWhatsAppDisplay } from '../config/brand';
import { AtenntoLogo } from './AtenntoLogo';
import { PWAInstallButton } from './PWAInstallButton';

export function Footer() {
  const whatsappUrl = `https://wa.me/${BRAND_CONFIG.whatsapp}?text=${encodeURIComponent(
    'Hola ATENNTO, quiero comunicarme con el punto de atención en Cisneros.',
  )}`;

  return (
    <footer className="bg-[#162944] text-slate-200 border-t border-[#457B9D]/30 pb-20 md:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12">
          <div className="md:col-span-5 space-y-4">
            <a
              href="#inicio"
              aria-label="ATENNTO — Volver arriba"
              className="inline-flex items-center rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <AtenntoLogo variant="light" className="h-16 sm:h-20 w-auto" />
            </a>
            <p className="text-sm text-slate-300 leading-relaxed max-w-sm">
              {BRAND_CONFIG.tagline}
            </p>
            <p className="text-xs text-slate-400">
              <span className="text-white font-medium">{BRAND_CONFIG.domain}</span>
            </p>
            <PWAInstallButton variant="footer" />
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="font-display text-sm font-bold text-white">
              Secciones
            </h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>
                <a href="#directorio" className="hover:text-white transition-colors">
                  Directorio
                </a>
              </li>
              <li>
                <a href="#aquifue" className="hover:text-white transition-colors">
                  Aquí Fue
                </a>
              </li>
              <li>
                <a href="#servicios" className="hover:text-white transition-colors">
                  Servicios
                </a>
              </li>
              <li>
                <a href="#desarrollo" className="hover:text-white transition-colors">
                  Desarrollo
                </a>
              </li>
              <li>
                <a href="#planes" className="hover:text-white transition-colors">
                  Planes
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-white">
              Contacto
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{BRAND_CONFIG.address}</span>
              </li>
              <li>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 hover:text-white transition-colors"
                >
                  <MessageCircle
                    className="w-4 h-4 text-emerald-300 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formatWhatsAppDisplay(BRAND_CONFIG.whatsapp)}</span>
                </a>
              </li>
              {BRAND_CONFIG.instagram && (
                <li className="flex items-center gap-2.5">
                  <Globe
                    className="w-4 h-4 text-sky-300 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{BRAND_CONFIG.instagram}</span>
                </li>
              )}
              <li>
                <a
                  href={`mailto:${BRAND_CONFIG.email}`}
                  className="inline-flex items-center gap-2.5 hover:text-white transition-colors"
                >
                  <Mail
                    className="w-4 h-4 text-sky-300 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{BRAND_CONFIG.email}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Enlaces legales institucionales (3 pestañas) y contacto directo */}
        <div className="mt-10 pt-6 border-t border-[#457B9D]/25 space-y-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => window.abrirModalTerminos?.('general')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Términos y Condiciones
            </button>
            <button
              type="button"
              onClick={() => window.abrirModalTerminos?.('afiliacion')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Acuerdo de Afiliación Comercial
            </button>
            <button
              type="button"
              onClick={() => window.abrirModalTerminos?.('pqrs')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Habeas Data y Reversión PQRS
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-300">
            <p className="font-medium text-white">
              Contacto directo:{' '}
              <a
                href={`mailto:${BRAND_CONFIG.email}`}
                className="underline hover:text-emerald-300"
              >
                {BRAND_CONFIG.email}
              </a>{' '}
              · {BRAND_CONFIG.address}.
            </p>
            <p className="text-slate-400">
              © {new Date().getFullYear()} {BRAND_CONFIG.name} · {BRAND_CONFIG.domain}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
