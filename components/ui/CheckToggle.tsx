"use client";

import { CSSProperties, useState } from "react";
import { DrawnCheck } from "@/components/ui/DrawnCheck";

interface CheckToggleProps {
  checked: boolean;
  onChange: () => void;
  "aria-label": string;
}

const SPARK_COUNT = 14;
const SPARK_COLORS = ["bg-accent-bright", "bg-accent", "bg-positive", "bg-white/90"];
const BURST_MS = 700;

// Sädemed lendavad igas suunas: paaris on pikad kiired (venivad lennusuunas), paaritud täpid.
function SparkBurst() {
  const [sparks] = useState(() =>
    Array.from({ length: SPARK_COUNT }, (_, i) => {
      const ray = i % 2 === 0;
      return {
        ray,
        angle: (360 / SPARK_COUNT) * i + (Math.random() - 0.5) * 18,
        distance: (ray ? 30 : 20) + Math.random() * (ray ? 24 : 26),
        size: ray ? 2 : 3 + Math.round(Math.random() * 2),
        delay: Math.random() * 0.06,
        color: SPARK_COLORS[i % SPARK_COLORS.length],
      };
    }),
  );

  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden>
      {sparks.map((s, i) => (
        <span
          key={i}
          className={`check-spark absolute left-1/2 top-1/2 rounded-full ${s.color}`}
          style={
            {
              width: s.ray ? 9 : s.size,
              height: s.size,
              "--spark-angle": `${s.angle}deg`,
              "--spark-distance": `${s.distance}px`,
              "--spark-stretch": s.ray ? 1.6 : 1,
              animationDelay: `${s.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/**
 * Märkimisel: nupp vajub kokku ja põrkab lahti, täide paisub keskelt, lööklaine ja sädemed lendavad
 * välja ning linnuke joonistub. Laadimisel ja tagasivõtmisel liikumist pole, ainult klõpsul.
 */
export function CheckToggle({ checked, onChange, ...props }: CheckToggleProps) {
  // popKey kasvab ainult märkimisel ega lähe kunagi tagasi: muidu joonistuks linnuke uuesti.
  const [popKey, setPopKey] = useState(0);
  const [burstKey, setBurstKey] = useState<number | null>(null);

  function handleClick() {
    if (!checked) {
      const key = Date.now();
      setPopKey((current) => current + 1);
      setBurstKey(key);
      setTimeout(() => setBurstKey((current) => (current === key ? null : current)), BURST_MS);
    }
    onChange();
  }

  const popping = popKey > 0 && checked;

  return (
    <button
      type="button"
      onClick={handleClick}
      className="group/check relative flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.82]"
      {...props}
    >
      <span
        key={popKey}
        className={`relative flex h-full w-full items-center justify-center rounded-full border-2 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          checked ? "glow-sm border-accent" : "border-muted/60 group-hover/check:border-accent"
        } ${popping ? "check-pop" : ""}`}
      >
        {checked && (
          <span
            className={`absolute -inset-px rounded-full bg-accent ${popping ? "check-fill-in" : ""}`}
            aria-hidden
          />
        )}
        {checked && <DrawnCheck className="relative h-3.5 w-3.5 text-background" />}
      </span>
      {popping && (
        <span
          key={`wave-${popKey}`}
          className="check-wave pointer-events-none absolute inset-0 rounded-full border-2 border-accent-bright"
          aria-hidden
        />
      )}
      {burstKey !== null && <SparkBurst key={burstKey} />}
    </button>
  );
}
