import type { WheelSlot } from "./reward-policy";

export type RewardWheelProps = {
  slots: readonly WheelSlot[];
  usedCount: number;
  rotation: number;
  spinning: boolean;
  reducedMotion: boolean;
  highlight: number | null;
  ariaLabel: string;
  formatValue: (value: number) => string;
  unit: string;
};

export const WHEEL_SPIN_MS = 2800;
export { rotationForSlot } from "@/lib/reward-wheel-motion";

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M${cx},${cy} L${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1} Z`;
}

const FILLS = ["#16355a", "#1d2550", "#123a3a"];

export function RewardWheel({ slots, usedCount, rotation, spinning, reducedMotion, highlight, ariaLabel, formatValue, unit }: RewardWheelProps) {
  const size = 360 / slots.length;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[17.5rem]" role="img" aria-label={ariaLabel} data-testid="img-reward-wheel">
      <svg viewBox="0 0 200 200" className="relative size-full">
        <circle cx="100" cy="100" r="98" fill="#0c1220" stroke="rgb(142 203 255 / 35%)" strokeWidth="1.5" />
        <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: "100px 100px", transition: reducedMotion || !spinning ? "none" : `transform ${WHEEL_SPIN_MS}ms cubic-bezier(0.16, 0.84, 0.24, 1)` }}>
          {slots.map((slot, i) => {
            const mid = i * size + size / 2;
            const label = slot.unit === "rub" ? slot.label : slot.value === 0 ? "0" : formatValue(slot.value);
            const sectorUnit = slot.unit === "rub" ? "₽" : unit;
            return (
              <g key={slot.id}>
                <path d={arc(100, 100, 92, i * size, (i + 1) * size)} fill={highlight === i && !spinning ? "#2b6cae" : FILLS[i % 3]} stroke="#080b12" strokeWidth="2" opacity={i < usedCount && highlight !== i ? 0.45 : 1} />
                <g transform={`rotate(${mid} 100 100)`}>
                  <text x="100" y="46" textAnchor="middle" fill="#edf1f7" fontSize="11" fontWeight="800">{label}</text>
                  <text x="100" y="60" textAnchor="middle" fill="#8ecbff" fontSize="8" fontWeight="700">{sectorUnit.toUpperCase()}</text>
                </g>
              </g>
            );
          })}
        </g>
        <circle cx="100" cy="100" r="22" fill="#080b12" stroke="rgb(142 203 255 / 50%)" strokeWidth="1.5" />
        <text x="100" y="104" textAnchor="middle" fill="#8ecbff" fontSize="10" fontWeight="800">PRIME</text>
      </svg>
    </div>
  );
}
