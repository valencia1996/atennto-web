import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  FileWarning,
  MessageSquareReply,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  apiFetchAdminLegalConsents,
  apiFetchAdminPqrs,
  apiUpdateAdminPqrs,
  type AdminLegalConsentRecord,
  type PqrsAdminUpdateStatus,
  type PqrsTicketResponse,
} from '../utils/apiClient';

function formatPqrsStatusLabel(rawStatus: string): {
  label: string;
  badgeClass: string;
} {
  const norm = String(rawStatus || '').trim().toLowerCase();
  if (norm === 'en_tramite') {
    return {
      label: 'En trámite',
      badgeClass: 'bg-sky-50 text-[#1D3557] border-sky-200',
    };
  }
  if (norm === 'resuelto') {
    return {
      label: 'Resuelto',
      badgeClass: 'bg-emerald-50 text-[#1B4332] border-emerald-200',
    };
  }
  if (norm === 'cerrado') {
    return {
      label: 'Cerrado',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    };
  }
  return {
    label: rawStatus || 'ABIERTO',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  };
}

function formatColombiaDateDisplay(rawIso?: string | null): string {
  if (!rawIso) return '';
  const parsed = Date.parse(rawIso);
  if (!Number.isFinite(parsed)) return rawIso;
  try {
    return new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(parsed));
  } catch {
    return rawIso;
  }
}

