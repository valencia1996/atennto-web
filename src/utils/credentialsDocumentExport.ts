import { jsPDF } from 'jspdf';
import {
  SUPERADMIN_ACCOUNT,
  TRANSPORT_MODES,
  normalizeCourierModerationStatus,
  type BusinessRecord,
  type BuyerRecord,
  type CourierRecord,
  type OwnerRecord,
} from '../data/directory';
import { loadAdminAuthState } from './adminSecurity';

export interface CredentialsExportInput {
  adminName: string;
  adminEmail: string;
  owners: OwnerRecord[];
  businesses: BusinessRecord[];
  couriers: CourierRecord[];
  buyers: BuyerRecord[];
}

export interface BusinessCredentialExportRow {
  businessId: string;
  businessName: string;
  sector: string;
  categoria: string;
  plan: string;
  direccion: string;
  telefono: string;
  titular: string;
  usuario: string;
  contrasena: string;
  estado: string;
}

interface UnifiedCredentialRow {
  rol: 'Superadmin' | 'Comerciante' | 'Mandadero' | 'Comprador';
  id: string;
  nombre: string;
  sector: string;
  categoria: string;
  plan: string;
  direccion: string;
  correo: string;
  telefono: string;
  contrasena: string;
  estado: string;
}

const PLAN_DISPLAY: Record<string, string> = {
  vecino: 'Vecino',
  parcero: 'Parcero',
  socio: 'Socio',
  padrino: 'Padrino',
};

function getDateStamp(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",;\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildBusinessCredentialRows(
  input: CredentialsExportInput,
): BusinessCredentialExportRow[] {
  const ownerById = new Map<string, OwnerRecord>();
  input.owners.forEach((owner) => ownerById.set(owner.id, owner));

  const sortedBusinesses = [...input.businesses].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es'),
  );

  return sortedBusinesses.map((biz) => {
    const owner = ownerById.get(biz.ownerId);
    const statusLabel =
      biz.publicStatus === 'suspendido'
        ? 'Suspendido'
        : biz.publicStatus === 'oculto'
          ? 'Oculto'
          : 'Activo';

    return {
      businessId: biz.id,
      businessName: biz.nombre,
      sector: biz.sector,
      categoria: biz.categoria || biz.sectorOriginal || biz.sector,
      plan: PLAN_DISPLAY[biz.plan] ?? biz.plan,
      direccion: biz.direccion || 'Cisneros, Antioquia',
      telefono:
        biz.telefono && biz.telefono !== 'Sin WhatsApp'
          ? biz.telefono
          : owner?.telefono || 'Sin WhatsApp',
      titular: owner?.nombre ?? `Titular ${biz.nombre}`,
      usuario: owner?.email ?? 'Sin cuenta asignada',
      contrasena: owner?.password ?? 'Sin clave asignada',
      estado: statusLabel,
    };
  });
}

