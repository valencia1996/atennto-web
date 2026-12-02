import { useId } from 'react';
import {
  COCO_STAMPS,
  getStampByScore,
  getStampForAverage,
  type CocoStampDefinition,
  type CocoStampScore,
} from '../data/cocoStamps';
import type { BusinessRating } from '../data/directory';

export interface AttentionStats {
  averagePct: number | null;
  count: number;
  stamp: CocoStampDefinition | null;
}

export function getBusinessAttentionStats(
  businessId: string,
  ratings: BusinessRating[],
): AttentionStats {
  const list = ratings.filter(
    (r) => r.businessId === businessId && !r.hiddenByAdmin,
  );
  if (list.length === 0) {
    return { averagePct: null, count: 0, stamp: null };
  }
  const sum = list.reduce((acc, r) => acc + r.score, 0);
  const avg = Math.round(sum / list.length);
  return {
    averagePct: avg,
    count: list.length,
    stamp: getStampForAverage(avg),
  };
}

// Puntos orgánicos de desgaste sobre los aros exteriores del sello circular
const ROUND_RUBBER_WEAR_DOTS: Array<[number, number, number, number]> = [
  [38, 22, 1.8, 0.7],
  [142, 24, 1.6, 0.65],
  [164, 62, 1.9, 0.7],
  [15, 76, 1.7, 0.7],
  [20, 128, 1.8, 0.65],
  [158, 132, 1.6, 0.7],
  [58, 165, 1.7, 0.65],
  [124, 164, 1.8, 0.7],
  [90, 9, 1.5, 0.6],
  [90, 171, 1.5, 0.6],
  [26, 48, 1.4, 0.55],
  [154, 46, 1.4, 0.55],
];

const COCO_BRAND_FONT_STACK = '"Rye", "Fraunces", Georgia, serif';

