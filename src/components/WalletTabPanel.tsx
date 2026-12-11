import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  Wallet,
  Building2,
  CreditCard,
  ArrowDownToLine,
  CheckCircle2,
  ShieldCheck,
  Clock,
  Receipt,
} from 'lucide-react';
import {
  PLAN_MONTHLY_PRICE_COP,
  formatCop,
  type AtenntoBillingConfig,
  type BusinessRecord,
  type OrderRecord,
  type ReceiverBankAccount,
  type WalletTransaction,
} from '../data/directory';
import { isMaskedSensitiveValue, maskSensitiveValue } from '../utils/piiMask';

interface WalletTabPanelProps {
  business: BusinessRecord;
  orders: OrderRecord[];
  transactions: WalletTransaction[];
  onSaveReceiverAccount: (
    account: ReceiverBankAccount,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onSaveBillingConfig: (
    config: AtenntoBillingConfig,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onRequestBankTransfer: (
    businessId: string,
    amount: number,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onCrossMembershipFromBalance: (
    businessId: string,
    amount: number,
    planLabel: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
}

export function WalletTabPanel({
  business,
  orders,
  transactions,
  onSaveReceiverAccount,
  onSaveBillingConfig,
  onRequestBankTransfer,
  onCrossMembershipFromBalance,
}: WalletTabPanelProps) {
  // Saldo en Custodia / Retenido: pedidos activos en preparación o camino
  const escrowHeldBalance = orders
    .filter((o) => o.escrowState === 'retenido' && !o.cancelledByAdmin)
    .reduce((sum, o) => sum + o.totalAmount, 0);

  // Saldo Disponible en ATENNTO: únicamente ventas cobradas en línea vía Wompi (nunca efectivo)
  // menos retiros bancarios y cruces de membresía registrados en SQLite
  const releasedGross = orders
    .filter(
      (o) =>
        !o.cancelledByAdmin &&
        o.escrowState !== 'reembolsado' &&
        o.paymentMethod === 'pasarela_wompi' &&
        (o.wompiPaid || o.paidOnline),
    )
    .reduce((sum, o) => sum + (o.productsSubtotal ?? o.totalAmount), 0);

  const totalDeductions = transactions
    .filter(
      (t) => t.type === 'bank_payout' || t.type === 'membership_offset',
    )
    .reduce((sum, t) => sum + t.amount, 0);

  const availableBalance = Math.max(0, releasedGross - totalDeductions);

  // Cuenta receptora state
  const [bank, setBank] = useState<ReceiverBankAccount['bank']>(
    business.receiverAccount?.bank ?? 'Bancolombia',
  );
  const [accountType, setAccountType] = useState<
    ReceiverBankAccount['accountType']
  >(business.receiverAccount?.accountType ?? 'Ahorros');
  const [accountNumber, setAccountNumber] = useState(
    business.receiverAccount?.accountNumber
      ? maskSensitiveValue(business.receiverAccount.accountNumber)
      : '',
  );
  const [holderName, setHolderName] = useState(
    business.receiverAccount?.holderName ?? '',
  );
  const [documentId, setDocumentId] = useState(
    business.receiverAccount?.documentId
      ? maskSensitiveValue(business.receiverAccount.documentId)
      : '',
  );
  const [bankFeedback, setBankFeedback] = useState<string | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);

  // Pagos a ATENNTO (Wompi + cruce de cuentas)
  const [billingMethod, setBillingMethod] = useState<
    AtenntoBillingConfig['method']
  >(business.billingConfig?.method ?? 'Nequi (Wompi)');
  const [billingRef, setBillingRef] = useState(
    business.billingConfig?.reference ?? '',
  );
  const [autoCrossBalance, setAutoCrossBalance] = useState(
    business.billingConfig?.autoCrossBalance ?? true,
  );
  const [billingFeedback, setBillingFeedback] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [payoutFeedback, setPayoutFeedback] = useState<string | null>(null);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [submittingPayout, setSubmittingPayout] = useState(false);
  const [submittingCross, setSubmittingCross] = useState(false);
  const lastBizIdRef = useRef<string | null>(null);

  useEffect(() => {
    const switched = lastBizIdRef.current !== business.id;
    lastBizIdRef.current = business.id;
    setBank(business.receiverAccount?.bank ?? 'Bancolombia');
    setAccountType(business.receiverAccount?.accountType ?? 'Ahorros');
    setAccountNumber(
      business.receiverAccount?.accountNumber
        ? maskSensitiveValue(business.receiverAccount.accountNumber)
        : '',
    );
    setHolderName(business.receiverAccount?.holderName ?? '');
    setDocumentId(
      business.receiverAccount?.documentId
        ? maskSensitiveValue(business.receiverAccount.documentId)
        : '',
    );
    setBillingMethod(business.billingConfig?.method ?? 'Nequi (Wompi)');
    setBillingRef(business.billingConfig?.reference ?? '');
    setAutoCrossBalance(business.billingConfig?.autoCrossBalance ?? true);
    if (switched) {
      setBankFeedback(null);
      setBankError(null);
      setBillingFeedback(null);
      setBillingError(null);
      setPayoutFeedback(null);
      setPayoutError(null);
    }
  }, [business]);

  const handleSaveBank = async (e: FormEvent) => {
    e.preventDefault();
    setBankError(null);
    setBankFeedback(null);

    const trimmedAcc = accountNumber.trim();
    const trimmedDoc = documentId.trim();
    if (
      (!isMaskedSensitiveValue(trimmedAcc) && trimmedAcc.length < 6) ||
      holderName.trim().length < 3 ||
      (!isMaskedSensitiveValue(trimmedDoc) && trimmedDoc.length < 5)
    ) {
      setBankError(
        'Completa número de cuenta, nombre del titular y Cédula o NIT.',
      );
      return;
    }

    const result = await onSaveReceiverAccount({
      bank,
      accountType,
      accountNumber: trimmedAcc,
      holderName: holderName.trim(),
      documentId: trimmedDoc,
    });
    if (result && result.ok === false) {
      setBankError(
        result.error ||
          'No se pudo guardar la cuenta receptora en el servidor SQLite.',
      );
      return;
    }
    const maskedAcc = maskSensitiveValue(trimmedAcc);
    setAccountNumber(maskedAcc);
    setDocumentId(maskSensitiveValue(trimmedDoc));
    setBankFeedback(
      `Cuenta ${bank} (${maskedAcc}) guardada y cifrada en el servidor para dispersión de ventas.`,
    );
  };

  const handleSaveBilling = async (e: FormEvent) => {
    e.preventDefault();
    setBillingError(null);
    setBillingFeedback(null);
    const result = await onSaveBillingConfig({
      method: billingMethod,
      reference: billingRef.trim() || 'Vinculado vía Wompi',
      autoCrossBalance,
    });
    if (result && result.ok === false) {
      setBillingError(
        result.error ||
          'No se pudo guardar la configuración de pagos en el servidor.',
      );
      return;
    }
    setBillingFeedback('Configuración de pagos a ATENNTO guardada en el servidor.');
    window.setTimeout(() => setBillingFeedback(null), 3000);
  };

  const handleTransferClick = async () => {
    if (submittingPayout) return;
    setPayoutError(null);
    setPayoutFeedback(null);

    if (!business.receiverAccount?.accountNumber) {
      setPayoutError(
        'Primero guarda una Cuenta Receptora en el módulo inferior.',
      );
      return;
    }
    if (availableBalance <= 0) {
      setPayoutError('No tienes saldo disponible para transferir en este momento.');
      return;
    }

    setSubmittingPayout(true);
    try {
      const res = await onRequestBankTransfer(business.id, availableBalance);
      if (res && res.ok === false) {
        setPayoutError(
          res.error || 'No se pudo registrar el corte de ventas en SQLite.',
        );
        return;
      }
      setPayoutFeedback(
        `Transferencia por ${formatCop(availableBalance)} registrada en SQLite hacia ${business.receiverAccount.bank} (${maskSensitiveValue(business.receiverAccount.accountNumber)}).`,
      );
    } finally {
      setSubmittingPayout(false);
    }
  };

  const planCost = PLAN_MONTHLY_PRICE_COP[business.plan];
  const planNameLabel =
    business.plan.charAt(0).toUpperCase() + business.plan.slice(1);

  const handleCrossOffsetClick = async () => {
    if (submittingCross) return;
    setPayoutError(null);
    setPayoutFeedback(null);
    if (planCost <= 0) {
      setBillingFeedback('Tu plan Vecino es gratuito ($0 COP).');
      return;
    }
    if (availableBalance < planCost) {
      setPayoutError(
        `Tu saldo disponible (${formatCop(availableBalance)}) aún es menor al valor del Plan ${planNameLabel} (${formatCop(planCost)}).`,
      );
      return;
    }
    setSubmittingCross(true);
    try {
      const res = await onCrossMembershipFromBalance(
        business.id,
        planCost,
        planNameLabel,
      );
      if (res && res.ok === false) {
        setPayoutError(
          res.error || 'No se pudo registrar el cruce de membresía en SQLite.',
        );
        return;
      }
      setPayoutFeedback(
        `Cruce aplicado y guardado en SQLite: ${formatCop(planCost)} descontados de tu saldo para cubrir Plan ${planNameLabel}.`,
      );
    } finally {
      setSubmittingCross(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Resumen de Saldos del Comercio */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-[#1D3557]">
              Liquidación Directa y Cuentas de {business.nombre}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              ATENNTO no retiene ni custodia dinero en línea: el 100% del valor
              de tus productos se liquida contra entrega en efectivo o
              transferencia directa Nequi / Bancolombia.
            </p>
          </div>
          <button
            type="button"
            disabled={submittingPayout}
            onClick={handleTransferClick}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px]"
          >
            <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
            <span>
              {submittingPayout
                ? 'Registrando corte...'
                : 'Registrar corte de ventas'}
            </span>
          </button>
        </div>

        {payoutError && (
          <p
            role="alert"
            className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-4 py-2.5"
          >
            {payoutError}
          </p>
        )}

        {payoutFeedback && (
          <div
            role="status"
            className="flex items-center gap-2 text-xs sm:text-sm text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-4 py-3 font-medium"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{payoutFeedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-5 space-y-1">
            <p className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Despachos en Curso (Por Cobrar)</span>
            </p>
            <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
              {formatCop(escrowHeldBalance)}
            </p>
            <p className="text-[11px] text-slate-500">
              Órdenes en alistamiento o camino con pago en puerta
            </p>
          </div>

          <div className="bg-emerald-50/70 border border-[#1B4332]/25 rounded-xl p-5 space-y-1">
            <p className="text-xs font-semibold text-[#1B4332] inline-flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ventas Entregadas y Pagadas</span>
            </p>
            <p className="font-mono text-2xl font-bold text-[#1B4332] tabular-nums">
              {formatCop(availableBalance)}
            </p>
            <p className="text-[11px] text-slate-600">
              100% valor productos liquidados en destino
            </p>
          </div>

          <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-5 space-y-1">
            <p className="text-xs font-semibold text-[#1D3557] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cuenta Receptora Activa</span>
            </p>
            <p className="font-display text-base font-bold text-[#1A1D20] truncate">
              {business.receiverAccount
                ? `${business.receiverAccount.bank} · ${business.receiverAccount.accountType}`
                : 'Sin configurar aún'}
            </p>
            <p className="text-xs font-mono text-slate-600 tabular-nums truncate">
              {business.receiverAccount?.accountNumber
                ? maskSensitiveValue(business.receiverAccount.accountNumber)
                : 'Registra tu cuenta abajo'}
            </p>
          </div>
        </div>
      </div>

      {/* Dos Módulos: Cuenta Receptora + Pagos a ATENNTO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Módulo 1: Cuenta Receptora */}
        <form
          onSubmit={handleSaveBank}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          noValidate
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1D3557]/10 text-[#1D3557] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#1D3557]">
                Cuenta Receptora (Dispersión de Ventas)
              </h3>
              <p className="text-xs text-slate-600">
                Aquí depositamos tus ventas disponibles cuando solicites retiro.
              </p>
            </div>
          </div>

          {bankError && (
            <p
              role="alert"
              className="text-xs text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
            >
              {bankError}
            </p>
          )}
          {bankFeedback && (
            <p
              role="status"
              className="text-xs text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-3 py-2 font-medium"
            >
              {bankFeedback}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor="bank-select"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Banco o Billetera
              </label>
              <select
                id="bank-select"
                value={bank}
                onChange={(e) =>
                  setBank(e.target.value as ReceiverBankAccount['bank'])
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="Bancolombia">Bancolombia</option>
                <option value="Nequi">Nequi</option>
                <option value="Daviplata">Daviplata</option>
                <option value="Bancolombia a la Mano">
                  Bancolombia a la Mano
                </option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="acc-type"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Tipo de cuenta
              </label>
              <select
                id="acc-type"
                value={accountType}
                onChange={(e) =>
                  setAccountType(
                    e.target.value as ReceiverBankAccount['accountType'],
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="Ahorros">Ahorros</option>
                <option value="Corriente">Corriente</option>
                <option value="Billetera Móvil">Billetera Móvil</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="acc-number"
              className="block text-xs font-semibold text-[#1D3557]"
            >
              Número de cuenta o celular *
            </label>
            <input
              id="acc-number"
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="Ej. 328-490112-88 o 3104558290"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor="acc-holder"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Nombre del titular *
              </label>
              <input
                id="acc-holder"
                type="text"
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="Titular de la cuenta"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="acc-doc"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Cédula o NIT *
              </label>
              <input
                id="acc-doc"
                type="text"
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                placeholder="Ej. 43.829.110"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-sm font-semibold min-h-[44px]"
          >
            Guardar cuenta receptora
          </button>
        </form>

        {/* Módulo 2: Pagos a ATENNTO (Débito de Membresías y Servicios) */}
        <form
          onSubmit={handleSaveBilling}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#6B1724]/10 text-[#6B1724] flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#1D3557]">
                  Pagos a ATENNTO (Membresías y Servicios)
                </h3>
                <p className="text-xs text-slate-600">
                  Vincula tu método vía Wompi o autoriza el cruce directo con tu
                  saldo acumulado.
                </p>
              </div>
            </div>

            {billingError && (
              <p
                role="alert"
                className="text-xs text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
              >
                {billingError}
              </p>
            )}
            {billingError && (
              <p
                role="alert"
                className="text-xs text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
              >
                {billingError}
              </p>
            )}
            {billingFeedback && (
              <p
                role="status"
                className="text-xs text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-3 py-2 font-medium"
              >
                {billingFeedback}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="wompi-method"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Método de pago (vía Wompi)
                </label>
                <select
                  id="wompi-method"
                  value={billingMethod}
                  onChange={(e) =>
                    setBillingMethod(
                      e.target.value as AtenntoBillingConfig['method'],
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="Tarjeta (Wompi)">Tarjeta (Wompi)</option>
                  <option value="PSE (Wompi)">PSE (Wompi)</option>
                  <option value="Nequi (Wompi)">Nequi (Wompi)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="wompi-ref"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Referencia / Celular / Últimos 4 dígitos
                </label>
                <input
                  id="wompi-ref"
                  type="text"
                  value={billingRef}
                  onChange={(e) => setBillingRef(e.target.value)}
                  placeholder="Ej. 310 455 8290 o **** 4821"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#F8F9FA] border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCrossBalance}
                onChange={(e) => setAutoCrossBalance(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#1B4332]"
              />
              <span className="text-xs sm:text-sm text-[#1D3557]">
                <strong className="block">
                  Descontar membresías de mi saldo acumulado
                </strong>
                <span className="text-xs text-slate-600">
                  Autoriza el cruce automático contra tus ventas liberadas antes
                  de debitar tu tarjeta o Nequi.
                </span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold min-h-[44px]"
            >
              Guardar método de pago
            </button>

            {planCost > 0 && (
              <button
                type="button"
                disabled={submittingCross}
                onClick={handleCrossOffsetClick}
                className="px-4 py-2.5 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed border border-slate-300 text-xs sm:text-sm font-semibold text-[#1B4332] min-h-[44px]"
              >
                {submittingCross
                  ? 'Aplicando cruce...'
                  : `Cruzar Plan ${planNameLabel} (${formatCop(planCost)}) ahora`}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Historial de Transacciones */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-[#1D3557]" aria-hidden="true" />
          <h3 className="font-display text-lg font-bold text-[#1D3557]">
            Historial de Transacciones y Custodia ({transactions.length})
          </h3>
        </div>

        {transactions.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Aún no hay movimientos financieros registrados para este local.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {transactions.map((tx) => {
              const isDebit =
                tx.type === 'bank_payout' || tx.type === 'membership_offset';
              return (
                <div
                  key={tx.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#1A1D20]">{tx.concept}</p>
                    <p className="text-xs text-slate-500">
                      {tx.createdAt} ·{' '}
                      <span
                        className={`font-semibold ${
                          tx.status === 'En Custodia'
                            ? 'text-amber-700'
                            : tx.status === 'Disponible'
                              ? 'text-[#1B4332]'
                              : 'text-[#1D3557]'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </p>
                  </div>

                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      isDebit
                        ? 'text-[#6B1724]'
                        : tx.status === 'En Custodia'
                          ? 'text-amber-700'
                          : 'text-[#1B4332]'
                    }`}
                  >
                    {isDebit ? '-' : '+'}
                    {formatCop(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