export function buildUnifiedCredentialRows(
  input: CredentialsExportInput,
): UnifiedCredentialRow[] {
  const adminAuth = loadAdminAuthState();
  const master = adminAuth.masterAdmin;
  const rows: UnifiedCredentialRow[] = [
    {
      rol: 'Superadmin',
      id: master?.id || SUPERADMIN_ACCOUNT.id,
      nombre: master?.nombre || SUPERADMIN_ACCOUNT.nombre,
      sector: 'Torre de Control',
      categoria: 'Rol: SUPER_ADMIN',
      plan: 'Administrador Maestro',
      direccion: 'Cisneros, Antioquia',
      correo: master?.email || adminAuth.emailGerenteAutorizado || SUPERADMIN_ACCOUNT.email,
      telefono: master?.telefono || SUPERADMIN_ACCOUNT.telefono,
      contrasena: 'Hash SHA-256 (Activación Inicial)',
      estado: adminAuth.system_initialized
        ? 'Acceso maestro activo'
        : 'Pendiente activación inicial',
    },
  ];

  // Todos los comercios reales con su ficha completa, usuario y contraseña
  const businessRows = buildBusinessCredentialRows(input);
  const linkedOwnerIds = new Set(input.businesses.map((b) => b.ownerId));

  businessRows.forEach((biz) => {
    rows.push({
      rol: 'Comerciante',
      id: biz.businessId,
      nombre: biz.businessName,
      sector: biz.sector,
      categoria: biz.categoria,
      plan: biz.plan,
      direccion: biz.direccion,
      correo: biz.usuario,
      telefono: biz.telefono,
      contrasena: biz.contrasena,
      estado: biz.estado,
    });
  });

  // Cuentas de propietarios sin negocio vinculado (si existieran)
  input.owners
    .filter((owner) => !linkedOwnerIds.has(owner.id))
    .forEach((owner) => {
      rows.push({
        rol: 'Comerciante',
        id: owner.id,
        nombre: owner.nombre,
        sector: 'Sin comercio vinculado',
        categoria: 'Cuenta independiente',
        plan: '—',
        direccion: 'Cisneros, Antioquia',
        correo: owner.email,
        telefono: owner.telefono,
        contrasena: owner.password,
        estado: 'Sin local',
      });
    });

  input.couriers.forEach((courier) => {
    const transportLabel =
      TRANSPORT_MODES.find((m) => m.id === courier.transportMode)?.label ??
      courier.transportMode;
    const plate = courier.placa ? ` · Placa ${courier.placa}` : '';
    const normalizedStatus = normalizeCourierModerationStatus(courier.status);
    const statusLabel =
      normalizedStatus === 'activo'
        ? courier.inService
          ? 'Activo · En servicio'
          : 'Activo · Fuera de servicio'
        : normalizedStatus === 'pendiente_aprobacion'
          ? 'Pendiente de aprobación'
          : normalizedStatus === 'rechazado'
            ? 'Rechazado'
            : 'Suspendido';
    rows.push({
      rol: 'Mandadero',
      id: courier.id,
      nombre: courier.nombre,
      sector: 'Logística Aquí Fue',
      categoria: `${transportLabel}${plate}`,
      plan: 'Mandadero Rural',
      direccion: (courier.coverageZones ?? []).join(' / ') || 'Cisneros y veredas',
      correo: courier.email,
      telefono: courier.telefono,
      contrasena: courier.password,
      estado: statusLabel,
    });
  });

  input.buyers.forEach((buyer) => {
    rows.push({
      rol: 'Comprador',
      id: buyer.id,
      nombre: buyer.nombre,
      sector: 'Cliente / Vecino',
      categoria: 'Comprador registrado',
      plan: 'Usuario',
      direccion: buyer.direccion || 'Cisneros, Antioquia',
      correo: buyer.email || buyer.whatsapp,
      telefono: buyer.whatsapp,
      contrasena: buyer.password,
      estado: 'Cuenta activa',
    });
  });

  return rows;
}

export function exportAllCredentialsCsv(input: CredentialsExportInput): {
  filename: string;
  totalAccounts: number;
} {
  const rows = buildUnifiedCredentialRows(input);
  const headers = [
    'Rol',
    'ID',
    'Comercio / Nombre',
    'Sector',
    'Categoría / Transporte',
    'Plan',
    'Dirección',
    'Teléfono / WhatsApp',
    'Usuario / Correo Acceso',
    'Contraseña',
    'Estado',
  ];

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) =>
      [
        escapeCsvCell(row.rol),
        escapeCsvCell(row.id),
        escapeCsvCell(row.nombre),
        escapeCsvCell(row.sector),
        escapeCsvCell(row.categoria),
        escapeCsvCell(row.plan),
        escapeCsvCell(row.direccion),
        escapeCsvCell(row.telefono),
        escapeCsvCell(row.correo),
        escapeCsvCell(row.contrasena),
        escapeCsvCell(row.estado),
      ].join(','),
    ),
  ];

  const filename = `atennto-comercios-usuarios-claves-${getDateStamp()}.csv`;
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename, totalAccounts: rows.length };
}

