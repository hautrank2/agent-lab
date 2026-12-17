import { useId } from "react";

import { cn } from "~/lib/utils";

/*
 * Đồ trang trí Noel của màn đăng nhập, vẽ bằng SVG thuần (không tải ảnh ngoài).
 * Màu lấy từ token `--xmas-*` trong `~/styles/christmas.css`, nên phải nằm trong
 * phần tử có class `studio-xmas`.
 */

type DecorProps = {
  className?: string;
};

/** Toạ độ đỉnh ngôi sao 5 cánh tâm (cx, cy). */
const starPoints = (cx: number, cy: number, outer: number, inner: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    return `${cx + radius * Math.cos(angle)},${cy + radius * Math.sin(angle)}`;
  }).join(" ");

const bulbColors = [
  "var(--xmas-gold)",
  "var(--xmas-red)",
  "var(--primary)",
  "var(--xmas-gold)",
  "var(--xmas-pine-light)",
];

const needleColors = [
  "var(--xmas-pine-dark)",
  "var(--xmas-pine)",
  "var(--xmas-pine-light)",
];

const hangingData = [
  { x: 96, length: 52, kind: "star" },
  { x: 290, length: 34, kind: "ball" },
  { x: 492, length: 58, kind: "star" },
  { x: 690, length: 36, kind: "ball" },
  { x: 890, length: 54, kind: "star" },
] as const;

/** Dây kim tuyến lá thông kèm bóng đèn nhấp nháy, sao và quả châu treo. */
export const ChristmasGarland = ({ className }: DecorProps) => (
  <svg
    viewBox="0 0 1000 110"
    aria-hidden="true"
    className={cn("studio-xmas-garland pointer-events-none", className)}
  >
    {hangingData.map(({ x, length, kind }, i) => (
      <g
        key={x}
        className="studio-xmas-sway"
        style={{ animationDelay: `${i * -0.7}s` }}
      >
        <line
          x1={x}
          y1={16}
          x2={x}
          y2={16 + length}
          stroke="var(--xmas-snow-edge)"
          strokeWidth={1.2}
        />
        {kind === "star" ? (
          <polygon
            points={starPoints(x, 28 + length, 11, 4.6)}
            fill="var(--xmas-gold)"
          />
        ) : (
          <g>
            <rect
              x={x - 3}
              y={13 + length}
              width={6}
              height={5}
              rx={1}
              fill="var(--xmas-gold)"
            />
            <circle cx={x} cy={26 + length} r={9} fill="var(--xmas-red)" />
            <circle
              cx={x - 3}
              cy={23 + length}
              r={2.4}
              fill="var(--xmas-snow)"
              opacity={0.6}
            />
          </g>
        )}
      </g>
    ))}

    {Array.from({ length: 112 }, (_, i) => {
      const x = i * 9;
      return (
        <g key={x} stroke={needleColors[i % 3]} strokeLinecap="round">
          {[-60, -25, 10, 45, 80].map((angle, j) => {
            const rad = ((angle + ((i * 37 + j * 11) % 30)) * Math.PI) / 180;
            const length = 9 + ((i + j) % 4);
            return (
              <line
                key={angle}
                x1={x}
                y1={16}
                x2={x + Math.cos(rad) * length}
                y2={16 + Math.sin(rad) * length}
                strokeWidth={2}
              />
            );
          })}
        </g>
      );
    })}

    {Array.from({ length: 25 }, (_, i) => {
      const x = 22 + i * 40;
      return (
        <g key={x}>
          <rect
            x={x - 2}
            y={21}
            width={4}
            height={3}
            rx={1}
            fill="var(--xmas-pine-dark)"
          />
          <circle
            cx={x}
            cy={28}
            r={4.2}
            fill={bulbColors[i % bulbColors.length]}
            className="studio-xmas-twinkle"
            style={{ animationDelay: `${(i % 5) * 0.35}s` }}
          />
        </g>
      );
    })}
  </svg>
);

/** Giọt tuyết tròn rủ xuống từ mép dưới lớp tuyết: [tâm x, độ sâu, nửa bề rộng]. */
const dripsData: [number, number, number][] = [
  [26, 24, 7],
  [74, 29, 9],
  [131, 22, 6],
  [178, 32, 10],
  [236, 25, 7],
  [289, 30, 9],
  [338, 23, 6],
  [377, 27, 8],
];

