import { ShieldCheck, Sprout, Clock, AlertTriangle } from 'lucide-react';
import {
  KYB_PENDING_MAX_ITEM_PRICE_COP,
  formatCop,
  getEffectiveBusinessKybStatus,
  type BusinessRecord,
} from '../data/directory';

interface MerchantKybSealProps {
  business: Pick<
    BusinessRecord,
    'kybStatus' | 'publicStatus' | 'plan' | 'sector' | 'nombre' | 'kyb'
  >;
  variant?: 'inline' | 'compact' | 'banner';
}

export function MerchantKybSeal({
  business,
  variant = 'inline',
}: MerchantKybSealProps) {
  const status = getEffectiveBusinessKybStatus(business);

  if (variant === 'compact') {
    if (status === 'aprobado_formal') {
      return (
        <span
          title="Empresa Legalmente Constituida · Ideal para compras corporativas y turismo institucional"
          className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#1D3557] leading-tight whitespace-nowrap"
        >
          <ShieldCheck className="w-3 h-3 text-[#1D3557] shrink-0" aria-hidden="true" />
          <span>Empresa Registrada</span>
          <span className="text-amber-700 font-extrabold" aria-hidden="true">
            · Formal
          </span>
        </span>
      );
    }
    if (status === 'aprobado_tradicional') {
      return (
        <span
          title="Comercio Tradicional Verificado · Autenticidad, arraigo y respaldo comunitario en Cisneros"
          className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-[#1B4332] leading-tight whitespace-nowrap"
        >
          <Sprout className="w-3 h-3 text-[#059669] shrink-0" aria-hidden="true" />
          <span>Tradición de Cisneros</span>
        </span>
      );
    }
    if (status === 'pendiente_verificacion') {
      return (
        <span
          title={`En auditoría KYB ATENNTO · Tope temporal de ${formatCop(KYB_PENDING_MAX_ITEM_PRICE_COP)} por producto`}
          className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-amber-800 leading-tight whitespace-nowrap"
        >
          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>En proceso de verificación</span>
        </span>
      );
    }
    return null;
  }

  if (variant === 'inline') {
    if (status === 'aprobado_formal') {
      return (
        <span
          title="Empresa Legalmente Constituida · Respaldo formal para compras corporativas y turismo institucional"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-300/90 bg-gradient-to-r from-[#1D3557] to-[#264673] text-white text-[11px] font-bold whitespace-nowrap"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span>Empresa Registrada</span>
          <span className="text-amber-300 font-semibold">· Sello Formal</span>
        </span>
      );
    }
    if (status === 'aprobado_tradicional') {
      return (
        <span
          title="Comercio Tradicional Verificado · Autenticidad, arraigo y respaldo comunitario local"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#059669]/30 bg-emerald-50 text-[#1B4332] text-[11px] font-bold whitespace-nowrap"
        >
          <Sprout className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
          <span>Tradición de Cisneros</span>
        </span>
      );
    }
    if (status === 'pendiente_verificacion') {
      return (
        <span
          title={`En proceso de validación KYB ATENNTO · Productos hasta ${formatCop(KYB_PENDING_MAX_ITEM_PRICE_COP)}`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 text-amber-900 text-[11px] font-semibold whitespace-nowrap"
        >
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>En proceso de verificación</span>
        </span>
      );
    }
    if (status === 'rechazado') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#6B1724]/30 bg-rose-50 text-[#6B1724] text-[11px] font-bold whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Solicitud rechazada</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 bg-slate-100 text-slate-700 text-[11px] font-bold whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Comercio suspendido</span>
      </span>
    );
  }

  // Banner variant (Local Virtual / Merchant Dashboard)
  if (status === 'aprobado_formal') {
    return (
      <div className="bg-[#F8FAFC] border border-[#1D3557]/25 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1D3557] text-amber-300 inline-flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-bold text-[#0F172A]">
              Empresa Registrada · Empresa Legalmente Constituida
            </p>
            <p className="text-xs text-slate-600">
              Documentación comercial auditada por ATENNTO. Inspira confianza para
              compras corporativas, facturación y turismo institucional.
              {business.kyb?.nit ? ` · NIT ${business.kyb.nit}` : ''}
              {business.kyb?.rntNumber ? ` · RNT ${business.kyb.rntNumber}` : ''}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold text-amber-800 whitespace-nowrap shrink-0">
          Sello Formal
        </span>
      </div>
    );
  }

  if (status === 'aprobado_tradicional') {
    return (
      <div className="bg-emerald-50/70 border border-[#059669]/25 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1B4332] text-white inline-flex items-center justify-center shrink-0 mt-0.5">
            <Sprout className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-bold text-[#1B4332]">
              Tradición de Cisneros · Comercio Tradicional Verificado
            </p>
            <p className="text-xs text-slate-700">
              Identidad, arraigo físico y referencia comunitaria validados por
              ATENNTO. Respaldo real al comercio local y economía popular.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold text-[#059669] whitespace-nowrap shrink-0">
          Comercio Verificado
        </span>
      </div>
    );
  }

  if (status === 'pendiente_verificacion') {
    return (
      <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-start gap-2.5">
        <Clock
          className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="space-y-0.5">
          <p className="text-xs sm:text-sm font-bold text-amber-950">
            En proceso de verificación KYB ATENNTO
          </p>
          <p className="text-xs text-amber-900">
            Este comercio está siendo auditado por el equipo de seguridad. Mientras
            se completa la validación, el catálogo tiene un tope preventivo de{' '}
            <strong className="font-mono tabular-nums">
              {formatCop(KYB_PENDING_MAX_ITEM_PRICE_COP)}
            </strong>{' '}
            por producto.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-rose-50 border border-[#6B1724]/30 rounded-xl px-4 py-3 flex items-start gap-2.5">
      <AlertTriangle
        className="w-4 h-4 text-[#6B1724] shrink-0 mt-0.5"
        aria-hidden="true"
      />
      <div className="space-y-0.5">
        <p className="text-xs sm:text-sm font-bold text-[#6B1724]">
          {status === 'rechazado'
            ? 'Solicitud de verificación rechazada'
            : 'Comercio suspendido preventivamente'}
        </p>
        <p className="text-xs text-slate-700">
          {business.kyb?.reviewNote ||
            'Contacta al equipo de soporte de ATENNTO en Cisneros para regularizar la verificación del establecimiento.'}
        </p>
      </div>
    </div>
  );
}