export function ComplianceReadOnlyTab() {
  const [subView, setSubView] = useState<'pqrs' | 'consents'>('pqrs');
  const [tickets, setTickets] = useState<PqrsTicketResponse[]>([]);
  const [consents, setConsents] = useState<AdminLegalConsentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Modal de gestión PQRS
  const [activeTicket, setActiveTicket] = useState<PqrsTicketResponse | null>(null);
  const [draftStatus, setDraftStatus] = useState<PqrsAdminUpdateStatus>('en_tramite');
  const [draftResponse, setDraftResponse] = useState('');
  const [savingPqrs, setSavingPqrs] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadComplianceData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pqrsRes, consentsRes] = await Promise.all([
        apiFetchAdminPqrs(),
        apiFetchAdminLegalConsents(),
      ]);
      if (pqrsRes.ok) {
        setTickets(pqrsRes.tickets);
      }
      if (consentsRes.ok) {
        setConsents(consentsRes.consents);
      }
      if (!pqrsRes.ok && !consentsRes.ok) {
        setError(
          pqrsRes.error ||
            consentsRes.error ||
            'No fue posible consultar los registros legales en SQLite.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadComplianceData();
  }, [loadComplianceData]);

  const openManageTicketModal = (ticket: PqrsTicketResponse) => {
    const norm = String(ticket.status || '').trim().toLowerCase();
    const initialStatus: PqrsAdminUpdateStatus =
      norm === 'resuelto' || norm === 'cerrado' || norm === 'en_tramite'
        ? norm
        : 'en_tramite';
    setActiveTicket(ticket);
    setDraftStatus(initialStatus);
    setDraftResponse(ticket.admin_response || '');
    setModalError(null);
  };

  const handleSavePqrsResponse = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTicket || savingPqrs) return;
    setModalError(null);
    setSuccessBanner(null);

    const trimmedResponse = draftResponse.trim();
    if ((draftStatus === 'resuelto' || draftStatus === 'cerrado') && trimmedResponse.length < 5) {
      setModalError(
        'Para marcar la PQRS como resuelta o cerrada debes escribir una respuesta oficial (mínimo 5 caracteres).',
      );
      return;
    }

    setSavingPqrs(true);
    try {
      const res = await apiUpdateAdminPqrs(activeTicket.id, {
        status: draftStatus,
        admin_response: trimmedResponse,
      });
      if (!res.ok || res.status !== 200 || !res.ticket) {
        setModalError(
          res.error ||
            'El servidor no confirmó la actualización (200 OK). Verifica tu sesión de Superadmin e intenta nuevamente.',
        );
        return;
      }

      const updated = res.ticket;
      setTickets((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setActiveTicket(null);
      setSuccessBanner(
        `Radicado ${updated.radicado} actualizado a "${formatPqrsStatusLabel(updated.status).label}" en SQLite (hora Colombia).`,
      );
    } finally {
      setSavingPqrs(false);
    }
  };

  const normalizedSearch = search.trim().toLowerCase();

  const filteredTickets = useMemo(() => {
    if (!normalizedSearch) return tickets;
    return tickets.filter((t) =>
      [
        t.radicado,
        t.full_name,
        t.email,
        t.type,
        t.subject,
        t.status,
        t.admin_response || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [tickets, normalizedSearch]);

  const filteredConsents = useMemo(() => {
    if (!normalizedSearch) return consents;
    return consents.filter((c) =>
      [c.user_id, c.role, c.consent_type, c.policy_version, c.ip_address]
        .join(' ')
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [consents, normalizedSearch]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B1724]">
              Gestión PQRS y Trazabilidad SQLite (Ley 1581 / Ley 1480 / SIC)
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
              Cumplimiento Legal: PQRS y Consentimientos Habeas Data
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Gestiona respuestas oficiales y estados de radicados PQRS en SQLite y consulta
              las autorizaciones inmutables de Habeas Data.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadComplianceData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D3557] hover:bg-[#152842] text-white text-xs font-semibold min-h-[40px] disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Actualizar desde SQLite</span>
          </button>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSubView('pqrs')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                subView === 'pqrs'
                  ? 'bg-[#6B1724] text-white border-[#6B1724]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <FileWarning className="w-4 h-4" aria-hidden="true" />
              <span>Radicados PQRS ({tickets.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('consents')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                subView === 'consents'
                  ? 'bg-[#1B4332] text-white border-[#1B4332]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <FileCheck2 className="w-4 h-4" aria-hidden="true" />
              <span>Consentimientos Habeas Data ({consents.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                subView === 'pqrs'
                  ? 'Buscar radicado, nombre o asunto...'
                  : 'Buscar usuario, rol o tipo...'
              }
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D3557]/30"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        {successBanner && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-[#1B4332]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successBanner}</span>
          </div>
        )}
      </div>

      {subView === 'pqrs' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-bold">Radicado</th>
                  <th className="py-3 px-4 font-bold">Tipo</th>
                  <th className="py-3 px-4 font-bold">Ciudadano / Contacto</th>
                  <th className="py-3 px-4 font-bold">Asunto y Respuesta</th>
                  <th className="py-3 px-4 font-bold">Estado</th>
                  <th className="py-3 px-4 font-bold">Vencimiento Legal (15 d. hábiles)</th>
                  <th className="py-3 px-4 font-bold text-right">Gestión</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTickets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      {loading
                        ? 'Consultando radicados PQRS en SQLite...'
                        : 'No hay radicados PQRS registrados todavía.'}
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((ticket) => {
                    const statusUi = formatPqrsStatusLabel(ticket.status);
                    return (
                      <tr key={String(ticket.id)} className="hover:bg-slate-50/60 align-top">
                        <td className="py-3 px-4 font-mono font-bold text-[#6B1724] whitespace-nowrap">
                          {ticket.radicado}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                          {ticket.type}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">
                            {ticket.full_name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {ticket.email} · {ticket.phone}
                          </p>
                        </td>
                        <td className="py-3 px-4 max-w-md space-y-1.5">
                          <p className="font-semibold text-slate-800">
                            {ticket.subject}
                          </p>
                          <p className="text-[11px] text-slate-600 line-clamp-2">
                            {ticket.description}
                          </p>
                          {ticket.admin_response && (
                            <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/80 px-2.5 py-1.5 text-[11px] text-[#1B4332]">
                              <p className="font-bold">Respuesta oficial:</p>
                              <p className="line-clamp-2">{ticket.admin_response}</p>
                              {ticket.responded_at_col && (
                                <p className="text-[10px] text-emerald-800/80 mt-0.5">
                                  {formatColombiaDateDisplay(ticket.responded_at_col)} (COL)
                                  {ticket.responded_by ? ` · ${ticket.responded_by}` : ''}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${statusUi.badgeClass}`}
                          >
                            {statusUi.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          <p>{new Date(ticket.due_date_utc).toLocaleDateString('es-CO')}</p>
                          <p className="text-[10px] text-slate-400">
                            Creado: {formatColombiaDateDisplay(ticket.created_at_utc)}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openManageTicketModal(ticket)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-[11px] font-semibold transition-colors"
                          >
                            <MessageSquareReply className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{ticket.admin_response ? 'Editar respuesta' : 'Responder'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-bold">ID</th>
                  <th className="py-3 px-4 font-bold">Titular / User ID</th>
                  <th className="py-3 px-4 font-bold">Rol</th>
                  <th className="py-3 px-4 font-bold">Tipo Consentimiento</th>
                  <th className="py-3 px-4 font-bold">Política</th>
                  <th className="py-3 px-4 font-bold">IP / Fecha UTC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredConsents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      {loading
                        ? 'Consultando registros Habeas Data en SQLite...'
                        : 'No hay registros de consentimiento legal todavía.'}
                    </td>
                  </tr>
                ) : (
                  filteredConsents.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono text-slate-500">
                        #{item.id}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-800">
                        {item.user_id}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#1D3557]">
                        {item.role}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-[#1B4332] border border-emerald-200 font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          {item.consent_type}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {item.policy_version}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <p className="font-mono text-[11px]">{item.ip_address || '—'}</p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(item.created_at_utc).toLocaleString('es-CO')}
                        </p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal responsivo para responder y actualizar estado PQRS */}
      {activeTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pqrs-manage-title"
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-[2px]"
          onClick={() => !savingPqrs && setActiveTicket(null)}
        >
          <form
            onSubmit={handleSavePqrsResponse}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 bg-[#1D3557] text-white px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-mono font-bold text-amber-200">
                  {activeTicket.radicado} · {activeTicket.type}
                </p>
                <h3
                  id="pqrs-manage-title"
                  className="font-display text-base sm:text-lg font-bold truncate"
                >
                  Gestionar Ticket PQRS
                </h3>
              </div>
              <button
                type="button"
                disabled={savingPqrs}
                onClick={() => setActiveTicket(null)}
                aria-label="Cerrar gestión PQRS"
                className="p-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-1.5 text-xs">
                <p className="font-bold text-[#1D3557]">
                  {activeTicket.full_name} · Doc: {activeTicket.document_id}
                </p>
                <p className="text-slate-600">
                  {activeTicket.email} · {activeTicket.phone}
                </p>
                <p className="font-semibold text-slate-800 pt-1">
                  Asunto: {activeTicket.subject}
                </p>
                <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                  {activeTicket.description}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pqrs-admin-status"
                  className="block text-xs font-bold text-[#1D3557]"
                >
                  Estado oficial del radicado
                </label>
                <select
                  id="pqrs-admin-status"
                  value={draftStatus}
                  disabled={savingPqrs}
                  onChange={(e) =>
                    setDraftStatus(e.target.value as PqrsAdminUpdateStatus)
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6B1724]/25 focus:border-[#6B1724]"
                >
                  <option value="en_tramite">En trámite</option>
                  <option value="resuelto">Resuelto</option>
                  <option value="cerrado">Cerrado</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="pqrs-admin-response"
                    className="block text-xs font-bold text-[#1D3557]"
                  >
                    Respuesta oficial del administrador
                  </label>
                  <span className="font-mono text-[11px] text-slate-500">
                    {draftResponse.length} / 3000
                  </span>
                </div>
                <textarea
                  id="pqrs-admin-response"
                  rows={5}
                  maxLength={3000}
                  disabled={savingPqrs}
                  value={draftResponse}
                  onChange={(e) => setDraftResponse(e.target.value)}
                  placeholder="Redacta la respuesta oficial que quedará registrada en SQLite con sello de fecha y hora Colombia..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6B1724]/25 focus:border-[#6B1724]"
                />
              </div>

              {activeTicket.responded_at_col && (
                <p className="text-[11px] text-slate-500">
                  Última gestión guardada:{' '}
                  <strong>{formatColombiaDateDisplay(activeTicket.responded_at_col)} (COL)</strong>
                  {activeTicket.responded_by ? ` por ${activeTicket.responded_by}` : ''}.
                </p>
              )}

              {modalError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
                >
                  {modalError}
                </div>
              )}
            </div>

            <div className="shrink-0 px-5 py-3.5 bg-[#F8F9FA] border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingPqrs}
                onClick={() => setActiveTicket(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPqrs}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold disabled:opacity-50"
              >
                <MessageSquareReply className="w-4 h-4" aria-hidden="true" />
                <span>
                  {savingPqrs ? 'Guardando en SQLite...' : 'Guardar respuesta oficial'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
