import type { BusinessRecord, DirectoryTag, MacroSector } from './directory';

const SECTOR_PHOTOS: Record<MacroSector, string> = {
  Gastronomía: '/src/assets/images/biz_fonda_cafe_1794939495246.jpg',
  Hospedaje: '/src/assets/images/biz_hotel_nus_1794939496413.jpg',
  Comercio: '/src/assets/images/biz_comercio_taller_1794939496970.jpg',
  'Turismo y Rieles': '/src/assets/images/hero_cisneros_railroad_1794938401763.jpg',
  'Servicios y Envíos': '/src/assets/images/ecosistema_aqui_fue_1794938402836.jpg',
};

// Comercios verificados con ficha ampliada (dirección, WhatsApp y mapa reales)
const VERIFIED_DETAILED_BUSINESSES: BusinessRecord[] = [
  {
    id: 'biz_ana-maria',
    ownerId: 'owner-julian',
    nombre: 'Ana María',
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Comidas Rápidas',
    tags: ['#ComidaTípica'],
    plan: 'parcero',
    aliadoVerificado: true,
    direccion: 'Centro, Frente a Locomotora 45',
    telefono: '573104493173',
    mapsUrl: 'https://maps.app.goo.gl/nRE6Ed9mMBHYUiV86',
    mapsQuery: 'Centro Frente a Locomotora 45 Cisneros Antioquia',
    foto: SECTOR_PHOTOS.Gastronomía,
    brandColors: { primary: '#6B1724', accent: '#1B4332' },
    descripcion:
      'Comidas rápidas y atención en el centro de Cisneros, justo frente a la histórica Locomotora 45.',
    catalog: [
      {
        id: 'cat-ana-maria-especial',
        nombre: 'Combo Especial Locomotora 45',
        descripcion:
          'Preparación rápida al instante frente al parque ferroviario de Cisneros.',
        precio: '$18.000 COP',
        escala: 'Por porción',
        fotos: [SECTOR_PHOTOS.Gastronomía],
      },
    ],
  },
  {
    id: 'N-510',
    ownerId: 'owner-julian',
    nombre: '45 Cafe Cisneros',
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Heladería y Cafetería',
    tags: ['#HistoriaFerrocarril'],
    plan: 'vecino',
    aliadoVerificado: true,
    direccion: 'Calle de Ensima',
    telefono: 'Sin WhatsApp',
    mapsUrl: 'https://maps.app.goo.gl/ZUTsQpV5xC2C91o87',
    foto: SECTOR_PHOTOS.Gastronomía,
    descripcion: 'Heladería y cafetería local en Cisneros, Antioquia.',
  },
  {
    id: 'N-075',
    ownerId: 'owner-andres',
    nombre: 'Abarrotes Casting',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Supermercados y Tiendas',
    tags: [],
    plan: 'vecino',
    aliadoVerificado: true,
    direccion: 'Loma La sentencia',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Supermercado y tienda de abarrotes en Loma La Sentencia, Cisneros.',
  },
  {
    id: 'N-149',
    ownerId: 'owner-andres',
    nombre: 'Abarrotes La 45',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Supermercados y Tiendas',
    tags: [],
    plan: 'vecino',
    aliadoVerificado: true,
    direccion: 'Parque de la Y',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Tienda y abarrotes básicos en el sector Parque de la Y, Cisneros.',
  },
  {
    id: 'biz_accesorios-estilo-movil',
    ownerId: 'owner-andres',
    nombre: 'Accesorios Estilo Movil',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Electrodomésticos y Tecnología',
    tags: [],
    plan: 'vecino',
    aliadoVerificado: true,
    direccion: 'Calle de encima al lado de cerdipollo',
    telefono: '573145023190',
    mapsUrl: 'https://maps.app.goo.gl/ne51KP1DSUhg5H4E7?g_st=ic',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Accesorios móviles, cargadores, tecnología y electrodomésticos en Cisneros.',
  },
  {
    id: 'biz_almacen-butterfly',
    ownerId: 'owner-andres',
    nombre: 'Almacén Butterfly',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Cacharrerías y Variedades',
    tags: [],
    plan: 'vecino',
    aliadoVerificado: true,
    direccion: 'Calle 21 19/30 cisneros',
    telefono: '3136070992',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Cacharrería y variedades en el comercio central de Cisneros.',
  },
  {
    id: 'N-487',
    ownerId: 'owner-andres',
    nombre: 'Agro Kaleco',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Agropecuarias y Concentrados',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: '573216413169',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Agropecuaria y concentrados para el campo en Cisneros.',
  },
  {
    id: 'N-130',
    ownerId: 'owner-andres',
    nombre: 'Agrocampo',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Agropecuarias y Concentrados',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Insumos agrícolas, concentrados y productos para fincas.',
  },
  {
    id: 'N-482',
    ownerId: 'owner-andres',
    nombre: 'Al Pelo',
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Peluquerías y Estéticas',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: '573117634125',
    mapsUrl: '',
    foto: SECTOR_PHOTOS['Servicios y Envíos'],
    descripcion: 'Peluquería y servicios de estética en Cisneros.',
  },
  {
    id: 'N-095',
    ownerId: 'owner-andres',
    nombre: 'Almacén Calidad',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Almacenes de Ropa y Calzado',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Almacén de ropa y calzado en Cisneros, Antioquia.',
  },
  {
    id: 'N-110',
    ownerId: 'owner-andres',
    nombre: 'Almacén Casandra',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Almacenes de Ropa y Calzado',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Moda, ropa y calzado para toda la familia en Cisneros.',
  },
  {
    id: 'N-115',
    ownerId: 'owner-andres',
    nombre: 'Almacén De Motos Eléctrica/Hogar',
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Electrodomésticos y Tecnología',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS.Comercio,
    descripcion: 'Motos eléctricas, artículos del hogar y tecnología en Cisneros.',
  },
  {
    id: 'N-165',
    ownerId: 'owner-andres',
    nombre: 'Alquiler De Lavadoras',
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Lavanderías y Tintorerías',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: '573022761650',
    mapsUrl: '',
    foto: SECTOR_PHOTOS['Servicios y Envíos'],
    descripcion: 'Servicio a domicilio de alquiler de lavadoras en Cisneros.',
  },
  {
    id: 'N-525',
    ownerId: 'owner-andres',
    nombre: 'Amarena',
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Heladería y Cafetería',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: 'https://maps.app.goo.gl/u8rb3rBFq95MxuA28',
    foto: SECTOR_PHOTOS.Gastronomía,
    descripcion: 'Heladería y cafetería en Cisneros, Antioquia.',
  },
  {
    id: 'N-141',
    ownerId: 'owner-andres',
    nombre: 'Amparito',
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Comidas Rápidas',
    tags: ['#ComidaTípica'],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Frente a la Escuela Concepcion Restrepo',
    telefono: 'Sin WhatsApp',
    mapsUrl: 'https://maps.app.goo.gl/RmEjksU9wdCxYB6b7',
    foto: SECTOR_PHOTOS.Gastronomía,
    descripcion: 'Comidas rápidas frente a la Escuela Concepción Restrepo.',
  },
  {
    id: 'N-016',
    ownerId: 'owner-andres',
    nombre: 'Antojos',
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Panadería y Repostería',
    tags: ['#ComidaTípica'],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cra. 18 #19-27 Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: 'https://maps.app.goo.gl/oUyJEktNJvjKNX95A',
    foto: SECTOR_PHOTOS.Gastronomía,
    descripcion: 'Panadería y repostería artesanal en Cisneros.',
  },
  {
    id: 'N-340',
    ownerId: 'owner-andres',
    nombre: 'Area 45 Coctel',
    sector: 'Turismo y Rieles',
    sectorOriginal: 'Turismo, Ocio y Entretenimiento',
    categoria: 'Discotecas, Bares y Cantinas',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Calle Nueva',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS['Turismo y Rieles'],
    descripcion: 'Coctelería, música y ambiente nocturno en Calle Nueva, Cisneros.',
  },
  {
    id: 'N-362',
    ownerId: 'owner-andres',
    nombre: 'Arreglo De Ropa',
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Sastrerías y Modistas',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS['Servicios y Envíos'],
    descripcion: 'Sastrería, ajustes y arreglos de prendas en Cisneros.',
  },
  {
    id: 'N-255',
    ownerId: 'owner-andres',
    nombre: 'Arreglos De Ropa Alvaro',
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Sastrerías y Modistas',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: '573147090475',
    mapsUrl: '',
    foto: SECTOR_PHOTOS['Servicios y Envíos'],
    descripcion: 'Confecciones y arreglos de ropa a la medida por Álvaro.',
  },
  {
    id: 'N-281',
    ownerId: 'owner-andres',
    nombre: 'Asocomunal',
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Públicas, Seguridad y Emergencias',
    categoria: 'Alcaldía y Oficinas Municipales',
    tags: [],
    plan: 'vecino',
    planSinAsignar: true,
    aliadoVerificado: true,
    direccion: 'Cisneros, Antioquia',
    telefono: 'Sin WhatsApp',
    mapsUrl: '',
    foto: SECTOR_PHOTOS['Turismo y Rieles'],
    descripcion: 'Entidad comunal y articulación cívica en Cisneros, Antioquia.',
  },
];

