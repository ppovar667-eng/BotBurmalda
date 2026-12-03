import { useId } from "react";
import type { WheelSlot } from "@/lib/reward-policy";

export const WHEEL_SPIN_MS = 2800;
export { rotationForSlot } from "@/lib/reward-wheel-motion";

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

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M${cx},${cy} L${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1} Z`;
}

export function RewardWheel({ slots, usedCount, rotation, spinning, reducedMotion, highlight, ariaLabel, formatValue, unit }: RewardWheelProps) {
  const gradientId = useId();
  const size = 360 / slots.length;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[17.5rem]" role="img" aria-label={ariaLabel} data-testid="img-reward-wheel">
      <div className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(closest-side, rgb(86 176 255 / 18%), transparent)" }} />
      <svg viewBox="0 0 200 200" className="relative size-full drop-shadow-[0_18px_30px_rgb(4_18_31/60%)]">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-blue-soft)" />
            <stop offset="100%" stopColor="var(--color-blue)" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="98" fill={`url(#${gradientId})`} fillOpacity="0.2" stroke="rgb(142 203 255 / 35%)" strokeWidth="1.5" />
        <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: "100px 100px", transition: reducedMotion || !spinning ? "none" : `transform ${WHEEL_SPIN_MS}ms cubic-bezier(0.16, 0.84, 0.24, 1)` }}>
          {slots.map((slot, i) => {
            const used = i < usedCount && highlight !== i;
            const lit = highlight === i && !spinning;
            const mid = i * size + size / 2;
            const label = slot.unit === "rub" ? `${slot.label} тыс. ₽` : slot.value === 0 ? "0" : formatValue(slot.value);
            const sectorUnit = slot.unit === "rub" ? "" : unit;
            const fontSize = label.length >= 7 ? 10 : label.length >= 5 ? 11 : label.length >= 4 ? 13 : slots.length > 3 ? 16 : 22;
            return (
              <g key={slot.id}>
                <path d={arc(100, 100, 92, i * size, (i + 1) * size)} fill={`url(#${gradientId})`} fillOpacity="0.8" stroke={lit ? "#edf1f7" : "#04121f"} strokeWidth="2" opacity={used ? 0.45 : 1} />
                <g transform={`rotate(${mid} 100 100)`}>
                  <text x="100" y="46" textAnchor="middle" fill="#04121f" fontSize={fontSize} fontWeight="800" fontFamily="Instrument Sans, sans-serif">{label}</text>
                  {sectorUnit ? <text x="100" y="60" textAnchor="middle" fill="#04121f" fontSize="8" fontWeight="700" letterSpacing="1" fontFamily="JetBrains Mono, monospace">{sectorUnit.toUpperCase()}</text> : null}
                </g>
              </g>
            );
          })}
        </g>
        <circle cx="100" cy="100" r="22" fill={`url(#${gradientId})`} fillOpacity="0.8" stroke="#04121f" strokeWidth="1.5" />
        <text x="100" y="104" textAnchor="middle" fill="#04121f" fontSize="10" fontWeight="800" fontFamily="JetBrains Mono, monospace">PRIME</text>
      </svg>
      <svg viewBox="0 0 24 20" className="absolute top-[-6px] left-1/2 w-6 -translate-x-1/2" aria-hidden="true"><path d="M12 20 L2 2 H22 Z" fill="#8ecbff" stroke="#04121f" strokeWidth="1.5" strokeLinejoin="round" /></svg>
    </div>
  );
}