/** Mép trên gồ ghề như tuyết đọng thật, mép dưới có các giọt tuyết rủ xuống. */
const snowCapPath = (() => {
  const base = 17;
  let bottom = "";
  // Đi ngược từ phải sang trái dọc mép dưới, chèn từng giọt.
  for (const [x, depth, half] of [...dripsData].reverse()) {
    bottom +=
      ` L${x + half + 4} ${base}` +
      ` C${x + half} ${base} ${x + half} ${depth} ${x} ${depth}` +
      ` C${x - half} ${depth} ${x - half} ${base} ${x - half - 4} ${base}`;
  }
  return (
    "M1 15 C1 7 7 5 14 5 C30 1 46 6 64 4 C84 1 100 6 122 4 " +
    "C146 0 164 6 190 4 C214 1 232 6 256 3 C280 0 298 6 322 4 " +
    "C344 1 362 6 382 4 C394 4 399 8 399 15 L399 16 C399 18 396 18 392 17" +
    bottom +
    " L8 17 C3 17 1 16 1 15 Z"
  );
})();

const sparklesData: [number, number][] = [
  [40, 6], [118, 7], [205, 6], [270, 8], [352, 6],
];

/** Lớp tuyết phủ trên mép trên của một card. */
export const SnowCap = ({ className }: DecorProps) => {
  const id = useId();

  return (
    <svg
      viewBox="0 0 400 34"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn(
        "studio-xmas-snowcap pointer-events-none h-8 w-full drop-shadow-[0_3px_3px_var(--xmas-snow-shadow)]",
        className,
      )}
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--xmas-snow)" />
          <stop offset="0.45" stopColor="var(--xmas-snow)" />
          <stop offset="1" stopColor="var(--xmas-snow-shade)" />
        </linearGradient>
      </defs>
      <path d={snowCapPath} fill={`url(#${id}-body)`} />
      {/* Ánh sáng trên đỉnh lớp tuyết. */}
      <path
        d="M14 6 C30 2 46 7 64 5 C84 2 100 7 122 5 C146 1 164 7 190 5 C214 2 232 7 256 4 C280 1 298 7 322 5 C344 2 362 7 382 5"
        fill="none"
        stroke="var(--xmas-snow)"
        strokeWidth={1.4}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {sparklesData.map(([cx, cy], i) => (
        <circle
          key={cx}
          cx={cx}
          cy={cy}
          r={1}
          fill="var(--xmas-sparkle)"
          className="studio-xmas-twinkle"
          style={{ animationDelay: `${i * 0.5}s` }}
        />
      ))}
    </svg>
  );
};

/** Ụ tuyết dưới chân màn hình: hai lớp gò, lớp sau nhạt hơn. */
export const SnowDrift = ({ className }: DecorProps) => {
  const id = useId();

  return (
    <svg
      viewBox="0 0 1600 160"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("studio-xmas-drift pointer-events-none", className)}
    >
      <defs>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--xmas-snow)" />
          <stop offset="1" stopColor="var(--xmas-snow-shade)" />
        </linearGradient>
      </defs>
      <path
        d="M0 92 C120 60 240 70 360 84 C500 100 600 52 760 58 C900 64 980 96 1120 88 C1260 80 1360 46 1480 56 C1540 61 1580 70 1600 74 L1600 160 L0 160 Z"
        fill="var(--xmas-snow-shade)"
        opacity={0.55}
      />
      <path
        d="M0 122 C140 98 260 104 400 114 C560 126 660 92 820 96 C980 100 1080 126 1220 118 C1360 110 1480 92 1600 100 L1600 160 L0 160 Z"
        fill={`url(#${id}-front)`}
      />
      <path
        d="M0 122 C140 98 260 104 400 114 C560 126 660 92 820 96 C980 100 1080 126 1220 118 C1360 110 1480 92 1600 100"
        fill="none"
        stroke="var(--xmas-snow)"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};

