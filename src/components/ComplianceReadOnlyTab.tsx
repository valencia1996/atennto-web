import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileCheck2,
  FileWarning,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  apiFetchAdminLegalConsents,
  apiFetchAdminPqrs,
  type AdminLegalConsentRecord,
  type PqrsTicketResponse,
} from '../utils/apiClient';

export function ComplianceReadOnlyTab() {
  const [subView, setSubView] = useState<'pqrs' | 'consents'>('pqrs');
  const [tickets, setTickets] = useState<PqrsTicketResponse[]>([]);
  const [consents, setConsents] = useState<AdminLegalConsentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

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

  const normalizedSearch = search.trim().toLowerCase();

  const filteredTickets = useMemo(() => {
    if (!normalizedSearch) return tickets;
    return tickets.filter((t) =>
      [t.radicado, t.full_name, t.email, t.type, t.subject, t.status]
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
              Solo Lectura · Base de Datos SQLite (Ley 1581 / Ley 1480 / SIC)
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
              Cumplimiento Legal: PQRS y Consentimientos Habeas Data
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Consulta directa en modo solo lectura de radicados PQRS y trazabilidad
              inmutable de autorizaciones de tratamiento de datos.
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
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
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
                  <th className="py-3 px-4 font-bold">Asunto y Detalle</th>
                  <th className="py-3 px-4 font-bold">Estado</th>
                  <th className="py-3 px-4 font-bold">Vencimiento Legal (15 d. hábiles)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTickets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      {loading
                        ? 'Consultando radicados PQRS en SQLite...'
                        : 'No hay radicados PQRS registrados todavía.'}
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((ticket) => (
                    <tr key={String(ticket.id)} className="hover:bg-slate-50/60">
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
                      <td className="py-3 px-4 max-w-md">
                        <p className="font-semibold text-slate-800">
                          {ticket.subject}
                        </p>
                        <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                          {ticket.description}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          {ticket.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <p>{new Date(ticket.due_date_utc).toLocaleDateString('es-CO')}</p>
                        <p className="text-[10px] text-slate-400">
                          Creado: {new Date(ticket.created_at_utc).toLocaleString('es-CO')}
                        </p>
                      </td>
                    </tr>
                  ))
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
    </div>
  );
}