export function exportAllCredentialsPdf(input: CredentialsExportInput): {
  filename: string;
  totalAccounts: number;
} {
  const rows = buildUnifiedCredentialRows(input);
  const businessRows = buildBusinessCredentialRows(input);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2; // ~277mm on A4 landscape
  const issuedAt = new Date().toLocaleString('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const drawHeader = (isContinuation = false) => {
    doc.setFillColor(29, 53, 87); // #1D3557
    doc.rect(0, 0, pageWidth, isContinuation ? 15 : 26, 'F');
    doc.setFillColor(107, 23, 36); // #6B1724
    doc.rect(0, isContinuation ? 15 : 26, pageWidth, 1.8, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isContinuation ? 10.5 : 14);
    doc.text(
      'ATENNTO Cisneros · Listado Maestro de Comercios, Usuarios y Claves',
      margin,
      isContinuation ? 10 : 11,
    );

    if (!isContinuation) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `Torre de Control · Emitido por ${input.adminName} (${input.adminEmail}) · ${issuedAt}`,
        margin,
        17.5,
      );
      doc.text(
        `Total perfiles: ${rows.length} (${businessRows.length} comercios reales · ${input.couriers.length} mandaderos · ${input.buyers.length} compradores · 1 superadmin)`,
        margin,
        22.5,
      );
    }
  };

  drawHeader(false);
  let y = 32;

  // Aviso de confidencialidad
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(225, 29, 72);
  doc.roundedRect(margin, y, contentWidth, 8.5, 1.5, 1.5, 'FD');
  doc.setTextColor(107, 23, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(
    'USO INTERNO EXCLUSIVO SUPERADMIN: Contiene usuarios y contraseñas individuales de todos los comercios y perfiles activos de ATENNTO.',
    margin + 3,
    y + 5.4,
  );
  y += 12;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 13) {
      doc.addPage();
      drawHeader(true);
      y = 21;
    }
  };

  const renderTable = (config: {
    title: string;
    accentRgb: [number, number, number];
    colWidths: number[];
    colHeaders: string[];
    passwordColIdx: number;
    dataRows: string[][];
    emptyMessage: string;
  }) => {
    const drawTableHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, y, contentWidth, 6.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(29, 53, 87);
      let x = margin;
      config.colHeaders.forEach((header, idx) => {
        doc.text(header, x + 1.8, y + 4.6);
        x += config.colWidths[idx];
      });
      y += 6.8;
    };

    ensureSpace(19);
    doc.setFillColor(...config.accentRgb);
    doc.rect(margin, y, contentWidth, 7.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text(config.title, margin + 2.8, y + 5);
    y += 7.2;

    if (config.dataRows.length === 0) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, 7.5, 'FD');
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.8);
      doc.text(config.emptyMessage, margin + 2.8, y + 4.9);
      y += 11;
      return;
    }

    drawTableHeader();

    config.dataRows.forEach((cells, rowIdx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      const wrappedCells = cells.map((text, cIdx) =>
        doc.splitTextToSize(String(text || '—'), config.colWidths[cIdx] - 3),
      );
      const maxLines = Math.max(
        1,
        ...wrappedCells.map((lines) => lines.length),
      );
      const rowHeight = Math.max(6.4, maxLines * 3.4 + 2.4);

      if (y + rowHeight > pageHeight - 13) {
        doc.addPage();
        drawHeader(true);
        y = 21;
        drawTableHeader();
      }

      if (rowIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, rowHeight, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, rowHeight, 'S');

      let x = margin;
      wrappedCells.forEach((lines, cIdx) => {
        if (cIdx === config.passwordColIdx) {
          doc.setFont('courier', 'bold');
          doc.setTextColor(107, 23, 36);
        } else if (cIdx === 1 || (config.colHeaders.length === 6 && cIdx === 0)) {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(29, 53, 87);
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(51, 65, 85);
        }
        doc.text(lines, x + 1.8, y + 4.1);
        x += config.colWidths[cIdx];
      });

      y += rowHeight;
    });

    y += 5.5;
  };

  // 1. Acceso Maestro Superadmin (widths sum = 277)
  const pdfAdminAuth = loadAdminAuthState();
  const pdfMaster = pdfAdminAuth.masterAdmin;
  renderTable({
    title: '1. Acceso Maestro · Torre de Control (SUPER_ADMIN)',
    accentRgb: [107, 23, 36],
    colWidths: [48, 56, 56, 33, 44, 40],
    colHeaders: [
      'Titular',
      'Rol',
      'Correo de Acceso',
      'Teléfono',
      'Clave Maestra',
      'Estado',
    ],
    passwordColIdx: 4,
    dataRows: [
      [
        pdfMaster?.nombre || SUPERADMIN_ACCOUNT.nombre,
        'SUPER_ADMIN',
        pdfMaster?.email ||
          pdfAdminAuth.emailGerenteAutorizado ||
          SUPERADMIN_ACCOUNT.email,
        pdfMaster?.telefono || SUPERADMIN_ACCOUNT.telefono,
        'Hash SHA-256 (Activación Inicial)',
        pdfAdminAuth.system_initialized
          ? 'Acceso maestro activo'
          : 'Pendiente activación',
      ],
    ],
    emptyMessage: '',
  });

  // 2. Directorio Completo de Comercios Reales con Usuario y Clave (widths sum = 277)
  renderTable({
    title: `2. Directorio Completo de Comercios · Información, Usuario y Clave (${businessRows.length} comercios)`,
    accentRgb: [29, 53, 87],
    colWidths: [10, 44, 38, 17, 42, 28, 60, 38],
    colHeaders: [
      '#',
      'Comercio',
      'Sector / Categoría',
      'Plan',
      'Dirección',
      'Teléfono / WA',
      'Usuario / Correo',
      'Contraseña',
    ],
    passwordColIdx: 7,
    dataRows: businessRows.map((biz, idx) => [
      String(idx + 1),
      biz.businessName,
      `${biz.sector} · ${biz.categoria}`,
      biz.plan,
      biz.direccion,
      biz.telefono,
      biz.usuario,
      biz.contrasena,
    ]),
    emptyMessage: 'No hay comercios registrados en el directorio.',
  });

  // 3. Mandaderos Rurales (widths sum = 277)
  const courierRows = rows.filter((r) => r.rol === 'Mandadero');
  renderTable({
    title: `3. Mandaderos Rurales · Aquí Fue (${courierRows.length})`,
    accentRgb: [27, 67, 50],
    colWidths: [48, 54, 58, 33, 42, 42],
    colHeaders: [
      'Nombre',
      'Transporte / Placa',
      'Correo / Usuario',
      'Teléfono',
      'Contraseña',
      'Estado',
    ],
    passwordColIdx: 4,
    dataRows: courierRows.map((c) => [
      c.nombre,
      c.categoria,
      c.correo,
      c.telefono,
      c.contrasena,
      c.estado,
    ]),
    emptyMessage: 'Sin mandaderos registrados todavía.',
  });

  // 4. Compradores Registrados (widths sum = 277)
  const buyerRows = rows.filter((r) => r.rol === 'Comprador');
  renderTable({
    title: `4. Compradores y Vecinos Registrados (${buyerRows.length})`,
    accentRgb: [71, 85, 105],
    colWidths: [48, 56, 56, 33, 42, 42],
    colHeaders: [
      'Nombre',
      'Dirección',
      'Correo / Usuario',
      'WhatsApp',
      'Contraseña',
      'Estado',
    ],
    passwordColIdx: 4,
    dataRows: buyerRows.map((b) => [
      b.nombre,
      b.direccion,
      b.correo,
      b.telefono,
      b.contrasena,
      b.estado,
    ]),
    emptyMessage: 'Sin compradores registrados todavía.',
  });

  // Paginación en pie de todas las páginas
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 9.5, pageWidth - margin, pageHeight - 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `ATENNTO Cisneros · Documento confidencial de comercios, usuarios y claves · ${issuedAt}`,
      margin,
      pageHeight - 5,
    );
    doc.text(
      `Página ${p} de ${pageCount}`,
      pageWidth - margin,
      pageHeight - 5,
      { align: 'right' },
    );
  }

  const filename = `atennto-comercios-usuarios-claves-${getDateStamp()}.pdf`;
  doc.save(filename);
  return { filename, totalAccounts: rows.length };
}