/** Ông già Noel ló lên từ mép card đăng nhập. */
export const SantaPeek = ({ className }: DecorProps) => (
  <svg
    viewBox="0 0 120 112"
    aria-hidden="true"
    className={cn("studio-xmas-santa pointer-events-none", className)}
  >
    {/* Mũ */}
    <path
      d="M22 56 C24 30 44 12 70 12 C84 12 96 18 104 30 L92 38 C86 30 80 28 76 30 C88 38 96 48 98 56 Z"
      fill="var(--xmas-red)"
    />
    <path
      d="M70 12 C84 12 96 18 104 30 L96 35 C90 26 82 22 74 22 Z"
      fill="var(--xmas-red-dark)"
      opacity={0.5}
    />
    <circle cx={104} cy={32} r={8} fill="var(--xmas-snow)" />
    {/* Mặt */}
    <circle cx={60} cy={70} r={23} fill="var(--xmas-skin)" />
    <circle cx={46} cy={74} r={5} fill="var(--xmas-cheek)" opacity={0.7} />
    <circle cx={74} cy={74} r={5} fill="var(--xmas-cheek)" opacity={0.7} />
    <path
      d="M48 66 q4 -4 8 0 M64 66 q4 -4 8 0"
      fill="none"
      stroke="var(--xmas-ink)"
      strokeWidth={2.4}
      strokeLinecap="round"
    />
    {/* Râu */}
    <path
      d="M34 74 C34 96 46 108 60 108 C74 108 86 96 86 74 C80 84 72 86 66 82 C62 86 58 86 54 82 C48 86 40 84 34 74 Z"
      fill="var(--xmas-snow)"
      stroke="var(--xmas-snow-edge)"
      strokeWidth={0.8}
    />
    <path
      d="M46 80 C52 74 58 76 60 79 C62 76 68 74 74 80 C68 84 63 83 60 81 C57 83 52 84 46 80 Z"
      fill="var(--xmas-snow)"
      stroke="var(--xmas-snow-edge)"
      strokeWidth={0.8}
    />
    <circle cx={60} cy={74} r={4.5} fill="var(--xmas-cheek)" />
    {/* Vành mũ */}
    <rect
      x={18}
      y={48}
      width={84}
      height={14}
      rx={7}
      fill="var(--xmas-snow)"
      stroke="var(--xmas-snow-edge)"
      strokeWidth={0.8}
    />
  </svg>
);

/** Cành thông nhỏ kèm hai quả châu ở góc card. */
export const PineSprig = ({ className }: DecorProps) => (
  <svg
    viewBox="0 0 120 64"
    aria-hidden="true"
    className={cn("studio-xmas-sprig pointer-events-none", className)}
  >
    <path
      d="M6 50 C40 40 70 30 112 10"
      fill="none"
      stroke="var(--xmas-pine-dark)"
      strokeWidth={2}
    />
    {Array.from({ length: 16 }, (_, i) => {
      const t = i / 15;
      const x = 6 + t * 106;
      const y = 50 - t * 40;
      const side = i % 2 === 0 ? -1 : 1;
      return (
        <line
          key={i}
          x1={x}
          y1={y}
          x2={x + 7}
          y2={y + side * 11}
          stroke={needleColors[i % 3]}
          strokeWidth={2}
          strokeLinecap="round"
        />
      );
    })}
    <circle cx={44} cy={52} r={7} fill="var(--xmas-red)" />
    <circle cx={60} cy={46} r={5.5} fill="var(--xmas-gold)" />
    <circle cx={42} cy={49.5} r={2} fill="var(--xmas-snow)" opacity={0.6} />
  </svg>
);