export function CocoRubberStamp({
  score,
  displayPct,
  selected = false,
  interactive = false,
  size = 'md',
  onSelect,
}: {
  score: CocoStampScore;
  displayPct?: number;
  selected?: boolean;
  interactive?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onSelect?: (score: CocoStampScore) => void;
}) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const inkFilterId = `coco-round-ink-${safeId}`;
  const wearMaskId = `coco-round-wear-${safeId}`;
  const portraitClipId = `coco-portrait-clip-${safeId}`;
  const topArcId = `coco-top-arc-${safeId}`;

  const stamp = getStampByScore(score);
  const shownPct = displayPct ?? stamp.score;

  const svgSizeClass =
    size === 'sm'
      ? 'w-16 h-16'
      : size === 'lg'
        ? 'w-40 h-40'
        : 'w-32 h-32';

  // Encuadre centrado del rostro oficial de COCO dentro del medallón circular superior
  const portraitBox =
    score === 20
      ? { x: 40, y: 31, width: 100, height: 100 }
      : score === 40
        ? { x: 38, y: 31, width: 104, height: 104 }
        : score === 60
          ? { x: 41, y: 31, width: 98, height: 98 }
          : score === 80
            ? { x: 42, y: 32, width: 96, height: 96 }
            : { x: 40, y: 31, width: 100, height: 100 };

  const roundSealSvg = (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 transition-all duration-150 ${
        interactive
          ? selected
            ? `p-1.5 border-2 ${stamp.borderClass} bg-[#FAF6F0] shadow-md ring-2 ring-offset-2 ring-slate-200`
            : 'p-1.5 border border-slate-200 bg-white group-hover:border-slate-300 group-hover:bg-[#FAF6F0]/70 group-hover:shadow-sm'
          : ''
      }`}
    >
      <svg
        viewBox="0 0 180 180"
        className={`${svgSizeClass} rounded-full shrink-0 transition-transform duration-150 ${
          selected
            ? '-rotate-6 scale-105'
            : interactive
              ? 'group-hover:-rotate-6 group-hover:scale-105'
              : '-rotate-3'
        }`}
        aria-hidden="true"
      >
        <defs>
          <filter
            id={inkFilterId}
            x="-6%"
            y="-6%"
            width="112%"
            height="112%"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.2"
              numOctaves="2"
              seed={stamp.score}
              result="grain"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="grain"
              scale="1.05"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <mask id={wearMaskId}>
            <rect x="0" y="0" width="180" height="180" fill="white" />
            {ROUND_RUBBER_WEAR_DOTS.map(([cx, cy, r, op], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={r}
                fill="black"
                opacity={op}
              />
            ))}
          </mask>

          <clipPath id={portraitClipId}>
            <circle cx="90" cy="80" r="46" />
          </clipPath>

          {/* Arco superior (izq -> der) para leyenda circular superior */}
          <path
            id={topArcId}
            d="M 26 90 A 64 64 0 0 1 154 90"
            fill="none"
          />
        </defs>

        {/* Base circular de papel crema */}
        <circle cx="90" cy="90" r="87" fill={stamp.paperHex} />

        {/* Medallón circular con el retrato oficial de COCO */}
        <g clipPath={`url(#${portraitClipId})`}>
          <circle cx="90" cy="80" r="46" fill="#ffffff" />
          <image
            href={stamp.imageSrc}
            x={portraitBox.x}
            y={portraitBox.y}
            width={portraitBox.width}
            height={portraitBox.height}
            preserveAspectRatio="xMidYMin slice"
          />
          <circle
            cx="90"
            cy="80"
            r="46"
            fill="none"
            stroke={stamp.inkHex}
            strokeWidth="3.5"
            opacity="0.22"
          />
        </g>

        {/* Aros circulares, leyenda curva, marca tipográfica COCO y porcentaje */}
        <g
          filter={`url(#${inkFilterId})`}
          mask={`url(#${wearMaskId})`}
          opacity="0.96"
        >
          {/* Halo sutil de presión de tampón */}
          <circle
            cx="90"
            cy="90"
            r="85.5"
            fill="none"
            stroke={stamp.inkHex}
            strokeWidth="1.2"
            strokeDasharray="10 5 18 4"
            opacity="0.35"
          />

          {/* Aro exterior circular grueso */}
          <circle
            cx="90"
            cy="90"
            r="82.5"
            fill="none"
            stroke={stamp.inkHex}
            strokeWidth="4.4"
            strokeDasharray="48 1.5 34 1.2 58 1.4"
          />

          {/* Aro interior punteado clásico de sello */}
          <circle
            cx="90"
            cy="90"
            r="76.5"
            fill="none"
            stroke={stamp.inkHex}
            strokeWidth="1.2"
            strokeDasharray="3 3"
            opacity="0.65"
          />

          {/* Marco circular del medallón de COCO */}
          <circle
            cx="90"
            cy="80"
            r="47"
            fill="none"
            stroke={stamp.inkHex}
            strokeWidth="2.6"
            strokeDasharray="36 1.2 26 1.1"
          />

          {/* Estrellas laterales */}
          <text
            x="23"
            y="93.5"
            textAnchor="middle"
            fill={stamp.inkHex}
            fontSize="10.5"
            fontWeight="900"
          >
            ★
          </text>
          <text
            x="157"
            y="93.5"
            textAnchor="middle"
            fill={stamp.inkHex}
            fontSize="10.5"
            fontWeight="900"
          >
            ★
          </text>

          {/* Leyenda circular superior */}
          <text
            fill={stamp.inkHex}
            fontSize="11"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="1.6"
          >
            <textPath
              href={`#${topArcId}`}
              startOffset="50%"
              textAnchor="middle"
            >
              ATENNTO · CISNEROS
            </textPath>
          </text>

          {/* Listón principal con el nombre COCO en tipografía display estilo marca Coco */}
          <rect
            x="40"
            y="112"
            width="100"
            height="26"
            rx="13"
            fill={stamp.inkHex}
            stroke={stamp.paperHex}
            strokeWidth="2.2"
          />
          <text
            x="90"
            y="130.5"
            textAnchor="middle"
            fill={stamp.paperHex}
            fontSize="17"
            fontFamily={COCO_BRAND_FONT_STACK}
            letterSpacing="2"
          >
            COCO
          </text>

          {/* Puntos ornamentales flanqueando el porcentaje inferior */}
          <circle cx="56" cy="153" r="2.2" fill={stamp.inkHex} opacity="0.8" />
          <circle cx="124" cy="153" r="2.2" fill={stamp.inkHex} opacity="0.8" />

          {/* Porcentaje limpio y altamente legible */}
          <text
            x="90"
            y="158.5"
            textAnchor="middle"
            fill={stamp.inkHex}
            fontSize="16.5"
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="-0.4"
          >
            {shownPct}%
          </text>
        </g>
      </svg>
    </span>
  );

  const content = (
    <div className="flex flex-col items-center text-center gap-1.5">
      {roundSealSvg}
      {size !== 'sm' && (
        <div className="space-y-0.5 max-w-[126px]">
          <p className={`text-xs font-extrabold leading-tight ${stamp.textClass}`}>
            {stamp.title}
          </p>
          <p className="text-[10px] font-mono text-slate-500 tabular-nums">
            {stamp.starsLabel} · {stamp.poseNote}
          </p>
        </div>
      )}
    </div>
  );

  if (interactive && onSelect) {
    return (
      <button
        type="button"
        onClick={() => onSelect(stamp.score)}
        aria-pressed={selected}
        aria-label={`Estampar ${stamp.score}% ${stamp.title} (${stamp.starsLabel})`}
        className="group flex flex-col items-center justify-start p-1.5 rounded-full sm:rounded-2xl transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3557]"
      >
        {content}
      </button>
    );
  }

  return content;
}

export function CocoStampSelector({
  selectedScore,
  onSelect,
}: {
  selectedScore: CocoStampScore | null;
  onSelect: (score: CocoStampScore) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 items-start justify-items-center">
      {COCO_STAMPS.map((stamp) => (
        <CocoRubberStamp
          key={stamp.score}
          score={stamp.score}
          selected={selectedScore === stamp.score}
          interactive
          size="md"
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
