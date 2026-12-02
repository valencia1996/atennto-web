import cocoDesatenntoImg from '../assets/images/coco_stamp_desatennto_1794950949551.jpg';
import cocoPocoImg from '../assets/images/coco_stamp_poco_1794950947131.jpg';
import cocoRegularImg from '../assets/images/coco_stamp_regular_1794950947640.jpg';
import cocoMuyImg from '../assets/images/coco_stamp_muy_1794950946877.jpg';
import cocoSuperImg from '../assets/images/coco_stamp_super_1794950946855.jpg';

export type CocoStampScore = 20 | 40 | 60 | 80 | 100;

export interface CocoStampDefinition {
  score: CocoStampScore;
  starsLabel: string;
  title: string;
  poseNote: string;
  imageSrc: string;
  inkHex: string;
  paperHex: string;
  bgTintClass: string;
  borderClass: string;
  textClass: string;
  badgeClass: string;
}

// Orden progresivo oficial (20% -> 100%) con el retrato oficial de COCO en sello redondo
export const COCO_STAMPS: CocoStampDefinition[] = [
  {
    score: 20,
    starsLabel: '1/5',
    title: 'DES-ATENNTO',
    poseNote: 'Preocupado',
    imageSrc: cocoDesatenntoImg,
    inkHex: '#6B1724',
    paperHex: '#FAF6F0',
    bgTintClass: 'bg-[#FAF6F0]',
    borderClass: 'border-[#6B1724]',
    textClass: 'text-[#6B1724]',
    badgeClass: 'bg-[#6B1724] text-white',
  },
  {
    score: 40,
    starsLabel: '2/5',
    title: 'Poco ATENNTO',
    poseNote: 'Dudoso',
    imageSrc: cocoPocoImg,
    inkHex: '#DF4A0B',
    paperHex: '#FAF6F0',
    bgTintClass: 'bg-[#FAF6F0]',
    borderClass: 'border-[#DF4A0B]',
    textClass: 'text-[#DF4A0B]',
    badgeClass: 'bg-[#DF4A0B] text-white',
  },
  {
    score: 60,
    starsLabel: '3/5',
    title: 'ATENNTO Regular',
    poseNote: 'Con lupa',
    imageSrc: cocoRegularImg,
    inkHex: '#B87A14',
    paperHex: '#FAF6F0',
    bgTintClass: 'bg-[#FAF6F0]',
    borderClass: 'border-[#B87A14]',
    textClass: 'text-[#B87A14]',
    badgeClass: 'bg-[#B87A14] text-white',
  },
  {
    score: 80,
    starsLabel: '4/5',
    title: 'Muy ATENNTO',
    poseNote: 'Guiño cordial',
    imageSrc: cocoMuyImg,
    inkHex: '#5CA810',
    paperHex: '#FAF6F0',
    bgTintClass: 'bg-[#FAF6F0]',
    borderClass: 'border-[#5CA810]',
    textClass: 'text-[#5CA810]',
    badgeClass: 'bg-[#5CA810] text-white',
  },
  {
    score: 100,
    starsLabel: '5/5',
    title: 'Súper ATENNTO',
    poseNote: 'Pulgar arriba',
    imageSrc: cocoSuperImg,
    inkHex: '#0C3CE0',
    paperHex: '#FAF6F0',
    bgTintClass: 'bg-[#FAF6F0]',
    borderClass: 'border-[#0C3CE0]',
    textClass: 'text-[#0C3CE0]',
    badgeClass: 'bg-[#0C3CE0] text-white',
  },
];

export function getStampByScore(score: CocoStampScore): CocoStampDefinition {
  return COCO_STAMPS.find((s) => s.score === score) ?? COCO_STAMPS[4];
}

export function getStampForAverage(avg: number): CocoStampDefinition {
  if (avg >= 90) return getStampByScore(100);
  if (avg >= 75) return getStampByScore(80);
  if (avg >= 55) return getStampByScore(60);
  if (avg >= 35) return getStampByScore(40);
  return getStampByScore(20);
}