interface CategoryGroup {
  sector: MacroSector;
  sectorOriginal: string;
  categoria: string;
  items: Array<string | { nombre: string; id?: string; sector?: MacroSector }>;
}

const REAL_CATEGORY_GROUPS: CategoryGroup[] = [
  // 1. ALIMENTACIÓN Y GASTRONOMÍA
  {
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Comidas Rápidas',
    items: [
      'Amparito',
      'Ana María',
      'Arepas Consuelo',
      'Arepas de Queso',
      'Arepas De Sandra',
      'Arepas La Mirla',
      'Asados La Y',
      'Asados Leo',
      'Benigno',
      'Bocadito Expres',
      'Casa China',
      'Chuzo Cisneros',
      'Chuzos De La Y',
      'Chuzos Donde Sandra',
      'Chuzos La Locomotora',
      'Chuzos La Y',
      'Chuzos Los Monos',
      'Cisnepanburguer',
      'Cochilocos',
      'Comidas Rápidas El Chispero',
      'Comidas Rapidas Faisan',
      'Comidas Rapidas La Estación',
      'Comidas Rapidas San German',
      'Comidas Rápidas Wendy',
      'Donde Andres',
      'Donde Chela',
      'Donde Dairon',
      'Donde Fercho',
      'Donde Jhon',
      'Donde Miller',
      'El Buen Sabor',
      'El Chispero',
      'El Paisa',
      'El Portón',
      'El Rinconcito',
      'El Shaddai',
      'La Esquina Del Sabor',
      'La Locomotora',
      'Pikadas Cisneros',
      'Pizzería Nápoles',
      'Tortas De Pescado',
    ],
  },
  {
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Expendio de Carnes y Fruver',
    items: [
      'Carnes Isaac',
      'Carnicería El Cerdito',
      'Carnicería Futuro',
      'Carnicería Rey',
      'Cerdi Pollo',
      'Distribuidora De Carnes La 45',
      'El Gran Pollo',
      'El Palacio De Las Carnes',
      'Expendio De Carnes Cisneros',
      'Fruver Cisneros',
      'Fruver El Ahorro',
      'Fruver El Campesino',
      'Fruver La 19',
      'Granja Porcícola',
      'La Porcina',
      'Pollo Paisa',
    ],
  },
  {
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Heladería y Cafetería',
    items: [
      '45 Cafe Cisneros',
      'Amarena',
      'Bajo Zero',
      'Bendito Helado',
      "Cafe Bar Duque's",
      'Cafe Saldarriaga',
      'Cafetería Auditorio',
      'Cafeteria D1',
      'Café Cisneros',
      'Café Con Acento',
      'Café De La Estación',
      'Café El Caney',
      'Café El Diamante',
      'Café La Estación',
      'Café La Parroquia',
      'Café Punto Encuentro',
      'Cafetería El Parque',
      'Cafetería La 19',
      'Dulce Tentación',
      'Frutería Y Heladería La Cascada',
      'Heladería Cisneros',
      'Heladería Colonial',
      'Heladería Copas',
      'Heladería El Oasis',
      'Heladería La Parroquia',
      'Helados Bajo Cero',
      'Helados La 45',
      'Los Portales Heladería',
      'Mimos Cisneros',
      'Oasis Heladería',
      'Punto Frío',
    ],
  },
  {
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Panadería y Repostería',
    items: [
      'Antojos',
      'Don Chucho',
      'Dulce Bendicion',
      'El Buen Sabor',
      'El Paraiso',
      'La Antioqueñita',
      'La Cascada',
      'La Cosecha',
      'La Delicia',
      'La Espiga',
      'La Fe',
      'La Floresta',
      'La Suiza',
      'Panadería Central',
      'Panadería Cisneros',
      'Repostería Dulce Amor',
      'Yacubio',
    ],
  },
  {
    sector: 'Gastronomía',
    sectorOriginal: 'Alimentación y Gastronomía',
    categoria: 'Restaurante Tradicional',
    items: [
      'Casa Entrerrieles',
      'Delinus',
      'Donde Blanca',
      'Donde Chela',
      'Donde Faber',
      'Donde Gloria',
      'Donde Jairo',
      'Donde Mario',
      'Donde Martha',
      'Donde Ofelia',
      'El Caney',
      'El Fogón Cisnereño',
      'El Mesón',
      'El Palomar',
      'El Rinconcito Paisa',
      'Fonda Los Recuerdos',
      'La Casona Restaurante',
      'La Fonda De Cisneros',
      'Las Delicias De La Estación',
      'Los Recuerdos',
      'Piqueteadero Doña Luz',
      'Restaurante Doña Rosa',
      'Restaurante El Ferrocarril',
      'Tradición Cisnereña',
    ],
  },

  // 2. COMERCIO DE PRODUCTOS Y BIENES
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Agropecuarias y Concentrados',
    items: [
      'Agro Kaleco',
      'Agrocampo',
      'Agronus',
      'Agropecuaria Cisneros',
      'Almacen El Cafetero',
      'Arecife',
      'El Doraro',
      'Solla Variedades',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Almacenes de Repuestos',
    items: ['Moto Gomez', 'Pin Motos', 'Repuestos Cisneros'],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Almacenes de Ropa y Calzado',
    items: [
      'Almacén Calidad',
      'Almacén Casandra',
      'Almacén De Ropa',
      'Almacén De Tenis',
      'Almacén Luz Mary',
      'Ana Maria Boutique',
      'Boutique Cisneros',
      'Boutique Dulcemaria',
      'Boutique En Fashion',
      'Calzado Carisma',
      'Calzado Cisneros',
      'Calzado El Triunfo',
      'Confecciones La 19',
      "D'Moda Cisneros",
      'El Baúl Ropa',
      'El Palacio Del Pantalón',
      'Estilo Urbano',
      'Jeans & Moda',
      'Moda Actual',
      'Mundo Ropa',
      'Pasarela Boutique',
      'Piel Canela',
      'Punto Moda',
      'Ropa Americana',
      'Ropa Infantil Angelitos',
      'Ropa Y Calzado El Parque',
      'Tienda De Ropa J&M',
      'Variedades El Centro',
      'Variedades Yasmin',
      'Vestir Elegante',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Bolsas Y Desechables',
    items: ['Bolsas Y Desechables'],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Cacharrerías y Variedades',
    items: [
      'Almacén Butterfly',
      'Carlos Valencia',
      'Clip Emociones',
      'El Cristal',
      'El HUECO EN TU CASA',
      'La Bendición Cacharrería',
      'Novedades La 19',
      'Surtitodo Cisneros',
      'Todo A Mil Cisneros',
      'Variedades La Estación',
      'Variedades San Antonio',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Compraventas y Prenderías',
    items: [
      'Celestra',
      'Chatarrería Buche',
      'Comporaventa de oro',
      'Compraventa',
      'Compraventa El Diamante',
      'Diamante',
      'Tecno Cell',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Depósitos de Bebidas y Licoreras',
    items: [
      'Berlin',
      'Distribuidora Margarita',
      'Distribuidora Mixta Vélez',
      'El Estanquilllo Cisneros',
      'La Bahía',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Droguerías y Farmacias',
    items: [
      'Boutique Universal',
      'Drogeria Cisneros',
      'Droguería 24/7',
      'Droguería Carvajal',
      'Droguería M&G',
      'Droguería Mega',
      'Droguería Nus',
      'Farma Salud',
      'Latorre',
      'Tesla Droguería',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Electrodomésticos y Tecnología',
    items: [
      'Accesorios Estilo Movil',
      'Almacén De Motos Eléctrica/Hogar',
      'Almacén Luckmar',
      'Almacenes Vicky',
      'Cellu Center',
      'Compumundo',
      'Electromuebles Cisneros',
      'Hogar Y Electrodomésticos',
      'Mundo Celular',
      'Reparación Y Celulares',
      'Solo Tecnología',
      'Soluciones Móviles',
      'Taller Electrónico',
      'Tecno Accesorios',
      'Tecno Móvil Cisneros',
      'Todo Celulares',
      'Variedades Tecnológicas',
      'Yireht Cómputos',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Ferreterías y Construcción',
    items: [
      'Baldosas Olarte',
      'Deposito Los Pulgarin',
      'Depósito Milton S.A.S',
      'El Estribo',
      'Ferre Eléctricos',
      'Ferroagro Bolivar',
      'La Central',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Perfumería Calle De Porton',
    items: ['Perfumería Calle De Porton'],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Supermercados y Tiendas',
    items: [
      'Abarrotes Casting',
      'Abarrotes La 45',
      'Abarrotes Mariela',
      'Artesanias Y Dulces La 45',
      'Burgerkim',
      'El Ahorro Tienda',
      'El Barato Supermercado',
      'El Canasto',
      'El Diamante Tienda',
      'El Encanto',
      'El Esquinazo',
      'El Granero Central',
      'El Progreso',
      'El Punto Clave',
      'Granero Antioquia',
      'Granero Central Cisneros',
      'Granero Cisneros',
      'Granero Don Ramón',
      'Granero El Arriero',
      'Granero El Campesino',
      'Granero El Paisa',
      'Granero El Pescador',
      'Granero La 18',
      'Granero La 19',
      'Granero La Canasta',
      'Granero La Cosecha',
      'Granero La Estrella',
      'Granero La Rebaja',
      'Granero Los Mellos',
      'Granero Mi Pueblo',
      'Granero San Cayetano',
      'Granero San José',
      'Granero Universal',
      'La Bodega Cisneros',
      'La Canasta Familiar',
      'La Cascada Tienda',
      'La Cueva Del Zorro',
      'La Economía',
      'La Esquina De Los Dulces',
      'La Frontera',
      'La Gran Esquina',
      'La Manzana De Oro',
      'La Placita',
      'La Prosperidad',
      'La Providencia',
      'La Rebaja Cisneros',
      'La Sultana',
      'Las Acacias',
      'Legumbrería El Oasis',
      'Mercacisneros',
      'Mercadiario',
      'Minimarket El Parque',
      'Minimercado El Chispero',
      'Miscelánea El Parque',
      'Punto Y Coma Supermercado',
      'Super Barato',
      'Super Central',
      'Super El Chispero',
      'Supermercado Central',
      'Supermercado Cisneros',
      'Supermercado El Ahorro',
      'Supermercado El Campesino',
      'Supermercado El Trébol',
      'Supermercado La 19',
      'Supermercado La Cesta',
      'Supermercado Mercatodo',
      'Supermercado Surtimax Cisneros',
      'Surtitodo',
      'Tienda Doña Flor',
      'Tienda El Parque',
      'Tienda La Amistad',
      'Tienda San Martín',
      'Variedades M&A',
    ],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Talleres de Mecánica (en Comercio)',
    items: ['Esquina 24/7'],
  },
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio de Productos y Bienes',
    categoria: 'Yimmi Papas',
    items: ['Yimmi Papas'],
  },

  // 3. SERVICIOS TÉCNICOS Y PERSONALES
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Cerrajería y Oficios Varios',
    items: [
      'Cisneros Estéreo',
      'Dario Suserquia Pintor',
      'Jose Monsalve Pintor',
      'Marquitos',
      'Relojero',
      'Soldador El Uno',
      'Taller Soldadura Chiruzo',
      'Vidriera Universal',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Clases De Croche',
    items: ['Clases De Croche'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Fotografía y Fotocopias',
    items: ['Fotocopias El Gordo', 'Fotoplus Digital', 'Jairo garcia Valencia'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Lavanderías y Tintorerías',
    items: ['Alquiler De Lavadoras', 'Polichados Sparky'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Montallantas y Vulcanizadoras',
    items: ['Montallanta Yumbo'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Parqueaderos y Garajes',
    items: [
      'Lavadero Salazar',
      'Parqueadero',
      'Parqueadero Catacas',
      'Parqueadero Motos-Motorraton',
      'Parqueadero Pacho',
      'Taller Pacho',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Peluquerías y Estéticas',
    items: [
      'Al Pelo',
      'Barber King',
      'Barber Store',
      'Barberia Garces',
      'Barbería Chispero',
      'Barbería Mira',
      'Barbería Y Perfumería',
      'Barbershop',
      { nombre: 'Blackstone', id: 'biz_barber-blackstone-bg' },
      'Centro De Belleza Lina',
      'Centro De Estética Cisneros',
      "Estética Y Uñas D'Glamour",
      'Glamour Peluquería',
      'Manicura Express',
      'Peluquería Alejandro',
      'Peluquería Carlos',
      'Peluquería El Estilo',
      'Peluquería Estilos',
      'Peluquería Fabian',
      'Peluquería Glamour',
      'Peluquería La 19',
      'Peluquería Martha',
      'Peluquería New Look',
      'Peluquería Unisex Cisneros',
      'Sala De Belleza Betty',
      'Sala De Belleza Sandra',
      'Spa De Uñas Cisneros',
      'Studio Nails',
      'Uñas Bellas',
      'Venus Barbería',
      'Yarha Nails',
      'Yuli Nails',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Sastrerías y Modistas',
    items: [
      'Arreglo De Ropa',
      'Arreglos De Ropa Alvaro',
      'Arreglos Modistería',
      'Arreglos Ropa',
      'Clinica De Ropa',
      'Gabriel Sastre',
      'Sastreria Calle de Ensima',
      'Sastreria y Tapiceria',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Talleres de Mecánica',
    items: [
      'Auteco Taller Mecánico',
      'Donde juancho',
      'El Ronco Taller Carros',
      'Juan Motos',
      'Moto Guadaña',
      'Moto Repuestos El Paisa',
      'Motos El Uno',
      'Servimotos Cisneros',
      'Taller Auto Repuestos',
      'Taller De Bicicletas El Pollo',
      'Taller De Motos Beto',
      'Taller De Motos Calle Larga',
      'Taller De Motos El Mono',
      'Taller De Motos La Estación',
      'Taller El Flaco',
      'Taller Los Amigos',
      'Yamaha',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Tapiceria Calle de Ensima',
    items: ['Tapiceria Calle de Ensima'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Servicios Técnicos y Personales',
    categoria: 'Zapatero Calle Nueva',
    items: ['Zapatero Calle Nueva'],
  },

  // 4. TURISMO, OCIO Y ENTRETENIMIENTO
  {
    sector: 'Turismo y Rieles',
    sectorOriginal: 'Turismo, Ocio y Entretenimiento',
    categoria: 'Agencias y Guías de Turismo',
    items: [
      'Cisneros, Historia, Cultura y Panelá',
      'Creando Destinos',
      'Museo Regional de Rocas y Minerales',
      'Nordestour',
      'Rumbo y Riel',
      'Ruta de arrieros',
      'Rutas Equinas Muñoz',
    ],
  },
  {
    sector: 'Turismo y Rieles',
    sectorOriginal: 'Turismo, Ocio y Entretenimiento',
    categoria: 'Cistelcom',
    items: ['Cistelcom'],
  },
  {
    sector: 'Turismo y Rieles',
    sectorOriginal: 'Turismo, Ocio y Entretenimiento',
    categoria: 'Discotecas, Bares y Cantinas',
    items: [
      'Area 45 Coctel',
      'Bar Ganadero N2',
      'Bar Plaza',
      'Bar Plaza 2',
      'Barcito El Turista',
      'Billares Cisneros',
      'Billares El Chispero',
      'Cantina Don Juan',
      'Cantina La 19',
      'Cantina La Estación',
      'Cervecería Cisneros',
      'Discoteca La Barra',
      'Discoteca Tropicana',
      'Donde Beto Bar',
      'El Balcón Bar',
      'El Chispero Bar',
      'El Estanco Bar',
      'El Pasaje Bar',
      'El Portal Bar',
      'El Tablazo Bar',
      'Estanquillo San Germán',
      'Estanco La Y',
      'Fonda La Central',
      'Karaoke Bar Cisneros',
      'La Bohemia',
      'La Cabaña Bar',
      'La Cascada Bar',
      'La Cueva Bar',
      'La Herradura',
      'La Ruana Bar',
      'Las Brisas',
      'Licorera Y Bar El Oasis',
      'Los Amigos Bar',
      'Taberna El Ferrocarril',
      'Zona Cero',
    ],
  },
  {
    sector: 'Turismo y Rieles',
    sectorOriginal: 'Turismo, Ocio y Entretenimiento',
    categoria: 'Hosterías, Balnearios, Charcos y Piscinas',
    items: [
      'Hostería Puerta Del Nus',
      'La Gabriela',
      'La Granja de Mi pueblo "La Chavela"',
    ],
  },

  // 5. ENTIDADES FINANCIERAS Y OFICINAS PRIVADAS
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Financieras y Oficinas Privadas',
    categoria: 'Bancos y Corporaciones',
    items: [
      'Banco Agrario',
      'Comfenalco',
      'Coperativa Financiera de Antioquia CFA',
      'Gana',
      'Gana Servicios',
      'Gana Servicios Principal',
      'MUCIS',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Financieras y Oficinas Privadas',
    categoria: 'Corresponsales y Puntos de Pago',
    items: ['JOHNS'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Financieras y Oficinas Privadas',
    categoria: 'Educación Privada',
    items: ['Sia de Nus', 'Trabajos De Ingles'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Financieras y Oficinas Privadas',
    categoria: 'Notarías y Oficinas Legales',
    items: [
      'Cámara De Comercio Cisneros',
      'Maes icsl',
      'Montaño Pulgarin Abogados',
      'Valentina Duque',
    ],
  },

  // 6. ENTIDADES PÚBLICAS, SEGURIDAD Y EMERGENCIAS
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Públicas, Seguridad y Emergencias',
    categoria: 'Alcaldía y Oficinas Municipales',
    items: [
      'Asocomunal',
      'Auditorio Paulino Giraldo',
      'C.A.I.D. Para Personas Con Capacidades Diferentes',
      'Casa De La Mujer',
      'Centro Vida',
      'Despacho Parroquial',
      'Empresas De Servicios Públicos Cisneros',
      'Inspección de Trabajo y Seguridad Social- Cisneros',
      'Oficina de turismo',
      'Registraduría',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Públicas, Seguridad y Emergencias',
    categoria: 'Bomberos y Emergencias',
    items: ['Bomberos'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Públicas, Seguridad y Emergencias',
    categoria: 'Hospitales y Puestos de Salud',
    items: ['Ese Hospital San Antonio'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Públicas, Seguridad y Emergencias',
    categoria: 'Instituciones Educativas Públicas',
    items: ['Biblioteca Municipal', 'Casa De La Cultura', 'SENA'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Entidades Públicas, Seguridad y Emergencias',
    categoria: 'Policía y Entidades Judiciales',
    items: ['Fiscalía'],
  },

  // 7. SALUD, DEPORTE Y BIENESTAR
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Salud, Deporte y Bienestar',
    categoria: 'Consultorios Médicos Privados',
    items: [
      'Consultorio Neuropedagógico Infantil',
      'Jose Luis Arenas Marin',
      'Odontología Iván Román',
      'Tesla I.P.S.',
    ],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Salud, Deporte y Bienestar',
    categoria: 'Gimnasios y Entrenamiento',
    items: ['Depormedica AN', 'Gym', 'Yoguiando'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Salud, Deporte y Bienestar',
    categoria: 'Laboratorios y Ópticas',
    items: ['Maxioptica', 'Óptica Visión'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Salud, Deporte y Bienestar',
    categoria: 'Veterinarias y Cuidado Animal',
    items: ['Melitas Pet Shop', 'Pet Happy', 'Rayo PetShop', 'Sanar'],
  },

  // 8. TRANSPORTE, ENVÍOS Y MOVILIDAD
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Transporte, Envíos y Movilidad',
    categoria: 'Empresas de Taxis y Camionetas',
    items: ['Asotrancis'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Transporte, Envíos y Movilidad',
    categoria: 'Encomiendas y Mensajería',
    items: ['Coordinadora', 'Efecty Y Servientrega', 'Interrapidisimo'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Transporte, Envíos y Movilidad',
    categoria: 'Mototaxis y Colectivos',
    items: ['Moto Emilio'],
  },
  {
    sector: 'Servicios y Envíos',
    sectorOriginal: 'Transporte, Envíos y Movilidad',
    categoria: 'Terminales y Agencias de Buses',
    items: ['COONORTE', 'Expreso Cisneros'],
  },

  // 9. ALOJAMIENTO Y HOSPEDAJE
  {
    sector: 'Hospedaje',
    sectorOriginal: 'Alojamiento y Hospedaje',
    categoria: 'Fincas de Recreo y Alquiler',
    items: ['Cabañas La Tierra Prometida'],
  },
  {
    sector: 'Hospedaje',
    sectorOriginal: 'Alojamiento y Hospedaje',
    categoria: 'Hoteles y Hostales',
    items: [
      'Casa Hotel Lolita',
      'El Trebol',
      'Hotel Caña Miel',
      'La casona',
      'Los Cedros',
    ],
  },

  // 10. PRODUCCIÓN, AGRO E INDUSTRIA
  {
    sector: 'Comercio',
    sectorOriginal: 'Producción, Agro e Industria',
    categoria: 'Fábricas e Industrias Locales',
    items: [
      'Bloquera Cipres',
      'Carpinteria Calle de Ensima',
      'Carpinteria El Bolsillo',
      'Carpintería Maranata',
      'Comite De Cafeteros Cisneros',
      'El Artesano Taller Creativo',
      'Fabrica De Arepas',
    ],
  },

  // 11. COMERCIOS SIN SECTOR / SIN CATEGORÍA ESPECIFICADA
  {
    sector: 'Comercio',
    sectorOriginal: 'Comercio Local',
    categoria: 'Sin categoría especificada',
    items: [
      { nombre: 'Funeraria La Inmaculada', sector: 'Servicios y Envíos' },
      'Hielo',
      { nombre: 'Iglesia Cuadrangular Trinitaria', sector: 'Servicios y Envíos' },
      { nombre: 'Iglesia De Dios', sector: 'Servicios y Envíos' },
      { nombre: 'Iglesia Interamericana', sector: 'Servicios y Envíos' },
      {
        nombre: 'Iglesia Pentecostal Unida De Colombia',
        sector: 'Servicios y Envíos',
      },
      { nombre: 'Lavadero Autos La 45', sector: 'Servicios y Envíos' },
      { nombre: 'Legumbres Don Pedro', sector: 'Gastronomía' },
      'Maderas El Bosque',
      { nombre: 'Modistería El Cisne', sector: 'Servicios y Envíos' },
      'Novedades Varias',
      'Pinturas Y Acabados',
      { nombre: 'Puesto De Dulces El Tren', sector: 'Gastronomía' },
      { nombre: 'Reparación De Calzado', sector: 'Servicios y Envíos' },
      'Surtidora Central',
      { nombre: 'Taller De Torno Cisneros', sector: 'Servicios y Envíos' },
      { nombre: 'Tecno Reparaciones', sector: 'Servicios y Envíos' },
      'Tienda El Esfuerzo',
      'Tienda Mi Esperanza',
      { nombre: 'Trámites La Oficina', sector: 'Servicios y Envíos' },
      { nombre: 'Try Logistica', sector: 'Servicios y Envíos' },
      'Ultima Moda',
      'Usados',
      { nombre: 'Uva Curuva', sector: 'Gastronomía' },
      'Variedades Caro',
      'Variedades Cisneros',
      { nombre: 'Venta De Bolis Y Hielo', sector: 'Gastronomía' },
      { nombre: 'Venta De Empanadas Doña Mary', sector: 'Gastronomía' },
      'Venta De Gas Cisneros',
      { nombre: 'Venta De Minutos Y Recargas', sector: 'Servicios y Envíos' },
      { nombre: 'Venta De Pollo Campesino', sector: 'Gastronomía' },
      'Vereda El Silencio Comercio',
      'Vidrios Y Marquetería Central',
    ],
  },
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function inferTags(
  nombre: string,
  categoria: string,
  sector: MacroSector,
): DirectoryTag[] {
  const text = `${nombre} ${categoria}`.toLowerCase();
  const tags = new Set<DirectoryTag>();

  if (
    sector === 'Gastronomía' &&
    (categoria === 'Comidas Rápidas' ||
      categoria === 'Restaurante Tradicional' ||
      categoria === 'Panadería y Repostería' ||
      text.includes('empanadas') ||
      text.includes('fonda') ||
      text.includes('sabor'))
  ) {
    tags.add('#ComidaTípica');
  }

  if (
    sector === 'Hospedaje' ||
    categoria === 'Hosterías, Balnearios, Charcos y Piscinas' ||
    text.includes('hotel') ||
    text.includes('cabaña') ||
    text.includes('hostería')
  ) {
    tags.add('#Hospedaje');
  }

  if (
    categoria === 'Hosterías, Balnearios, Charcos y Piscinas' ||
    text.includes('charco') ||
    text.includes('balneario')
  ) {
    tags.add('#Charcos');
  }

  if (
    categoria === 'Agencias y Guías de Turismo' ||
    text.includes('ferrocarril') ||
    text.includes('locomotora') ||
    text.includes('estación') ||
    text.includes('rieles') ||
    text.includes('tren') ||
    text.includes('riel') ||
    text.includes('entrerrieles')
  ) {
    tags.add('#HistoriaFerrocarril');
  }

  if (
    text.includes('rumbo y riel') ||
    text.includes('nordestour') ||
    text.includes('locomotora') ||
    text.includes('ferrocarril')
  ) {
    tags.add('#VehículosSobreRieles');
  }

  if (
    categoria.includes('Mecánica') ||
    categoria === 'Almacenes de Repuestos' ||
    categoria === 'Montallantas y Vulcanizadoras' ||
    text.includes('moto') ||
    text.includes('taller')
  ) {
    tags.add('#Mecánica');
  }

  if (
    categoria === 'Bancos y Corporaciones' ||
    categoria === 'Corresponsales y Puntos de Pago' ||
    categoria === 'Encomiendas y Mensajería' ||
    text.includes('gana') ||
    text.includes('efecty') ||
    text.includes('servientrega') ||
    text.includes('interrapidisimo') ||
    text.includes('coordinadora')
  ) {
    tags.add('#Corresponsal');
  }

  return Array.from(tags);
}

export function buildRealCisnerosBusinesses(): BusinessRecord[] {
  const result: BusinessRecord[] = [...VERIFIED_DETAILED_BUSINESSES];

  // Índice por nombre normalizado + categoría (o solo nombre) para evitar duplicar los 20 ya detallados
  const existingKeys = new Set<string>(
    VERIFIED_DETAILED_BUSINESSES.map((b) =>
      `${slugify(b.nombre)}::${slugify(b.categoria || '')}`,
    ),
  );
  const existingIds = new Set<string>(
    VERIFIED_DETAILED_BUSINESSES.map((b) => b.id),
  );

  let seq = 1;
  for (const group of REAL_CATEGORY_GROUPS) {
    for (const rawEntry of group.items) {
      const entryObj =
        typeof rawEntry === 'string' ? { nombre: rawEntry } : rawEntry;
      const nombre = entryObj.nombre.trim();
      const dedupeKey = `${slugify(nombre)}::${slugify(group.categoria)}`;
      if (existingKeys.has(dedupeKey)) {
        continue;
      }
      existingKeys.add(dedupeKey);

      const resolvedSector = entryObj.sector ?? group.sector;
      const baseSlug = slugify(nombre) || `local-${seq}`;
      let candidateId = entryObj.id ?? `real-${baseSlug}`;
      if (existingIds.has(candidateId)) {
        candidateId = `real-${baseSlug}-${slugify(group.categoria)}-${seq}`;
      }
      existingIds.add(candidateId);
      seq += 1;

      result.push({
        id: candidateId,
        ownerId: 'owner-andres',
        nombre,
        sector: resolvedSector,
        sectorOriginal: group.sectorOriginal,
        categoria: group.categoria,
        tags: inferTags(nombre, group.categoria, resolvedSector),
        plan: 'vecino',
        planSinAsignar: true,
        aliadoVerificado: true,
        direccion: 'Cisneros, Antioquia',
        telefono: 'Sin WhatsApp',
        mapsUrl: '',
        mapsQuery: `${nombre} Cisneros Antioquia`,
        foto: SECTOR_PHOTOS[resolvedSector],
        descripcion:
          group.categoria === 'Sin categoría especificada'
            ? `Comercio y servicio local en Cisneros, Antioquia.`
            : `${group.categoria} en Cisneros, Antioquia.`,
      });
    }
  }

  return result;
}
