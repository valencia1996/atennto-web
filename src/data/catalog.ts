import type { BusinessPlan } from './directory';

export interface AquiFueStage {
  step: string;
  status: string;
  title: string;
  description: string;
}

export const AQUIFUE_STAGES: AquiFueStage[] = [
  {
    step: 'Fase 1',
    status: 'Activa',
    title: 'Vitrina inteligente de Cisneros',
    description:
      'Encuentra comercios, turismo y servicios por sector, ubicación y contacto directo.',
  },
  {
    step: 'Fase 2',
    status: 'Activa · Socio y Padrino',
    title: 'Pedidos directos sin salir de la web',
    description:
      'Catálogo con compra al instante desde el Local Virtual y seguimiento en panel.',
  },
  {
    step: 'Fase 3',
    status: 'Próximamente',
    title: 'App Aquí Fue y red veredal',
    description:
      'Centro comercial regional y envíos desde el casco urbano hasta las veredas.',
  },
];

export interface AdvisoryService {
  id: string;
  index: string;
  title: string;
  privatePrice: string;
  modality: string;
  description: string;
  deliverables: string[];
}

export const ADVISORY_SERVICES: AdvisoryService[] = [
  {
    id: 'whatsapp-business',
    index: '01',
    title: 'WhatsApp Business pro',
    privatePrice: '$50.000 – $80.000 COP',
    modality: 'Entrega en 48 h',
    description: 'Tu chat convertido en mostrador digital ordenado.',
    deliverables: [
      'Catálogo visual con precios',
      'Respuestas rápidas y bienvenida',
      'Etiquetas por pedido y cliente',
    ],
  },
  {
    id: 'huella-digital',
    index: '02',
    title: 'Huella en Google Maps',
    privatePrice: '$120.000 – $180.000 COP',
    modality: 'Posicionamiento local',
    description: 'Haz que turistas y vecinos lleguen directo a tu puerta.',
    deliverables: [
      'Perfil verificado en Google Maps',
      'Pin exacto, horarios y fotos',
      'Enlace directo a ATENNTO y redes',
    ],
  },
  {
    id: 'capacitacion-ventas',
    index: '03',
    title: 'Capacitación presencial',
    privatePrice: '$80.000 COP',
    modality: '1.5 h en Cisneros',
    description: 'Taller práctico para vender más desde tu celular.',
    deliverables: [
      'Cierre ágil de pedidos por chat',
      'Fotos atractivas con celular',
      'Cobros con Nequi y Bancolombia',
    ],
  },
];

export interface SoftwareTier {
  id: string;
  index: string;
  title: string;
  privatePrice: string;
  deliveryWindow: string;
  description: string;
  highlights: string[];
  featured?: boolean;
}

export const SOFTWARE_TIERS: SoftwareTier[] = [
  {
    id: 'menu-qr',
    index: '01',
    title: 'Menús y Catálogos QR',
    privatePrice: 'Desde $250.000 COP',
    deliveryWindow: '5 días',
    description: 'Cartas digitales rápidas para mesas y pedidos por WhatsApp.',
    highlights: ['Carga rápida en móvil', 'Pedido directo al chat'],
  },
  {
    id: 'landing-tactica',
    index: '02',
    title: 'Landing Page Táctica',
    privatePrice: 'Desde $350.000 COP',
    deliveryWindow: '5–7 días',
    description: 'Página enfocada en reservas turísticas o clientes nuevos.',
    highlights: ['Diseño móvil y SEO local', 'Botones directos de contacto'],
  },
  {
    id: 'sitio-corporativo',
    index: '03',
    title: 'Web Corporativa',
    privatePrice: 'Desde $800.000 COP',
    deliveryWindow: '8–12 días',
    description: 'Sitio institucional completo para hoteles, marcas y empresas.',
    highlights: ['Hasta 5 secciones + mapa', 'Dominio propio y SSL'],
  },
  {
    id: 'tienda-virtual',
    index: '04',
    title: 'Tienda Virtual',
    privatePrice: 'Desde $1.500.000 COP',
    deliveryWindow: '10–15 días',
    description: 'E-commerce completo para vender del Nordeste a todo el país.',
    highlights: ['Pagos con Wompi y Nequi', 'Control de stock y pedidos'],
    featured: true,
  },
];

export const COMMERCIAL_CONDITIONS: Array<{ label: string; value: string }> = [
  { label: 'Pago', value: '50% inicio · 50% entrega' },
  { label: 'Entrega', value: '5 a 15 días hábiles' },
  { label: 'Garantía', value: '30 días de soporte local' },
];

export interface MerchantPlanItem {
  id: BusinessPlan;
  name: string;
  privatePrice: string;
  period: string;
  status: string;
  summary: string;
  features: string[];
  highlighted?: boolean;
}

export const MERCHANT_PLANS: MerchantPlanItem[] = [
  {
    id: 'vecino',
    name: 'Plan Vecino',
    privatePrice: '$0 COP',
    period: '/ mes',
    status: 'Disponible ahora',
    summary: 'Presencia esencial gratuita en el directorio.',
    features: [
      '1 foto, dirección, WhatsApp y Maps',
      'Edición básica en tu panel',
      'Sin catálogo ni venta directa',
    ],
  },
  {
    id: 'parcero',
    name: 'Plan Parcero',
    privatePrice: '$40.000 COP',
    period: '/ mes',
    status: 'Disponible ahora',
    summary: 'Rotación equitativa, colores propios y catálogo visual.',
    features: [
      'Rotación justa en zona verde',
      'Colores de marca y redes en Local Virtual',
      'Catálogo visual y agenda de citas por WhatsApp',
    ],
    highlighted: true,
  },
  {
    id: 'socio',
    name: 'Plan Socio',
    privatePrice: '$90.000 COP',
    period: '/ mes',
    status: 'Disponible ahora',
    summary:
      'Todo Parcero + venta directa, agenda con anticipos Wompi y pauta.',
    features: [
      'Carriel Montañero y agenda En local / A domicilio',
      'Anticipos Wompi para visitas a domicilio y veredas',
      'Gestión de pedidos, citas y espacio destacado',
    ],
  },
  {
    id: 'padrino',
    name: 'Plan Padrino',
    privatePrice: '$250.000 COP',
    period: '/ mes',
    status: 'Disponible ahora',
    summary: 'Todo Socio + IA omnicanal, ERP y 15% impacto social.',
    features: [
      'Bandeja omnicanal con COCO IA para pedidos y citas',
      'Personal, inventario, agenda y contabilidad',
      'Chat privado COCO Asesor',
    ],
  },
];
