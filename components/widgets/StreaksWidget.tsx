"use client";

import { CSSProperties, useEffect, useRef, useState } from "react";
import { Flame } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { LiveFlame } from "@/components/ui/LiveFlame";
import { Skeleton } from "@/components/ui/Skeleton";
import { WidgetTitle } from "@/components/ui/WidgetTitle";
import { CelebrationOverlay } from "@/components/ui/CelebrationOverlay";
import {
  STREAK_MILESTONES,
  useHabitStreaks,
  type HabitStreak,
  type StreakState,
} from "@/lib/queries/useHabitStreaks";
import { useCountUp } from "@/lib/useCountUp";

const CELEBRATE_MS = 2600;

const BAR_TONE: Record<StreakState, string> = {
  lit: "bg-gradient-to-r from-flame to-[#ffc23a]",
  "at-risk": "bg-warning/70",
  cold: "bg-muted/30",
};

function days(n: number): string {
  return n === 1 ? "1 päev" : `${n} päeva`;
}

/** Osa teest eelmisest verstapostist järgmiseni (0–1); pärast viimast täis. */
function milestoneProgress({ current, milestone }: HabitStreak): number {
  if (milestone.to === null) return 1;
  return (current - milestone.from) / (milestone.to - milestone.from);
}

/** Tõene, kui mõni streak tõusis just verstapostini. Esimene laadimine ainult jätab väärtused meelde. */
function useMilestoneCelebration(data: HabitStreak[] | undefined): boolean {
  const previous = useRef<Map<string, number> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!data) return;
    const before = previous.current;
    previous.current = new Map(data.map((s) => [s.id, s.current]));
    if (!before) return;

    const reached = data.some(
      (s) =>
        before.has(s.id) &&
        s.current > (before.get(s.id) ?? 0) &&
        (STREAK_MILESTONES as readonly number[]).includes(s.current),
    );
    if (!reached) return;

    // Taimer on ref'is, mitte efekti puhastuses: kiire uus andmekiht ei tohi tähistust pooleli jätta.
    clearTimeout(timer.current);
    setCelebrating(true);
    timer.current = setTimeout(() => setCelebrating(false), CELEBRATE_MS);
  }, [data]);

  return celebrating;
}

function ProgressBar({
  value,
  state,
  className = "",
}: {
  value: number;
  state: StreakState;
  className?: string;
}) {
  return (
    <span
      className={`block h-1.5 overflow-hidden rounded-full bg-white/[0.06] ${className}`}
      aria-hidden
    >
      <span
        className={`bar-fill block h-full origin-left rounded-full ${BAR_TONE[state]}`}
        style={{ "--fill": Math.min(Math.max(value, 0), 1) } as CSSProperties}
      />
    </span>
  );
}

/** Kasvab, kui sama habiti streak tõuseb: leek lahvatab korra. Laadimisel ja teise habiti puhul ei. */
function useFlareKey({ id, current }: HabitStreak): number {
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

function Hero({ streak }: { streak: HabitStreak }) {
  const count = Math.round(useCountUp(streak.current, 900));
  const flareKey = useFlareKey(streak);
  const { state, milestone, current } = streak;

  return (
    <div className="mb-4 border-b border-border/40 pb-4">
      <div className="flex items-center gap-4">
        <span
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ring-1 transition-colors duration-300 ${
            state === "lit"
              ? "bg-flame/[0.1] ring-flame/30"
              : state === "at-risk"
                ? "bg-warning/[0.08] ring-warning/30"
                : "bg-white/[0.03] ring-white/[0.06]"
          }`}
          aria-hidden
        >
          <span key={flareKey} className={`flex ${flareKey > 0 ? "flame-flare" : ""}`}>
            <LiveFlame state={state} size="lg" />
          </span>
        </span>
        <div className="min-w-0">
          <p className="flex items-baseline gap-2">
            <span className="sr-only">{days(current)} järjest</span>
            <span
              className="font-display text-4xl font-semibold tabular-nums leading-none text-foreground"
              aria-hidden
            >
              {count}
            </span>
            <span className="text-sm text-muted" aria-hidden>
              {current === 1 ? "päev järjest" : "päeva järjest"}
            </span>
          </p>
          <p className="mt-1 truncate text-sm text-foreground/80">{streak.name}</p>
        </div>
      </div>

      <p
        className={`mt-3 text-xs ${state === "at-risk" ? "font-medium text-warning" : "text-muted"}`}
      >
        {state === "at-risk"
          ? "Tee täna ära, muidu katkeb streak südaööl."
          : state === "cold"
            ? "Üks tehtud päev süütab leegi."
            : milestone.to === null
              ? "Kõik verstapostid läbitud."
              : `Järgmine verstapost ${days(milestone.to)}, veel ${milestone.to - current}.`}
      </p>
      <ProgressBar value={milestoneProgress(streak)} state={state} className="mt-2" />
    </div>
  );
}

function StreakRow({ streak }: { streak: HabitStreak }) {
  const { state, current, name } = streak;
  return (
    <li
      data-row
      className="tile-enter flex items-center gap-3 rounded-xl bg-white/[0.025] px-3 py-2"
    >
      <LiveFlame state={state} />
      <span className="min-w-0 flex-1 truncate text-sm text-foreground">{name}</span>
      {state === "at-risk" && <span className="shrink-0 text-[11px] text-warning">tee täna</span>}
      <ProgressBar
        value={milestoneProgress(streak)}
        state={state}
        className="hidden w-16 shrink-0 sm:block"
      />
      <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-muted">
        {current} p
      </span>
    </li>
  );
}

export function StreaksWidget() {
  const { data, isLoading, error } = useHabitStreaks();
  const celebrating = useMilestoneCelebration(data);
  const record = Math.max(0, ...(data ?? []).map((s) => s.best));

  return (
    <Card>
      <CelebrationOverlay active={celebrating} />
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <WidgetTitle icon={Flame}>Streaks</WidgetTitle>
        {record > 0 && <span className="font-mono text-xs text-muted">rekord {record} p</span>}
      </div>

      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : error ? (
        <p className="text-sm text-destructive">Streakide laadimine ebaõnnestus.</p>
      ) : !data || data.length === 0 ? (
        <p className="text-sm text-muted">Aktiivseid habiteid pole.</p>
      ) : (
        <>
          <Hero streak={data[0]} />
          {data.length > 1 && (
            <ul className="flex flex-col gap-1">
              {data.slice(1).map((streak) => (
                <StreakRow key={streak.id} streak={streak} />
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
