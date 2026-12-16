import { CSSProperties, useEffect, useId, useRef, useState } from "react";
import type { StreakState } from "@/lib/queries/useHabitStreaks";

// Kolm kihti (välimine keel, keskmine, kollane süda). Iga kiht väreleb oma rütmis ja ümber alumise
// serva, nii et kokku ei kordu muster kunagi täpselt. Animeeritakse terveid <svg> elemente
// (transform), mitte SVG sees olevaid path'e: nii liigutab neid kompositor, mitte uus joonistus.
const OUTER =
  "M12 1C13.5 6 19 9.5 20 16C21 22.5 17.5 30 12 30C6.5 30 3 25.5 3.6 19.5C4.1 14.8 7 12.5 8.2 9C8.8 11.8 10 13 11.2 13.4C10.6 9.2 11 4.8 12 1Z";
const MIDDLE =
  "M12 9C13.2 12.5 16.5 15 16.6 20C16.7 25 14.6 28.5 12 28.5C9.2 28.5 7.3 26 7.5 22.5C7.7 19.5 9.6 18 10.3 15.8C11 17 11.6 17.4 12.2 17.6C11.6 14.6 11.4 11.6 12 9Z";
const CORE =
  "M12 16C13 18.5 14.6 20.6 14.6 23.6C14.6 26.4 13.4 28 12 28C10.5 28 9.4 26.6 9.4 24.4C9.4 21.6 11.3 19.8 12 16Z";

// [alumine, ülemine] toon iga kihi kohta. Ohus leek on tuhmim ja kollakam, nagu hakkaks kustuma.
const TONES: Record<Exclude<StreakState, "cold">, [string, string][]> = {
  lit: [
    ["#ff8a1f", "#e8361b"],
    ["#ffc23a", "#ff7a1a"],
    ["#fff6c4", "#ffd257"],
  ],
  "at-risk": [
    ["#d9861f", "#8f4a1c"],
    ["#e8b04a", "#c46d1e"],
    ["#ffe7a3", "#e9b54d"],
  ],
};

const SPARKS = [
  { left: "38%", dx: "-5px", delay: "0s" },
  { left: "58%", dx: "4px", delay: "0.6s" },
  { left: "48%", dx: "-1px", delay: "1.15s" },
];

// xl: suure loenduri kõrval (Nikotiinivaba), mobiilis veidi väiksem.
const BOX = {
  sm: "h-[18px] w-3.5",
  lg: "h-11 w-8",
  xl: "h-14 w-[42px] sm:h-16 sm:w-12",
} as const;

interface LiveFlameProps {
  state: StreakState;
  size?: keyof typeof BOX;
  className?: string;
}

/**
 * Kasvab, kui sama habiti jada pikeneb (linnuke): võtmena leegi ümbrisele käivitab see sähvatuse
 * (`flame-flare`). Habiti vahetus või jada lühenemine sähvatust ei anna.
 */
export function useFlareKey({ id, current }: { id: string; current: number }): number {
  const previous = useRef({ id, current });
  const [flareKey, setFlareKey] = useState(0);

  useEffect(() => {
    if (previous.current.id === id && current > previous.current.current) {
      setFlareKey((key) => key + 1);
    }
    previous.current = { id, current };
  }, [id, current]);

  return flareKey;
}

export function LiveFlame({ state, size = "sm", className = "" }: LiveFlameProps) {
  const id = useId();
  const box = BOX[size];

  if (state === "cold") {
    return (
      <span className={`relative inline-block shrink-0 ${box} ${className}`} aria-hidden>
        <svg viewBox="0 0 24 32" className="absolute inset-0 h-full w-full">
          <path
            d={OUTER}
            fill="rgb(var(--muted-rgb) / 0.12)"
            stroke="rgb(var(--muted-rgb) / 0.45)"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  const layers = [
    { d: OUTER, cls: "flame-outer" },
    { d: MIDDLE, cls: "flame-middle" },
    { d: CORE, cls: "flame-core" },
  ];

  return (
    <span
      className={`live-flame relative inline-block shrink-0 ${box} ${state === "at-risk" ? "flame-at-risk" : ""} ${className}`}
      aria-hidden
    >
      <span className="flame-glow pointer-events-none absolute -inset-[45%] rounded-full" />
      {layers.map((layer, i) => {
        const [bottom, top] = TONES[state][i];
        const gradient = `${id}-${i}`;
        return (
          <svg
            key={layer.cls}
            viewBox="0 0 24 32"
            className={`flame-layer ${layer.cls} absolute inset-0 h-full w-full`}
          >
            <defs>
              <linearGradient id={gradient} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor={bottom} />
                <stop offset="100%" stopColor={top} />
              </linearGradient>
            </defs>
            <path d={layer.d} fill={`url(#${gradient})`} />
          </svg>
        );
      })}
      {size !== "sm" &&
        state === "lit" &&
        SPARKS.map((spark) => (
          <span
            key={spark.left}
            className="flame-spark absolute bottom-[55%] h-[3px] w-[3px] rounded-full bg-[#ffd98a]"
            style={
              {
                left: spark.left,
                "--spark-dx": spark.dx,
                animationDelay: spark.delay,
              } as CSSProperties
            }
          />
        ))}
    </span>
  );
}