/** Cây thông có sao, dây đèn và quả châu. */
export const ChristmasTree = ({ className }: DecorProps) => (
  <svg
    viewBox="0 0 160 210"
    aria-hidden="true"
    className={cn("studio-xmas-tree pointer-events-none", className)}
  >
    <rect x={70} y={170} width={20} height={26} rx={3} fill="var(--xmas-red-dark)" />
    <polygon points="80,26 40,84 120,84" fill="var(--xmas-pine-light)" />
    <polygon points="80,54 28,128 132,128" fill="var(--xmas-pine)" />
    <polygon points="80,92 14,176 146,176" fill="var(--xmas-pine-dark)" />
    {/* Tuyết trên các tầng */}
    <path
      d="M40 84 Q60 78 80 84 Q100 78 120 84"
      fill="none"
      stroke="var(--xmas-snow)"
      strokeWidth={4}
      strokeLinecap="round"
    />
    <path
      d="M28 128 Q54 120 80 128 Q106 120 132 128"
      fill="none"
      stroke="var(--xmas-snow)"
      strokeWidth={4}
      strokeLinecap="round"
    />
    <path
      d="M14 176 Q47 167 80 176 Q113 167 146 176"
      fill="none"
      stroke="var(--xmas-snow)"
      strokeWidth={4}
      strokeLinecap="round"
    />
    {/* Dây đèn */}
    <path
      d="M50 70 Q80 82 108 66 M36 112 Q80 128 122 108 M24 158 Q80 176 136 154"
      fill="none"
      stroke="var(--xmas-gold)"
      strokeWidth={1.4}
      strokeDasharray="2 5"
      strokeLinecap="round"
    />
    {[
      [62, 66, "var(--xmas-red)"],
      [96, 72, "var(--primary)"],
      [52, 112, "var(--xmas-gold)"],
      [84, 118, "var(--xmas-red)"],
      [112, 108, "var(--xmas-snow)"],
      [40, 156, "var(--primary)"],
      [74, 162, "var(--xmas-gold)"],
      [108, 158, "var(--xmas-red)"],
    ].map(([cx, cy, fill], i) => (
      <circle
        key={`${cx}-${cy}`}
        cx={cx}
        cy={cy}
        r={4.5}
        fill={String(fill)}
        className="studio-xmas-twinkle"
        style={{ animationDelay: `${i * 0.3}s` }}
      />
    ))}
    <polygon
      points={starPoints(80, 22, 14, 6)}
      fill="var(--xmas-gold)"
      className="studio-xmas-twinkle"
    />
  </svg>
);

type GiftBoxProps = DecorProps & {
  /** Màu hộp quà (token CSS). */
  color: string;
  /** Màu ruy băng (token CSS). */
  ribbon: string;
};

/** Hộp quà có nơ. */
export const GiftBox = ({ className, color, ribbon }: GiftBoxProps) => (
  <svg
    viewBox="0 0 60 60"
    aria-hidden="true"
    className={cn("studio-xmas-gift pointer-events-none", className)}
  >
    <rect x={8} y={24} width={44} height={34} rx={3} fill={color} />
    <rect x={4} y={16} width={52} height={11} rx={3} fill={color} />
    <rect x={4} y={16} width={52} height={11} rx={3} fill="var(--xmas-ink)" opacity={0.12} />
    <rect x={26} y={16} width={8} height={42} fill={ribbon} />
    <path
      d="M30 16 C20 2 8 8 14 14 C18 18 26 16 30 16 C34 16 42 18 46 14 C52 8 40 2 30 16 Z"
      fill="none"
      stroke={ribbon}
      strokeWidth={4}
      strokeLinejoin="round"
    />
  </svg>
);

/** Mạng lưới điểm nối mờ phủ nền (gợi vector / embedding). */
const nodesData: [number, number][] = [
  [90, 140], [320, 120], [520, 260], [180, 420], [430, 520],
  [120, 760], [460, 820], [760, 640], [980, 760], [1150, 560],
  [1380, 300], [1560, 180], [1470, 520], [1290, 740], [1580, 820],
  [880, 420], [1040, 160], [700, 90],
];

const edgesData: [number, number][] = [
  [0, 1], [1, 2], [0, 3], [3, 4], [2, 4], [3, 5], [4, 6], [6, 7],
  [7, 8], [8, 9], [9, 10], [10, 11], [10, 12], [12, 13], [13, 14],
  [12, 14], [9, 15], [15, 7], [15, 16], [16, 17], [17, 1], [16, 10],
  [13, 8], [2, 15],
];

export const Constellation = ({ className }: DecorProps) => (
  <svg
    viewBox="0 0 1600 900"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
    className={cn("studio-xmas-constellation pointer-events-none", className)}
  >
    <g stroke="var(--primary)" strokeWidth={1} opacity={0.18}>
      {edgesData.map(([a, b]) => (
        <line
          key={`${a}-${b}`}
          x1={nodesData[a][0]}
          y1={nodesData[a][1]}
          x2={nodesData[b][0]}
          y2={nodesData[b][1]}
        />
      ))}
    </g>
    {nodesData.map(([cx, cy], i) => (
      <g key={`${cx}-${cy}`} fill="var(--primary)">
        <circle cx={cx} cy={cy} r={9} opacity={0.12} />
        <circle
          cx={cx}
          cy={cy}
          r={3}
          opacity={0.45}
          className="studio-xmas-twinkle"
          style={{ animationDelay: `${(i % 6) * 0.4}s` }}
        />
      </g>
    ))}
  </svg>
);
