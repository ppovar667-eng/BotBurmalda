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
      <div className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(closest-side, rgb(86 176 255 / 12%), transparent)", boxShadow: "0 0 24px rgb(56 137 255 / 20%), inset 0 0 18px rgb(86 176 255 / 12%)", backdropFilter: "blur(12px)" }} />
      <svg viewBox="0 0 200 200" className="relative size-full drop-shadow-[0_18px_30px_rgb(4_18_31/60%)]">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8ecbff" stopOpacity="0.3" />
            <stop offset="38%" stopColor="#315879" stopOpacity="0.25" />
            <stop offset="68%" stopColor="#101e32" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#56b0ff" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id={`${gradientId}-rim`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d6eeff" stopOpacity="0.65" />
            <stop offset="35%" stopColor="#569dff" stopOpacity="0.7" />
            <stop offset="65%" stopColor="#8ecbff" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#8edcff" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id={`${gradientId}-shine`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#e6f4ff" stopOpacity="0.16" />
            <stop offset="42%" stopColor="#e6f4ff" stopOpacity="0" />
            <stop offset="80%" stopColor="#8ecbff" stopOpacity="0" />
            <stop offset="100%" stopColor="#8ecbff" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="98" fill={`url(#${gradientId})`} stroke={`url(#${gradientId}-rim)`} strokeWidth="1.5" />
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
                <path d={arc(100, 100, 92, i * size, (i + 1) * size)} fill={`url(#${gradientId})`} fillOpacity="0.8" stroke={lit ? "#c5e7ff" : "rgb(142 203 255 / 20%)"} strokeWidth="1" opacity={used ? 0.45 : 1} />
                <g transform={`rotate(${mid} 100 100)`}>
                  <text x="100" y="46" textAnchor="middle" fill="#edf5ff" fontSize={fontSize} fontWeight="800" fontFamily="Instrument Sans, sans-serif">{label}</text>
                  {sectorUnit ? <text x="100" y="60" textAnchor="middle" fill="#a8d7ff" fontSize="8" fontWeight="700" letterSpacing="1" fontFamily="JetBrains Mono, monospace">{sectorUnit.toUpperCase()}</text> : null}
                </g>
              </g>
            );
          })}
        </g>
        <circle cx="100" cy="100" r="94" fill={`url(#${gradientId}-shine)`} pointerEvents="none" />
        <path d="M25 45 A93 93 0 0 1 157 26" fill="none" stroke="#badfff" strokeOpacity="0.5" strokeWidth="0.7" pointerEvents="none" />
        <path d="M61 188 A96 96 0 0 0 171 164" fill="none" stroke="#70cdff" strokeOpacity="0.9" strokeWidth="1.5" style={{ filter: "drop-shadow(0 0 4px #56b0ff)" }} pointerEvents="none" />
        <circle cx="100" cy="100" r="22" fill="#102034" fillOpacity="0.85" stroke={`url(#${gradientId}-rim)`} strokeWidth="1.5" />
        <circle cx="100" cy="100" r="21" fill={`url(#${gradientId}-shine)`} pointerEvents="none" />
        <text x="100" y="104" textAnchor="middle" fill="#b8e0ff" fontSize="10" fontWeight="800" fontFamily="JetBrains Mono, monospace">PRIME</text>
      </svg>
      <svg viewBox="0 0 24 20" className="absolute top-[-6px] left-1/2 w-6 -translate-x-1/2" aria-hidden="true"><path d="M12 20 L2 2 H22 Z" fill="#8ecbff" stroke="#04121f" strokeWidth="1.5" strokeLinejoin="round" /></svg>
    </div>
  );
}
