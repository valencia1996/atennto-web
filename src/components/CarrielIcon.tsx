import { useId } from 'react';

export function CarrielIcon({
  className = 'w-8 h-8',
  variant = 'color',
}: {
  className?: string;
  variant?: 'color' | 'mono';
}) {
  const rawClipId = useId();
  const clipId = `carriel-cowhide-${rawClipId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  if (variant === 'mono') {
    return (
      <svg
        viewBox="0 0 64 58"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        {/* Manija trasera tipo carrito */}
        <path
          d="M8 14L14 14L16 25"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9 12.5H27"
          stroke="currentColor"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        {/* Correa arqueada superior */}
        <path
          d="M21 21C22 10 30 5 39 7C47 8.8 50 15 48 23"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Cuerpo 3/4 con fuelles laterales */}
        <path
          d="M14 24C10 27 9 35 12 42C14 46 21 47 28 47H45C51 47 55 41 54 33C53 26 48 22 41 21H22C17.5 21 15.5 22.5 14 24Z"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Líneas de fuelles */}
        <path
          d="M18 24C15 29 15 38 19 44M22.5 24C20 30 20 38 24 45"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Tapa y correa central */}
        <path
          d="M23 23H49C51 31 48 39 39 41C31 42 25 38 23 30V23Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <rect
          x="33.5"
          y="31"
          width="5.5"
          height="13"
          rx="2.5"
          fill="currentColor"
        />
        {/* Chasis y rueditas */}
        <path
          d="M15 47H50"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="17" cy="52" r="3.4" fill="currentColor" />
        <circle cx="30" cy="52.5" r="3.4" fill="currentColor" />
        <circle cx="46" cy="52" r="3.4" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 120 108"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Sombra suave en piso */}
      <ellipse cx="58" cy="100" rx="44" ry="4.5" fill="#1E293B" fillOpacity="0.14" />

      {/* Manija trasera metálica y barra de empuje café */}
      <path
        d="M13 28L23 33L25 76"
        stroke="#2C1810"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13 28L23 33L25 76"
        stroke="#B8C0C8"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M49 23L55 26"
        stroke="#2C1810"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M49 23L55 26"
        stroke="#B8C0C8"
        strokeWidth="3.6"
        strokeLinecap="round"
      />

      {/* Empuñadura trasera de madera/cuero */}
      <path
        d="M11 26.5L51 22"
        stroke="#2C1810"
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <path
        d="M11 26.5L51 22"
        stroke="#8C4B24"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="10.5" cy="26.5" r="2.2" fill="#C47C4A" />

      {/* Rueda trasera derecha (profundidad) */}
      <circle cx="66" cy="91" r="6" fill="#3B2014" stroke="#2C1810" strokeWidth="2.2" />

      {/* Rueditas delanteras con horquilla metálica */}
      {[
        { cx: 29, cy: 91 },
        { cx: 54, cy: 94.5 },
        { cx: 88, cy: 92 },
      ].map((w, idx) => (
        <g key={idx}>
          <path
            d={`M${w.cx - 3.5} ${w.cy - 9}H${w.cx + 3.5}L${w.cx + 2.5} ${w.cy}H${w.cx - 2.5}Z`}
            fill="#C7CFD6"
            stroke="#2C1810"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle
            cx={w.cx}
            cy={w.cy}
            r="6.2"
            fill="#7D4322"
            stroke="#2C1810"
            strokeWidth="2.4"
          />
          <circle cx={w.cx} cy={w.cy} r="2.1" fill="#D5DEE6" />
        </g>
      ))}

      {/* Chasis metálico inferior */}
      <path
        d="M23 76C23 81 26 83 32 83H89C94 83 96 80 96 76"
        stroke="#2C1810"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M23 76C23 81 26 83 32 83H89C94 83 96 80 96 76"
        stroke="#CBD3DA"
        strokeWidth="3.6"
        strokeLinecap="round"
      />

      {/* Base del cuerpo y fuelles laterales en acordeón amarillo/café */}
      <path
        d="M22 39C14 45 12 58 17 70C21 78 30 82 44 82H76C94 82 103 70 102 54C101 40 92 31 76 30H42C30 30 25 35 22 39Z"
        fill="#E5AE32"
        stroke="#2C1810"
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Costillas curvas de los fuelles del carriel */}
      <path
        d="M24 38C17 47 17 65 25 76"
        stroke="#432312"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M30 36C23 47 23 67 32 79"
        stroke="#432312"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M36 35C29 47 30 68 39 80"
        stroke="#432312"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M42 35C36 47 37 68 46 81"
        stroke="#432312"
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Borde exterior de cuero café de la tapa */}
      <path
        d="M44 29H87C97 30 102 42 101 57C100 72 90 81 74 81C58 81 47 71 45 55L44 29Z"
        fill="#9B562B"
        stroke="#2C1810"
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Cuerpo interno de la tapa en piel de vaca crema con manchas negras */}
      <clipPath id={clipId}>
        <path d="M47 32H86C94 33 98 44 97 57C96 69 87 77 74 77C61 77 51 68 49 54L47 32Z" />
      </clipPath>

      <g clipPath={`url(#${clipId})`}>
        {/* Fondo piel crema */}
        <rect x="46" y="31" width="54" height="48" fill="#FAF4E8" />

        {/* Manchas orgánicas negras estilo cuero de res */}
        <path
          d="M52 46C55 44 59 46 60 50C61 54 57 57 53 56C49 55 49 49 52 46Z"
          fill="#221E1F"
        />
        <path
          d="M64 47C68 44 74 47 73 53C72 58 66 59 63 55C60 52 61 49 64 47Z"
          fill="#221E1F"
        />
        <path
          d="M84 46C89 45 95 49 94 55C93 60 86 60 83 56C80 52 81 48 84 46Z"
          fill="#221E1F"
        />
        <path
          d="M56 63C61 61 65 66 64 71C63 76 57 77 54 73C51 69 52 64 56 63Z"
          fill="#221E1F"
        />
        <path
          d="M82 63C87 61 93 65 92 71C90 76 83 76 80 72C77 68 78 65 82 63Z"
          fill="#221E1F"
        />
        <circle cx="71" cy="65" r="3.5" fill="#221E1F" />

        {/* Franja superior negra tradicional */}
        <path d="M46 31H99V45L74 46.5L46 44V31Z" fill="#231F20" />

        {/* Festón dorado ondulado y cinta roja bordada */}
        <path
          d="M47 41.5Q52 38.5 57 41.5T67 41.5T77 41.5T87 41.5T97 41.5"
          stroke="#E4A832"
          strokeWidth="2.4"
          fill="none"
        />
        <path
          d="M47 44.5H98"
          stroke="#D7382E"
          strokeWidth="3.6"
        />
        <path
          d="M47 47.5H98"
          stroke="#E4A832"
          strokeWidth="1.4"
        />
        <path
          d="M48 34.5H96"
          stroke="#D7B284"
          strokeWidth="1"
          strokeDasharray="2.5 2.2"
        />
      </g>

      {/* Contorno interno nítido de la tapa */}
      <path
        d="M47 32H86C94 33 98 44 97 57C96 69 87 77 74 77C61 77 51 68 49 54L47 32Z"
        stroke="#2C1810"
        strokeWidth="2.2"
        fill="none"
      />

      {/* Correa central de cuero café con pasador y punta */}
      <path
        d="M72 56C72 52 75 49 78 49C81 49 84 52 84 56V78L78 88L72 78V56Z"
        fill="#A45B2D"
        stroke="#2C1810"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Pespuntes internos de la correa */}
      <path
        d="M75 54V77L78 83L81 77V54"
        stroke="#E9C396"
        strokeWidth="1"
        strokeDasharray="2 2"
        fill="none"
      />
      {/* Pasador horizontal */}
      <rect
        x="69.5"
        y="65.5"
        width="17"
        height="5.6"
        rx="2"
        fill="#8E4B23"
        stroke="#2C1810"
        strokeWidth="2.2"
      />
      <circle cx="78" cy="76.5" r="1.2" fill="#2C1810" />
      <circle cx="78" cy="80.5" r="1.2" fill="#2C1810" />

      {/* Correa arqueada de hombro en cuero pespuntado */}
      <path
        d="M41 33C42 15 55 6 70 8C83 9.5 91 19 89 31"
        stroke="#2C1810"
        strokeWidth="10.5"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M41 33C42 15 55 6 70 8C83 9.5 91 19 89 31"
        stroke="#9B562B"
        strokeWidth="6.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M41 33C42 15 55 6 70 8C83 9.5 91 19 89 31"
        stroke="#E9C396"
        strokeWidth="1.2"
        strokeDasharray="2.8 2.4"
        strokeLinecap="round"
        fill="none"
      />

      {/* Hebilla/argolla lateral izquierda */}
      <circle
        cx="41"
        cy="34"
        r="3.8"
        fill="#B6BFC8"
        stroke="#2C1810"
        strokeWidth="2.2"
      />
      <circle cx="41" cy="34" r="1.4" fill="#63402A" />
    </svg>
  );
}
