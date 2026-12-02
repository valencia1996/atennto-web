import cocoIglesiaImg from '../assets/images/coco_cisneros_iglesia_1794942001175.jpg';
import cocoAmableImg from '../assets/images/coco_amable_1794941954869.jpg';
import cocoEscuchandoImg from '../assets/images/coco_escuchando_1794941956192.jpg';
import cocoCelebrandoImg from '../assets/images/coco_celebrando_1794942014819.jpg';
import cocoGastronomiaImg from '../assets/images/coco_gastronomia_1794941956944.jpg';
import cocoConfundidoImg from '../assets/images/coco_confundido_1794941957582.jpg';

export type CocoMood =
  | 'amable'
  | 'escuchando'
  | 'celebrando'
  | 'gastronomia'
  | 'confundido';

export const COCO_CISNEROS_SCENE = {
  src: cocoIglesiaImg,
  alt: 'COCO, el avatar oficial de ATENNTO, frente a la iglesia tradicional y las montañas de Cisneros, Antioquia',
};

export const COCO_AVATARS: Record<
  CocoMood,
  { src: string; label: string; alt: string }
> = {
  amable: {
    src: cocoAmableImg,
    label: 'Listo para ayudarte',
    alt: 'COCO sonriendo amablemente con su camisa azul y ruana blanca',
  },
  escuchando: {
    src: cocoEscuchandoImg,
    label: 'Escuchando con atención',
    alt: 'COCO con la mano en el oído escuchando tu consulta',
  },
  celebrando: {
    src: cocoCelebrandoImg,
    label: 'Celebrando buenas noticias',
    alt: 'COCO celebrando con entusiasmo y alegría',
  },
  gastronomia: {
    src: cocoGastronomiaImg,
    label: 'Recomendación gastronómica',
    alt: 'COCO presentando una bandeja paisa tradicional',
  },
  confundido: {
    src: cocoConfundidoImg,
    label: 'Revisando detalles',
    alt: 'COCO con expresión pensativa y curiosa',
  },
};

export function normalizeCocoMood(raw: unknown): CocoMood {
  if (
    raw === 'amable' ||
    raw === 'escuchando' ||
    raw === 'celebrando' ||
    raw === 'gastronomia' ||
    raw === 'confundido'
  ) {
    return raw;
  }
  return 'amable';
}
