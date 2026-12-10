import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FlaskConical,
  Search,
  Settings,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { formatCop } from '../data/directory';
import {
  exportWompiTransactionsCsv,
  getWompiKeyEnvironment,
  isSandboxWompiTransaction,
  isValidWompiPublicKey,
  type WompiGatewayConfig,
  type WompiTransactionRecord,
} from '../utils/wompiGateway';
import { IS_DEV_SANDBOX } from '../config/brand';

interface WompiGatewayAdminTabProps {
  config: WompiGatewayConfig;
  transactions: WompiTransactionRecord[];
  onSaveConfig: (
    next: WompiGatewayConfig,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onNotify?: (msg: string) => void;
  readOnly?: boolean;
}

const FLOW_LABELS: Record<WompiTransactionRecord['tipoFlujo'], string> = {
  carriel: 'Carriel Montañero',
  membresia_comercio: 'Membresía Comercial',
  auditoria_whatsapp: 'Auditoría WhatsApp',
  recarga_mandadero: 'Recarga Mandadero',
  anticipo_cita: 'Anticipo de Cita',
};

export function WompiGatewayAdminTab({
  config,
  transactions,
  onSaveConfig,
  onNotify,
  readOnly = false,
}: WompiGatewayAdminTabProps) {
  const [publicKey, setPublicKey] = useState(config.wompiPublicKey);
  const [comisionPct, setComisionPct] = useState(
    String(config.comisionPorcentaje),
  );
  const [tarifaFija, setTarifaFija] = useState(String(config.tarifaFijaCop));
  const [urlRedireccion, setUrlRedireccion] = useState(config.urlRedireccion);
  const keyEnv = getWompiKeyEnvironment(config.wompiPublicKey);

  useEffect(() => {
    setPublicKey(config.wompiPublicKey);
    setComisionPct(String(config.comisionPorcentaje));
    setTarifaFija(String(config.tarifaFijaCop));
    setUrlRedireccion(config.urlRedireccion);
  }, [config]);

  const [envFilter, setEnvFilter] = useState<'ALL' | 'REAL' | 'SANDBOX'>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'APPROVED' | 'DECLINED' | 'PENDING'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const metrics = useMemo(() => {
    let realApprovedCount = 0;
    let realApprovedVolume = 0;
    let realTotalCommission = 0;
    let sandboxApprovedCount = 0;
    let sandboxApprovedVolume = 0;
    let declinedOrPending = 0;

    transactions.forEach((t) => {
      const isSandbox = isSandboxWompiTransaction(t);
      if (t.estado === 'APPROVED') {
        const computedComm =
          t.comisionTotalCop > 0
            ? t.comisionTotalCop
            : t.tipoFlujo === 'carriel'
              ? Math.round((t.subtotalBaseCop * config.comisionPorcentaje) / 100) +
                config.tarifaFijaCop
              : 0;
        if (isSandbox) {
          sandboxApprovedCount += 1;
          sandboxApprovedVolume += t.montoCop;
        } else {
          realApprovedCount += 1;
          realApprovedVolume += t.montoCop;
          realTotalCommission += computedComm;
        }
      } else {
        declinedOrPending += 1;
      }
    });

    return {
      realApprovedCount,
      realApprovedVolume,
      realTotalCommission,
      sandboxApprovedCount,
      sandboxApprovedVolume,
      declinedOrPending,
    };
  }, [transactions, config.comisionPorcentaje, config.tarifaFijaCop]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      const isSandbox = isSandboxWompiTransaction(t);
      if (envFilter === 'REAL' && isSandbox) return false;
      if (envFilter === 'SANDBOX' && !isSandbox) return false;
      if (statusFilter !== 'ALL' && t.estado !== statusFilter) return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        t.reference.toLowerCase().includes(q) ||
        t.concepto.toLowerCase().includes(q) ||
        (t.entidadNombre || '').toLowerCase().includes(q) ||
        t.metodoPago.toLowerCase().includes(q)
      );
    });
  }, [transactions, envFilter, statusFilter, searchQuery]);

  const handleSubmitConfig = async (e: FormEvent) => {
    e.preventDefault();
    const cleanKey = publicKey.trim();
    if (/^prv_/i.test(cleanKey)) {
      onNotify?.(
        IS_DEV_SANDBOX
          ? 'Seguridad: NUNCA ingreses una llave privada (prv_...) en el navegador. Usa únicamente la llave pública (pub_prod_... o pub_test_...).'
          : 'Seguridad: NUNCA ingreses una llave privada (prv_...) en el navegador. Usa únicamente la llave pública de producción (pub_prod_...).',
      );
      return;
    }
    if (!IS_DEV_SANDBOX && /^pub_test_/i.test(cleanKey)) {
      onNotify?.(
        'En entorno de producción no se permiten llaves de prueba (pub_test_...). Ingresa tu llave pública oficial pub_prod_....',
      );
      return;
    }
    if (!isValidWompiPublicKey(cleanKey)) {
      onNotify?.(
        IS_DEV_SANDBOX
          ? 'Ingresa una llave pública válida de Wompi (formato pub_prod_... o pub_test_...).'
          : 'Ingresa una llave pública válida de producción de Wompi (formato pub_prod_...).',
      );
      return;
    }
    const parsedPct = Math.max(0, Math.min(25, Number(comisionPct) || 0));
    const parsedFixed = Math.max(
      0,
      Math.min(50000, Math.round(Number(tarifaFija) || 0)),
    );
    const nextConfig: WompiGatewayConfig = {
      wompiPublicKey: cleanKey,
      modoPasarela: 'produccion',
      moneda: 'COP',
      urlRedireccion:
        urlRedireccion.trim() || `${window.location.origin}/?transaccion=exitosa`,
      comisionPorcentaje: parsedPct,
      tarifaFijaCop: parsedFixed,
    };
    const nextEnv = getWompiKeyEnvironment(cleanKey);
    const result = await onSaveConfig(nextConfig);
    if (result && result.ok === false) {
      onNotify?.(
        result.error ||
          'No se pudo guardar la configuración de Wompi en SQLite.',
      );
      return;
    }
    onNotify?.(
      `Pasarela Wompi guardada en SQLite (${nextEnv === 'produccion' ? 'Producción' : 'Pruebas oficiales Wompi'} · Comisión ${nextConfig.comisionPorcentaje}% + ${formatCop(nextConfig.tarifaFijaCop)}).`,
    );
  };

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      onNotify?.('No hay transacciones para exportar en el filtro actual.');
      return;
    }
    exportWompiTransactionsCsv(filteredTransactions);
    onNotify?.(
      `Reporte CSV/Excel descargado con ${filteredTransactions.length} transacción(es).`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y configuración central de Wompi */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#6B1724]">
              Pasarela de Pagos Digitales · Wompi Bancolombia (COP)
            </p>
            <h2 className="font-display text-xl font-bold text-[#1D3557] inline-flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#6B1724]" aria-hidden="true" />
              <span>Gestión de Pasarela y Transacciones</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Configura tu llave pública oficial de Wompi (VITE_WOMPI_PUBLIC_KEY
              {IS_DEV_SANDBOX
                ? ' · pub_prod_... o pub_test_...'
                : ' · pub_prod_...'}
              ) y audita los cobros del Carriel Montañero, membresías
              comerciales y recargas de mandaderos.
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border self-start lg:self-auto ${
              keyEnv === 'produccion'
                ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/30'
                : keyEnv === 'pruebas'
                  ? 'bg-blue-50 text-[#1D3557] border-[#1D3557]/30'
                  : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>
              {keyEnv === 'produccion'
                ? 'Wompi Producción Activo'
                : keyEnv === 'pruebas'
                  ? 'Wompi Pruebas Activo (Widget Oficial)'
                  : 'Pendiente Llave Pública Wompi'}
            </span>
          </span>
        </div>

        <form
          onSubmit={handleSubmitConfig}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 pt-4 border-t border-slate-200"
        >
          <div className="md:col-span-2 lg:col-span-3 space-y-1">
            <label
              htmlFor="wompi-pub-key"
              className="block text-xs font-bold text-[#1D3557]"
            >
              {IS_DEV_SANDBOX
                ? 'Llave Pública Wompi (pub_prod_... o pub_test_... · nunca prv_...)'
                : 'Llave Pública Wompi de Producción (pub_prod_... · nunca prv_...)'}
            </label>
            <input
              id="wompi-pub-key"
              type="text"
              value={publicKey}
              onChange={(e) => setPublicKey(e.target.value)}
              placeholder={
                IS_DEV_SANDBOX ? 'pub_prod_... o pub_test_...' : 'pub_prod_...'
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm font-mono bg-white"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="wompi-comm-pct"
              className="block text-xs font-bold text-[#1D3557]"
            >
              Comisión % Carriel
            </label>
            <input
              id="wompi-comm-pct"
              type="number"
              min={0}
              max={25}
              step={0.1}
              value={comisionPct}
              onChange={(e) => setComisionPct(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono bg-white"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="wompi-fixed-fee"
              className="block text-xs font-bold text-[#1D3557]"
            >
              Tarifa Fija (COP)
            </label>
            <input
              id="wompi-fixed-fee"
              type="number"
              min={0}
              max={50000}
              step={100}
              value={tarifaFija}
              onChange={(e) => setTarifaFija(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono bg-white"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-3 space-y-1">
            <label
              htmlFor="wompi-redirect-url"
              className="block text-xs font-bold text-[#1D3557]"
            >
              URL de Redirección Post-Pago
            </label>
            <input
              id="wompi-redirect-url"
              type="url"
              value={urlRedireccion}
              onChange={(e) => setUrlRedireccion(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm font-mono bg-white"
            />
          </div>

          <div className="md:col-span-2 flex items-end justify-end">
            <button
              type="submit"
              disabled={readOnly}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#152843] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold transition-colors min-h-[44px]"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span>
                {readOnly ? 'Modo Solo Lectura' : 'Guardar Configuración Wompi'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* KPIs Financieros: Separación estricta Producción Real vs Pruebas/Sandbox */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-emerald-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-[#1B4332]">
            Volumen Real (Producción)
          </p>
          <p className="font-mono text-2xl font-bold text-[#1B4332] tabular-nums">
            {formatCop(metrics.realApprovedVolume)}
          </p>
          <p className="text-[11px] text-slate-500">
            {metrics.realApprovedCount} pago(s) confirmado(s) reales
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-[#6B1724]">
            Comisiones Reales Calculadas
          </p>
          <p className="font-mono text-2xl font-bold text-[#6B1724] tabular-nums">
            {formatCop(metrics.realTotalCommission)}
          </p>
          <p className="text-[11px] text-slate-500">
            Carriel: {config.comisionPorcentaje}% subtotal +{' '}
            {formatCop(config.tarifaFijaCop)} fija
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-[#1D3557] inline-flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Volumen Pruebas / Sandbox</span>
          </p>
          <p className="font-mono text-2xl font-bold text-slate-700 tabular-nums">
            {formatCop(metrics.sandboxApprovedVolume)}
          </p>
          <p className="text-[11px] text-slate-500">
            {metrics.sandboxApprovedCount} movimiento(s) excluidos del ingreso real
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-amber-800">
            Rechazadas / Pendientes
          </p>
          <p className="font-mono text-2xl font-bold text-amber-800 tabular-nums">
            {metrics.declinedOrPending}
          </p>
          <p className="text-[11px] text-slate-500">
            Intentos sin confirmación bancaria
          </p>
        </div>
      </div>

      {/* Tabla de Transacciones + Exportación CSV/Excel */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ALL', label: 'Entorno: Todos' },
                { id: 'REAL', label: 'Solo Real' },
                { id: 'SANDBOX', label: 'Solo Sandbox' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setEnvFilter(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  envFilter === btn.id
                    ? 'bg-[#1D3557] text-white border-[#1D3557]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {btn.label}
              </button>
            ))}

            <span className="h-5 w-px bg-slate-200 hidden sm:inline-block" aria-hidden="true" />

            {(
              [
                { id: 'ALL', label: `Estados (${transactions.length})` },
                { id: 'APPROVED', label: 'Aprobadas' },
                { id: 'DECLINED', label: 'Rechazadas' },
                { id: 'PENDING', label: 'Pendientes' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  statusFilter === btn.id
                    ? 'bg-[#6B1724] text-white border-[#6B1724]'
                    : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:bg-slate-100'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ID, referencia, comercio..."
                className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap min-h-[40px]"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Exportar Reporte CSV</span>
            </button>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CreditCard
              className="w-9 h-9 text-slate-300 mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-bold text-[#1D3557]">
              Aún no hay transacciones digitales registradas
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Cuando un cliente pague en línea desde el Carriel Montañero, un
              comercio active su membresía o un mandadero recargue su cupo vía
              Wompi, cada movimiento aparecerá aquí automáticamente.
            </p>
          </div>
        ) : (
          <>
            {/* Vista en tarjetas para móvil (< 768px) */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredTransactions.map((tx) => {
                const isApproved = tx.estado === 'APPROVED';
                const isDeclined =
                  tx.estado === 'DECLINED' || tx.estado === 'ERROR';
                return (
                  <article key={tx.id} className="p-4 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-[#1D3557] truncate">
                          {tx.id}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 truncate">
                          {tx.reference}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border shrink-0 ${
                          isApproved
                            ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                            : isDeclined
                              ? 'bg-rose-50 text-[#6B1724] border-[#6B1724]/25'
                              : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}
                      >
                        {isApproved ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{tx.estado}</span>
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {tx.concepto}
                      </p>
                      <p className="text-xs text-slate-500">
                        {FLOW_LABELS[tx.tipoFlujo]} · {tx.metodoPago} ·{' '}
                        {tx.fechaTexto}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <p className="text-[11px] text-slate-500">Monto</p>
                        <p className="font-mono font-bold text-[#1D3557] tabular-nums">
                          {formatCop(tx.montoCop)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-slate-500">Comisión</p>
                        <p className="font-mono font-semibold text-[#6B1724] tabular-nums">
                          {tx.comisionTotalCop > 0
                            ? formatCop(tx.comisionTotalCop)
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Vista en tabla para tablet/escritorio (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4 font-bold">ID / Referencia</th>
                    <th className="py-3 px-4 font-bold">Fecha</th>
                    <th className="py-3 px-4 font-bold">Concepto</th>
                    <th className="py-3 px-4 font-bold">Medio</th>
                    <th className="py-3 px-4 font-bold text-right">Monto</th>
                    <th className="py-3 px-4 font-bold text-right">Comisión</th>
                    <th className="py-3 px-4 font-bold text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.map((tx) => {
                    const isApproved = tx.estado === 'APPROVED';
                    const isDeclined =
                      tx.estado === 'DECLINED' || tx.estado === 'ERROR';
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 align-top">
                          <p className="font-mono font-bold text-[#1D3557]">
                            {tx.id}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {tx.reference}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap text-slate-600 text-xs">
                          {tx.fechaTexto}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <p className="font-semibold text-[#0F172A]">
                            {tx.concepto}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {FLOW_LABELS[tx.tipoFlujo]} · Producción
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top text-xs text-slate-700 whitespace-nowrap">
                          {tx.metodoPago}
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono font-bold text-[#1D3557] tabular-nums whitespace-nowrap">
                          {formatCop(tx.montoCop)}
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono text-xs text-[#6B1724] tabular-nums whitespace-nowrap">
                          {tx.comisionTotalCop > 0
                            ? formatCop(tx.comisionTotalCop)
                            : '—'}
                        </td>
                        <td className="py-3 px-4 align-top text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                              isApproved
                                ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                                : isDeclined
                                  ? 'bg-rose-50 text-[#6B1724] border-[#6B1724]/25'
                                  : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            {isApproved ? (
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{tx.estado}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
