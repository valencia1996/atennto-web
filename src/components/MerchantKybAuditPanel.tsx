import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Landmark,
  Search,
  ShieldCheck,
  Sprout,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  OFFICIAL_MERCHANT_VERIFY_PORTALS,
  getEffectiveBusinessKybStatus,
  type BusinessKybStatus,
  type BusinessRecord,
  type MerchantDocumentCapture,
  type OwnerRecord,
} from '../data/directory';
import { MerchantKybSeal } from './MerchantKybSeal';

interface MerchantKybAuditPanelProps {
  businesses: BusinessRecord[];
  owners: OwnerRecord[];
  onApproveFormal: (businessId: string, note?: string) => void;
  onApproveTraditional: (businessId: string, note?: string) => void;
  onRejectBusiness: (businessId: string, reason: string) => void;
  onSuspendBusiness: (businessId: string, reason?: string) => void;
  onPreviewBusiness: (businessId: string) => void;
  onNotify?: (message: string) => void;
}

type KybFilter =
  | 'pendientes'
  | 'todos'
  | 'formal'
  | 'tradicional'
  | 'bloqueados';

export function MerchantKybAuditPanel({
  businesses,
  owners,
  onApproveFormal,
  onApproveTraditional,
  onRejectBusiness,
  onSuspendBusiness,
  onPreviewBusiness,
  onNotify,
}: MerchantKybAuditPanelProps) {
  const [filter, setFilter] = useState<KybFilter>('pendientes');
  const [search, setSearch] = useState('');
  const [notesByBizId, setNotesByBizId] = useState<Record<string, string>>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);
  const [lightboxDoc, setLightboxDoc] = useState<{
    title: string;
    businessName: string;
    capture: MerchantDocumentCapture;
  } | null>(null);

  useEffect(() => {
    if (!lightboxDoc) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxDoc(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxDoc]);

  const ownerById = useMemo(() => {
    const map = new Map<string, OwnerRecord>();
    owners.forEach((o) => map.set(o.id, o));
    return map;
  }, [owners]);

  const counts = useMemo(() => {
    let pendientes = 0;
    let formal = 0;
    let tradicional = 0;
    let bloqueados = 0;

    businesses.forEach((b) => {
      const st = getEffectiveBusinessKybStatus(b);
      if (st === 'pendiente_verificacion') pendientes += 1;
      else if (st === 'aprobado_formal') formal += 1;
      else if (st === 'aprobado_tradicional') tradicional += 1;
      else bloqueados += 1;
    });

    return {
      total: businesses.length,
      pendientes,
      formal,
      tradicional,
      bloqueados,
    };
  }, [businesses]);

  const filteredBusinesses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return businesses
      .filter((b) => {
        const st = getEffectiveBusinessKybStatus(b);
        if (filter === 'pendientes' && st !== 'pendiente_verificacion') {
          return false;
        }
        if (filter === 'formal' && st !== 'aprobado_formal') return false;
        if (filter === 'tradicional' && st !== 'aprobado_tradicional') {
          return false;
        }
        if (
          filter === 'bloqueados' &&
          st !== 'rechazado' &&
          st !== 'suspendido'
        ) {
          return false;
        }
        if (!q) return true;
        const owner = ownerById.get(b.ownerId);
        return (
          b.nombre.toLowerCase().includes(q) ||
          b.sector.toLowerCase().includes(q) ||
          (b.kyb?.legalName ?? '').toLowerCase().includes(q) ||
          (b.kyb?.nit ?? '').toLowerCase().includes(q) ||
          (b.kyb?.legalRepCedula ?? '').toLowerCase().includes(q) ||
          (b.kyb?.ownerCedula ?? '').toLowerCase().includes(q) ||
          (b.kyb?.rntNumber ?? '').toLowerCase().includes(q) ||
          (owner?.nombre ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order: Record<BusinessKybStatus, number> = {
          pendiente_verificacion: 0,
          rechazado: 1,
          suspendido: 2,
          aprobado_formal: 3,
          aprobado_tradicional: 4,
        };
        const diff =
          order[getEffectiveBusinessKybStatus(a)] -
          order[getEffectiveBusinessKybStatus(b)];
        if (diff !== 0) return diff;
        return (b.kyb?.submittedAt ?? 0) - (a.kyb?.submittedAt ?? 0);
      });
  }, [businesses, filter, search, ownerById]);

  const copyToClipboard = (value: string, label: string) => {
    const clean = value.trim();
    if (!clean) {
      setCopiedBanner(`Este comercio no tiene ${label} registrado aún.`);
      window.setTimeout(() => setCopiedBanner(null), 3200);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(clean).catch(() => {
        // Ignore clipboard errors in restricted contexts
      });
    }
    const msg = `${label} copiado al portapapeles: ${clean}`;
    setCopiedBanner(msg);
    onNotify?.(msg);
    window.setTimeout(() => setCopiedBanner(null), 3600);
  };

  return (
    <section className="space-y-6">
      {/* Encabezado */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#6B1724] inline-flex items-center gap-1.5">
              <Landmark className="w-4 h-4" aria-hidden="true" />
              <span>KYB Adaptado a la Ruralidad · Torre de Control ATENNTO</span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1D3557]">
              🏛️ Auditoría y Validación de Comercios
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              Audita solicitudes formales (RUES, RUT, RNT) y comercios
              tradicionales por filtro de arraigo (cédula, foto en mostrador,
              recibo público y referencia comunitaria). Al aprobar, se libera el
              tope de $80.000 COP y se otorga el sello oficial.
            </p>
          </div>
        </div>

        {/* Contadores KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5">
            <p className="text-xs font-semibold text-amber-900">
              Pendientes por auditar
            </p>
            <p className="font-mono text-2xl font-extrabold text-amber-950 tabular-nums mt-0.5">
              {counts.pendientes}
            </p>
          </div>
          <div className="bg-slate-50 border border-[#1D3557]/25 rounded-xl p-3.5">
            <p className="text-xs font-semibold text-[#1D3557]">
              🛡️ Empresas Formales
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#1D3557] tabular-nums mt-0.5">
              {counts.formal}
            </p>
          </div>
          <div className="bg-emerald-50/70 border border-[#1B4332]/25 rounded-xl p-3.5">
            <p className="text-xs font-semibold text-[#1B4332]">
              🌿 Tradición de Cisneros
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#1B4332] tabular-nums mt-0.5">
              {counts.tradicional}
            </p>
          </div>
          <div className="bg-rose-50/70 border border-[#6B1724]/25 rounded-xl p-3.5">
            <p className="text-xs font-semibold text-[#6B1724]">
              Rechazados / Suspendidos
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#6B1724] tabular-nums mt-0.5">
              {counts.bloqueados}
            </p>
          </div>
        </div>

        {copiedBanner && (
          <div
            role="status"
            className="flex items-center gap-2 bg-emerald-50 border border-[#1B4332]/30 text-[#1B4332] rounded-lg px-3.5 py-2.5 text-xs font-semibold"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{copiedBanner}</span>
          </div>
        )}

        {/* Filtros y buscador */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8F9FA] border border-slate-200 rounded-lg">
            {(
              [
                {
                  id: 'pendientes',
                  label: `Pendientes (${counts.pendientes})`,
                },
                { id: 'todos', label: `Todos (${counts.total})` },
                { id: 'formal', label: `Formales (${counts.formal})` },
                {
                  id: 'tradicional',
                  label: `Tradicionales (${counts.tradicional})`,
                },
                {
                  id: 'bloqueados',
                  label: `Bloqueados (${counts.bloqueados})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-[#1D3557] text-white'
                    : 'text-slate-600 hover:text-[#1D3557]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por comercio, NIT, cédula o RNT..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white focus:outline-none focus:border-[#1D3557]"
            />
          </div>
        </div>
      </div>

      {/* Listado de expedientes KYB */}
      {filteredBusinesses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <ShieldCheck
            className="w-8 h-8 text-[#1B4332] mx-auto"
            aria-hidden="true"
          />
          <h3 className="font-display text-base font-bold text-[#1D3557]">
            {filter === 'pendientes'
              ? 'No hay comercios pendientes de auditoría KYB'
              : 'Sin resultados para este filtro'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
            {filter === 'pendientes'
              ? 'Cada vez que un negocio se postule desde "Hazte vecino ATENNTO", su expediente documental aparecerá aquí listo para inspección.'
              : 'Prueba cambiando el filtro o limpiando la búsqueda para ver todos los comercios del directorio.'}
          </p>
          {filter === 'pendientes' && counts.total > 0 && (
            <button
              type="button"
              onClick={() => setFilter('todos')}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D3557] text-white text-xs font-semibold"
            >
              Ver todos los comercios ({counts.total})
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBusinesses.map((biz) => {
            const owner = ownerById.get(biz.ownerId);
            const kybStatus = getEffectiveBusinessKybStatus(biz);
            const kyb = biz.kyb;
            const modality =
              kyb?.modality ??
              (kybStatus === 'aprobado_formal' ? 'formal' : 'tradicional');
            const cedulaToVerify =
              kyb?.legalRepCedula || kyb?.ownerCedula || '';
            const nitOrNameToVerify =
              kyb?.nit || kyb?.legalName || biz.nombre;
            const rntOrNameToVerify = kyb?.rntNumber || biz.nombre;

            const docsList: Array<{
              label: string;
              capture: MerchantDocumentCapture;
            }> = [];
            if (kyb?.rutDocument) {
              docsList.push({
                label: 'Copia del RUT (DIAN)',
                capture: kyb.rutDocument,
              });
            }
            if (kyb?.counterSelfiePhoto) {
              docsList.push({
                label: 'Foto en mostrador / local',
                capture: kyb.counterSelfiePhoto,
              });
            }
            if (kyb?.utilityBillPhoto) {
              docsList.push({
                label: 'Recibo de servicios públicos',
                capture: kyb.utilityBillPhoto,
              });
            }

            const noteDraft = notesByBizId[biz.id] ?? kyb?.reviewNote ?? '';
            const cardError = actionErrors[biz.id];

            return (
              <article
                key={biz.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                {/* Cabecera del expediente */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-bold text-[#1D3557]">
                        {biz.nombre}
                      </h3>
                      <MerchantKybSeal business={biz} variant="inline" />
                    </div>
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold text-[#1D3557]">
                        {modality === 'formal'
                          ? 'Modalidad Formal / Empresa'
                          : 'Modalidad Tradicional / Popular'}
                      </span>{' '}
                      · {biz.sector} · {biz.direccion} · WhatsApp:{' '}
                      <span className="font-mono">{biz.telefono}</span>
                    </p>
                    {owner && (
                      <p className="text-xs text-slate-500">
                        Titular registrado:{' '}
                        <strong className="text-slate-700">
                          {kyb?.ownerFullName || owner.nombre}
                        </strong>{' '}
                        · {owner.email}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPreviewBusiness(biz.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#1D3557] whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ver Local Virtual</span>
                    </button>
                  </div>
                </div>

                {/* Detalle documental y datos declarados */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 space-y-3">
                    {kyb ? (
                      modality === 'formal' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5">
                          <div>
                            <span className="text-slate-500 block">
                              Razón Social
                            </span>
                            <strong className="text-[#1D3557]">
                              {kyb.legalName || 'No registrada'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">
                              NIT (con DV)
                            </span>
                            <div className="flex items-center gap-1.5">
                              <strong className="font-mono text-[#1D3557] tabular-nums">
                                {kyb.nit || 'No registrado'}
                              </strong>
                              {kyb.nit && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyToClipboard(kyb.nit || '', 'NIT')
                                  }
                                  title="Copiar NIT"
                                  className="text-slate-400 hover:text-[#1D3557]"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-500 block">
                              Cédula Representante Legal
                            </span>
                            <div className="flex items-center gap-1.5">
                              <strong className="font-mono text-[#1D3557] tabular-nums">
                                {kyb.legalRepCedula || 'No registrada'}
                              </strong>
                              {kyb.legalRepCedula && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyToClipboard(
                                      kyb.legalRepCedula || '',
                                      'Cédula',
                                    )
                                  }
                                  title="Copiar cédula"
                                  className="text-slate-400 hover:text-[#1D3557]"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-500 block">
                              Matrícula Mercantil
                            </span>
                            <strong className="font-mono text-[#1D3557] tabular-nums">
                              {kyb.mercantileRegistration || 'No registrada'}
                            </strong>
                          </div>
                          {(kyb.rntNumber || biz.sector === 'Hospedaje') && (
                            <div className="sm:col-span-2 pt-1 border-t border-slate-200">
                              <span className="text-slate-500 block">
                                Registro Nacional de Turismo (RNT)
                              </span>
                              <strong className="font-mono text-amber-900 tabular-nums">
                                {kyb.rntNumber ||
                                  'Pendiente de radicar (Hospedaje)'}
                              </strong>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5">
                          <div>
                            <span className="text-slate-500 block">
                              Propietario / Responsable
                            </span>
                            <strong className="text-[#1D3557]">
                              {kyb.ownerFullName ||
                                owner?.nombre ||
                                'No registrado'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">
                              Cédula y Fecha de Expedición
                            </span>
                            <div className="flex items-center gap-1.5">
                              <strong className="font-mono text-[#1D3557] tabular-nums">
                                {kyb.ownerCedula || 'N/A'}
                              </strong>
                              <span className="text-slate-500">·</span>
                              <span className="font-mono text-slate-700 tabular-nums">
                                Exp: {kyb.ownerCedulaIssueDate || 'N/A'}
                              </span>
                              {kyb.ownerCedula && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyToClipboard(
                                      kyb.ownerCedula || '',
                                      'Cédula',
                                    )
                                  }
                                  title="Copiar cédula"
                                  className="text-slate-400 hover:text-[#1D3557]"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-slate-500 block">
                              Referencia exacta de ubicación
                            </span>
                            <strong className="text-slate-800">
                              {kyb.addressReference || biz.direccion}
                            </strong>
                          </div>
                          <div className="sm:col-span-2 pt-1 border-t border-slate-200 flex items-start gap-2">
                            <UserCheck
                              className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <div>
                              <span className="text-slate-500 block">
                                Referencia comunitaria (
                                {kyb.communityReferenceType === 'lider_veredal'
                                  ? 'Líder comunal / veredal'
                                  : 'Comercio activo en ATENNTO'}
                                )
                              </span>
                              <strong className="text-[#1B4332]">
                                {kyb.communityReferenceName || 'No registrada'}
                              </strong>
                              {kyb.communityReferencePhone && (
                                <span className="font-mono text-slate-700">
                                  {' '}
                                  · Tel: {kyb.communityReferencePhone}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="text-xs text-slate-600 bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5">
                        Comercio existente del directorio base de Cisneros.
                        Puedes reclasificar su sello oficial (Formal o
                        Tradicional) o suspenderlo desde estos controles.
                      </div>
                    )}

                    {/* Botones de Inspección Rápida Oficial */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold text-[#1D3557]">
                        Inspección Rápida Oficial (copia dato y abre en nueva
                        pestaña)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {OFFICIAL_MERCHANT_VERIFY_PORTALS.map((portal) => {
                          const valueToCopy =
                            portal.copyTarget === 'nit_or_name'
                              ? nitOrNameToVerify
                              : portal.copyTarget === 'cedula'
                                ? cedulaToVerify
                                : rntOrNameToVerify;
                          const copyLabel =
                            portal.copyTarget === 'nit_or_name'
                              ? 'NIT / Razón Social'
                              : portal.copyTarget === 'cedula'
                                ? 'Cédula'
                                : 'RNT / Comercio';

                          return (
                            <a
                              key={portal.id}
                              href={portal.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                copyToClipboard(valueToCopy, copyLabel)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1D3557]/25 bg-white hover:bg-[#1D3557] hover:text-white text-xs font-semibold text-[#1D3557] transition-colors whitespace-nowrap"
                            >
                              <span aria-hidden="true">🔍</span>
                              <span>{portal.label}</span>
                              <ExternalLink
                                className="w-3.5 h-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Columna de fotos / documentos adjuntos */}
                  <div className="lg:col-span-5 space-y-2">
                    <p className="text-xs font-bold text-[#1D3557]">
                      Soportes y Fotos de Arraigo ({docsList.length})
                    </p>
                    {docsList.length === 0 ? (
                      <div className="h-32 rounded-xl border border-dashed border-slate-300 bg-[#F8F9FA] flex flex-col items-center justify-center text-center p-4 text-xs text-slate-500">
                        <FileText
                          className="w-5 h-5 text-slate-400 mb-1"
                          aria-hidden="true"
                        />
                        <span>
                          Sin adjuntos digitales cargados para este comercio
                          base.
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {docsList.map((doc) => (
                          <button
                            key={doc.label}
                            type="button"
                            onClick={() =>
                              setLightboxDoc({
                                title: doc.label,
                                businessName: biz.nombre,
                                capture: doc.capture,
                              })
                            }
                            className="group text-left bg-[#F8F9FA] border border-slate-200 hover:border-[#1D3557] rounded-xl overflow-hidden transition-colors"
                          >
                            {doc.capture.mimeType === 'application/pdf' ? (
                              <div className="h-28 bg-rose-50/70 flex flex-col items-center justify-center gap-1 text-[#6B1724]">
                                <FileText
                                  className="w-7 h-7"
                                  aria-hidden="true"
                                />
                                <span className="text-[11px] font-bold">
                                  Abrir PDF RUT
                                </span>
                              </div>
                            ) : (
                              <img
                                src={doc.capture.dataUrl}
                                alt={`${doc.label} de ${biz.nombre}`}
                                className="w-full h-28 object-cover group-hover:scale-105 transition-transform"
                              />
                            )}
                            <div className="p-2">
                              <p className="text-[11px] font-bold text-[#1D3557] truncate">
                                {doc.label}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {doc.capture.fileName}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Nota / Motivo + Acciones del Administrador */}
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`kyb-note-${biz.id}`}
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Observación de auditoría / Motivo (obligatorio al rechazar)
                    </label>
                    <input
                      id={`kyb-note-${biz.id}`}
                      type="text"
                      value={noteDraft}
                      onChange={(e) => {
                        setNotesByBizId((prev) => ({
                          ...prev,
                          [biz.id]: e.target.value,
                        }));
                        setActionErrors((prev) => {
                          if (!prev[biz.id]) return prev;
                          const next = { ...prev };
                          delete next[biz.id];
                          return next;
                        });
                      }}
                      placeholder="Ej. RUES y RUT vigentes verificados / Inconsistencia en recibo público..."
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                    />
                  </div>

                  {cardError && (
                    <p
                      role="alert"
                      className="text-xs font-semibold text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
                    >
                      {cardError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onApproveFormal(biz.id, noteDraft)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                    >
                      <Building2
                        className="w-3.5 h-3.5 text-amber-300"
                        aria-hidden="true"
                      />
                      <span>✅ Aprobar como Negocio Formal</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onApproveTraditional(biz.id, noteDraft)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                    >
                      <Sprout
                        className="w-3.5 h-3.5 text-emerald-200"
                        aria-hidden="true"
                      />
                      <span>✅ Aprobar como Comercio Tradicional</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (noteDraft.trim().length < 5) {
                          setActionErrors((prev) => ({
                            ...prev,
                            [biz.id]:
                              'Escribe el motivo del rechazo (mínimo 5 caracteres) antes de rechazar la solicitud.',
                          }));
                          return;
                        }
                        onRejectBusiness(biz.id, noteDraft.trim());
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#6B1724] bg-white hover:bg-rose-50 text-[#6B1724] text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>❌ Rechazar Solicitud</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSuspendBusiness(biz.id, noteDraft)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                    >
                      <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>⛔ Suspender Comercio</span>
                    </button>

                    {kybStatus === 'pendiente_verificacion' && (
                      <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tope activo: $80.000 COP</span>
                      </span>
                    )}
                    {(kybStatus === 'aprobado_formal' ||
                      kybStatus === 'aprobado_tradicional') && (
                      <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B4332]">
                        <CheckCircle2
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                        <span>Catálogo sin tope</span>
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox de inspección documental */}
      {lightboxDoc && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxDoc(null)}
        >
          <div
            className="bg-white rounded-xl w-[94vw] max-w-3xl border border-slate-200 max-h-[85dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-slate-200">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#6B1724] break-words">
                  {lightboxDoc.businessName}
                </p>
                <h4 className="font-display text-base font-bold text-[#1D3557] break-words leading-snug">
                  {lightboxDoc.title}
                </h4>
                <p className="text-[11px] text-slate-500 break-all">
                  {lightboxDoc.capture.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxDoc(null)}
                aria-label="Cerrar vista previa"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {lightboxDoc.capture.mimeType === 'application/pdf' ? (
                <div className="space-y-3">
                  <iframe
                    src={lightboxDoc.capture.dataUrl}
                    title={lightboxDoc.title}
                    className="w-full h-[55dvh] rounded-lg border border-slate-200"
                  />
                  <a
                    href={lightboxDoc.capture.dataUrl}
                    download={lightboxDoc.capture.fileName}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D3557] text-white text-xs font-semibold"
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>Descargar PDF adjunto</span>
                  </a>
                </div>
              ) : (
                <img
                  src={lightboxDoc.capture.dataUrl}
                  alt={lightboxDoc.title}
                  className="w-full max-h-[65dvh] object-contain rounded-lg bg-slate-50 border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
