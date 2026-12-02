interface AtenntoLogoProps {
  className?: string;
}

export function AtenntoLogo({ className = 'h-8 w-auto' }: AtenntoLogoProps) {
  return (
    <svg
      viewBox="0 0 560 116"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="ATENNTO"
      className={className}
    >
      {/* Sky-blue semicircular tunnel arch above the tracks */}
      <path
        d="M 274 52 A 29 29 0 0 1 332 52"
        stroke="#6CA6E8"
        strokeWidth="13"
        strokeLinecap="round"
      />

      {/* Left Vinotinto letters: A T E */}
      {/* A */}
      <path
        d="M 20 96 L 46 36 L 72 96 M 30 76 L 62 76"
        stroke="#6B1724"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* T */}
      <path
        d="M 88 36 L 140 36 M 114 36 L 114 96"
        stroke="#6B1724"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* E */}
      <path
        d="M 202 36 L 158 36 L 158 96 L 202 96 M 158 66 L 195 66"
        stroke="#6B1724"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Center Verde Bosque letters: N and mirrored И framing the railway tracks */}
      {/* N */}
      <path
        d="M 224 96 L 224 36 L 272 96 L 272 44"
        stroke="#1B4332"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Mirrored N (И) */}
      <path
        d="M 334 44 L 334 96 L 382 36 L 382 96"
        stroke="#1B4332"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Perspective Vinotinto railway tracks rising into the tunnel arch */}
      <path
        d="M 281 102 L 297 48 M 325 102 L 309 48"
        stroke="#6B1724"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      {/* Railway sleepers / ties */}
      <path
        d="M 283 96 L 323 96 M 286 85 L 320 85 M 289 75 L 317 75 M 292 66 L 314 66 M 294 58 L 312 58"
        stroke="#6B1724"
        strokeWidth="3.8"
        strokeLinecap="round"
      />

      {/* Right Vinotinto letters: T O */}
      {/* T */}
      <path
        d="M 404 36 L 456 36 M 430 36 L 430 96"
        stroke="#6B1724"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* O */}
      <ellipse
        cx="504"
        cy="66"
        rx="30"
        ry="30"
        stroke="#6B1724"
        strokeWidth="15"
      />
    </svg>
  );
}
