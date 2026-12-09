import { useState } from 'react';
import {
  ArrowRight,
  LogIn,
  Shield,
  Store,
  Truck,
  UserPlus,
} from 'lucide-react';
import cocoAmableImg from '../assets/images/coco_amable_1794941954869.jpg';
import { AtenntoLogo } from './AtenntoLogo';
import { CarrielIcon } from './CarrielIcon';

interface WelcomeGatewayViewProps {
  onEnterAsGuestBuyer: () => void;
  onOpenBuyerLogin: () => void;
  onOpenMerchantLogin: () => void;
  onOpenMerchantRegister: () => void;
  onOpenCourierConsole: () => void;
  onOpenSuperadminLogin: () => void;
}

export function WelcomeGatewayView({
  onEnterAsGuestBuyer,
  onOpenBuyerLogin,
  onOpenMerchantLogin,
  onOpenMerchantRegister,
  onOpenCourierConsole,
  onOpenSuperadminLogin,
}: WelcomeGatewayViewProps) {
  const [cocoImgError, setCocoImgError] = useState(false);

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden flex flex-col bg-[#F8F9FA] text-[#1A1D20]">
      {/* Franja superior identitaria de Cisneros (Vinotinto · Verde Bosque · Azul Profundo) */}
      <div className="h-1.5 w-full grid grid-cols-3 shrink-0" aria-hidden="true">
        <div className="bg-[#6B1724]" />
        <div className="bg-[#1B4332]" />
        <div className="bg-[#1D3557]" />
      </div>

      {/* Cabecera limpia de la Compuerta */}
      <header className="bg-white border-b border-slate-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <AtenntoLogo className="h-12 sm:h-14 w-auto" />
          <p className="text-xs sm:text-sm font-medium text-slate-500 text-right">
            Cisneros · Nordeste Antioqueño
          </p>
        </div>
      </header>

      {/* Cuerpo principal centrado y Mobile-First */}
      <main className="flex-1 flex flex-col justify-center max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8 sm:space-y-10">
        {/* Saludo de COCO y Título Institucional */}
        <section className="flex flex-col sm:flex-row items-center sm:items-start gap-5 sm:gap-6 max-w-3xl mx-auto text-center sm:text-left">
          <div className="relative shrink-0">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden bg-white border-2 border-[#6B1724] shadow-sm">
              {!cocoImgError ? (
                <img
                  src={cocoAmableImg}
                  alt="COCO con su sombrero campesino dándote la bienvenida a ATENNTO"
                  referrerPolicy="no-referrer"
                  onError={() => setCocoImgError(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#6B1724]/10 text-[#6B1724] font-display font-bold text-lg">
                  COCO
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2 min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-[#6B1724] tracking-wide">
              ¡Quiubo pues! Soy COCO — ¿Cómo quieres entrar hoy a ATENNTO?
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#1D3557] tracking-tight leading-tight">
              Bienvenido a ATENNTO Cisneros y el Nordeste
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Elige tu perfil para personalizar tu experiencia en el pueblo.
            </p>
          </div>
        </section>

        {/* 3 Tarjetas Principales de Selección de Perfil */}
        <section
          aria-label="Selección de perfil de entrada"
          className="grid grid-cols-1 md:grid-cols-3 gap-5"
        >
          {/* Perfil 1: Comprador / Turista / Vecino */}
          <article className="bg-white border border-slate-200 hover:border-[#6B1724]/50 rounded-2xl p-6 shadow-sm transition-colors flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#6B1724]/8 border border-[#6B1724]/15 flex items-center justify-center shrink-0">
                  <CarrielIcon variant="color" className="w-7 h-7" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B1724]">
                    Vitrina y Carriel
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#1D3557] leading-snug">
                    Comprador / Turista / Vecino
                  </h2>
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                Quiero explorar locales, armar mi carriel o pedir mandados
              </p>

              <p className="text-xs text-slate-500">
                Directorio local · Carriel Montañero · Rastreo en vivo
              </p>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onEnterAsGuestBuyer}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-bold transition-colors whitespace-nowrap min-h-[46px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1724]"
              >
                <span>Entrar a la vitrina</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenBuyerLogin}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F8F9FA] hover:bg-slate-100 border border-slate-200 text-[#1D3557] text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px]"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Iniciar sesión o registrarme</span>
              </button>
            </div>
          </article>

          {/* Perfil 2: Comerciante */}
          <article className="bg-white border border-slate-200 hover:border-[#1B4332]/50 rounded-2xl p-6 shadow-sm transition-colors flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#1B4332]/10 border border-[#1B4332]/20 text-[#1B4332] flex items-center justify-center shrink-0">
                  <Store className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#1B4332]">
                    Local Virtual y Comandas
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#1D3557] leading-snug">
                    Comerciante
                  </h2>
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                Tengo un negocio, quiero gestionar mis productos, comandas y
                ventas
              </p>

              <p className="text-xs text-slate-500">
                Catálogo · Pedidos recibidos · Balance y dispersión
              </p>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onOpenMerchantLogin}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-bold transition-colors whitespace-nowrap min-h-[46px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332]"
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Acceder a mi negocio</span>
              </button>

              <button
                type="button"
                onClick={onOpenMerchantRegister}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F8F9FA] hover:bg-slate-100 border border-slate-200 text-[#1B4332] text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px]"
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Registrar mi negocio gratis</span>
              </button>
            </div>
          </article>

          {/* Perfil 3: Mandadero Rural ("Aquí Fue") */}
          <article className="bg-white border border-slate-200 hover:border-[#1D3557]/50 rounded-2xl p-6 shadow-sm transition-colors flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#1D3557]/10 border border-[#1D3557]/20 text-[#1D3557] flex items-center justify-center shrink-0">
                  <Truck className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#1D3557]">
                    Logística Rural
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#1D3557] leading-snug">
                    Mandadero Rural (&ldquo;Aquí Fue&rdquo;)
                  </h2>
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                Hago domicilios y carreras a pie, cicla, moto, motocarro o
                bestia
              </p>

              <p className="text-xs text-slate-500">
                A pie · Cicla · Moto · Motocarro · Bestia · Rutas veredales
              </p>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onOpenCourierConsole}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1D3557] hover:bg-[#162944] text-white text-sm font-bold transition-colors whitespace-nowrap min-h-[46px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3557]"
              >
                <span aria-hidden="true">🟢</span>
                <span>Consola de Mandaderos</span>
              </button>

              <p className="text-[11px] text-slate-500 text-center leading-snug px-1">
                Activa tu estado <strong className="text-[#1B4332]">En servicio</strong> y gestiona tus fletes
              </p>
            </div>
          </article>
        </section>
      </main>

      {/* Pie de página con el 4to perfil sutil: Acceso Equipo ATENNTO */}
      <footer className="bg-white border-t border-slate-200/80 py-5 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 text-center sm:text-left">
            <p className="text-xs text-slate-500">
              ATENNTO · admin@atennto.co · Cra. Bolívar, Cisneros, Antioquia
            </p>
            <button
              type="button"
              onClick={onOpenSuperadminLogin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#1D3557] transition-colors py-1.5 px-2.5 rounded-lg hover:bg-slate-100"
            >
              <Shield className="w-3.5 h-3.5 text-[#1D3557]/70 shrink-0" aria-hidden="true" />
              <span>¿Eres del equipo de administración? Ingresa aquí</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => window.abrirModalTerminos?.('general')}
              className="hover:text-[#1D3557] underline underline-offset-4 transition-colors"
            >
              Términos y Condiciones
            </button>
            <button
              type="button"
              onClick={() => window.abrirModalTerminos?.('afiliacion')}
              className="hover:text-[#1D3557] underline underline-offset-4 transition-colors"
            >
              Acuerdo de Afiliación Comercial
            </button>
            <button
              type="button"
              onClick={() => window.abrirModalTerminos?.('pqrs')}
              className="hover:text-[#1D3557] underline underline-offset-4 transition-colors"
            >
              Habeas Data y Reversión PQRS
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
