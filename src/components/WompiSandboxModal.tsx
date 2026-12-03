import { useState } from 'react';
import { CheckCircle2, CreditCard, ShieldCheck, X, XCircle } from 'lucide-react';
import { formatCop } from '../data/directory';
import {
  computeWompiCommission,
  type WompiGatewayConfig,
  type WompiPaymentRequest,
} from '../utils/wompiGateway';

interface WompiSandboxModalProps {
  request: WompiPaymentRequest | null;
  config: WompiGatewayConfig;
  onSimulateResult: (status: 'APPROVED' | 'DECLINED', paymentMethod: string) => void;
  onClose: () => void;
}

export function WompiSandboxModal({
  request,
  config,
  onSimulateResult,
  onClose,
}: WompiSandboxModalProps) {
  const [selectedMethod, setSelectedMethod] = useState('Nequi');

  if (!request) return null;

  const fees = computeWompiCommission(
    request.tipoFlujo,
    request.amountCop,
    request.subtotalBaseCop,
    config,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wompi-sandbox-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 w-[94vw] max-w-lg max-h-[85dvh] flex flex-col overflow-hidden rounded-2xl my-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="shrink-0 bg-[#1D3557] text-white p-4 sm:px-6 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-white/15 inline-flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-white/80 break-words">
                Wompi Bancolombia · Modo Pruebas (Sandbox)
              </p>
              <h2
                id="wompi-sandbox-modal-title"
                className="font-display text-base font-bold break-words leading-snug"
              >
                Simulador de Pasarela Digital
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar simulador Wompi"
            className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          <div className="bg-[#FAF6F0] border border-[#8C4A27]/25 rounded-xl p-4 space-y-2 text-xs">
            <div className="flex justify-between gap-3">
              <span className="text-slate-600">Concepto</span>
              <strong className="text-right text-[#1D3557]">
                {request.concepto}
              </strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-600">Referencia única</span>
              <span className="font-mono text-[#1A1D20] truncate max-w-[200px]">
                {request.reference}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-600">Llave pública</span>
              <span className="font-mono text-slate-700 truncate max-w-[190px]">
                {config.wompiPublicKey}
              </span>
            </div>
            {request.tipoFlujo === 'carriel' && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-600">
                  Comisión reporte ({fees.comisionPorcentaje}% + fija)
                </span>
                <span className="font-mono tabular-nums text-slate-700">
                  {formatCop(fees.comisionTotalCop)}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-[#8C4A27]/20 flex justify-between items-baseline">
              <span className="text-sm font-bold text-[#1D3557]">
                Total a cobrar
              </span>
              <span className="font-mono text-lg font-bold text-[#6B1724] tabular-nums">
                {formatCop(request.amountCop)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="wompi-sandbox-method"
              className="block text-xs font-bold text-[#1D3557]"
            >
              Medio de pago simulado
            </label>
            <select
              id="wompi-sandbox-method"
              value={selectedMethod}
              onChange={(e) => setSelectedMethod(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white min-h-[44px]"
            >
              <option value="Nequi">Nequi (Pago inmediato)</option>
              <option value="PSE Bancolombia">
                PSE (Cuenta de ahorros / Bancolombia)
              </option>
              <option value="Tarjeta Crédito/Débito">
                Tarjeta Visa / Mastercard
              </option>
            </select>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-600 bg-[#F8F9FA] border border-slate-200 rounded-lg p-3">
            <ShieldCheck
              className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              Modo pruebas activo: valida ambos resultados sin cobrar dinero real.
              Al configurar tu llave <code>pub_prod_...</code> en Producción desde
              la Torre de Control, se abrirá el Widget oficial de Wompi Colombia.
            </p>
          </div>
        </div>

        <footer className="shrink-0 bg-white border-t border-slate-200 p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => onSimulateResult('APPROVED', selectedMethod)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs sm:text-sm font-bold transition-colors min-h-[46px]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Simular Aprobada</span>
          </button>
          <button
            type="button"
            onClick={() => onSimulateResult('DECLINED', selectedMethod)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg border border-[#6B1724]/30 bg-rose-50 hover:bg-rose-100 text-[#6B1724] text-xs sm:text-sm font-bold transition-colors min-h-[46px]"
          >
            <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Simular Rechazada</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
