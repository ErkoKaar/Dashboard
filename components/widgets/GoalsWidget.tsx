"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import {
  ChevronDown,
  Flag,
  FolderKanban,
  Gift,
  Minus,
  Pencil,
  PiggyBank,
  Plus,
  Repeat,
  Target,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DrawnCheck } from "@/components/ui/DrawnCheck";
import { Skeleton } from "@/components/ui/Skeleton";
import { TabButton } from "@/components/ui/TabButton";
import { WidgetTitle } from "@/components/ui/WidgetTitle";
import { todayDate } from "@/lib/date";
import { habitIcon } from "@/lib/habitIcons";
import { useCountUp } from "@/lib/useCountUp";
import { newWishlistId as newId } from "@/lib/queries/useWishlist";
import {
  MAX_TITLE_LENGTH,
  daysBetween,
  editedGoal,
  goalPace,
  isAchieved,
  isBinary,
  useAddGoal,
  useDeleteGoal,
  useGoals,
  useSetGoalProgress,
  useUpdateGoal,
  type Goal,
  type GoalArea,
  type GoalEdit,
  type GoalKind,
  type GoalPace,
  type GoalSources,
  type NewGoal,
} from "@/lib/queries/useGoals";

// Goals-vaade, Habitsi õde: sama päis ja toonid, aga rida on eesmärk. Meeter näitab, kui kaugel eesmärk on,
// püstkriips selle peal, kus peaks täna olema (ühtlane tempo algusest tähtajani). Rühmad on valdkonnad.

type Tab = "active" | "done";

const AREAS: { id: GoalArea; label: string; tone: string }[] = [
  { id: "health", label: "Tervis", tone: "244 114 182" }, // roosa
  { id: "money", label: "Raha", tone: "var(--warning-rgb)" },
  { id: "work", label: "Töö", tone: "56 189 248" }, // taevasinine
  { id: "personal", label: "Isiklik", tone: "167 139 250" }, // violett
];

const KIND_ICON: Record<GoalKind, LucideIcon> = {
  manual: Flag,
  habit: Repeat,
  savings: PiggyBank,
  project: FolderKanban,
  wish: Gift,
};
const KIND_LABEL: Record<GoalKind, string> = {
  manual: "Käsitsi",
  habit: "Harjumus",
  savings: "Pangasaldo",
  project: "Projekt",
  wish: "Soov",
};
/** Allika valimisel pakutav valdkond, kuni kasutaja pole seda ise valinud. */
const KIND_AREA: Record<GoalKind, GoalArea> = {
  manual: "personal",
  habit: "health",
  savings: "money",
  project: "work",
  wish: "money",
};

const toneStyle = (tone: string) => ({ "--tone": tone }) as CSSProperties;
const EASE_OUT = "ease-[cubic-bezier(0.23,1,0.32,1)]";
const SEGMENTS = 20;
/** Käsitsi täis saanud eesmärk jääb nii kauaks roheliselt paigale, enne kui läheb Saavutatud alla. */
const LINGER_MS = 1400;

const NUMBER = new Intl.NumberFormat("et-EE", { maximumFractionDigits: 1 });
const EUROS = new Intl.NumberFormat("et-EE", { maximumFractionDigits: 0 });
const DAY_MONTH = new Intl.DateTimeFormat("et-EE", { day: "numeric", month: "short" });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("et-EE", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Kohalik kesköö: "2026-12-07" üksi loetaks UTC-na. */
const parseDay = (date: string) => new Date(`${date}T00:00:00`);
/** Aasta ainult kaugel kuupäeval: detsembris oleks muidu igal tähtajal aasta juures ja veerg murduks. */
const formatDay = (date: string, today: string) =>
  (Math.abs(daysBetween(today, date)) < 300 ? DAY_MONTH : DAY_MONTH_YEAR).format(parseDay(date));

const goalCount = (n: number) => `${n} ${n === 1 ? "eesmärk" : "eesmärki"}`;

/** Väärtus reas: "64/100", "4 820 / 6 000 €", "20%", "ostmata". */
function valueText(goal: Goal): string {
  if (goal.kind === "project") return `${Math.floor(goal.value)}%`;
  if (goal.kind === "wish") return goal.value >= 1 ? "ostetud" : "ostmata";
  if (isBinary(goal)) return goal.value >= 1 ? "tehtud" : "tegemata";
  if (goal.kind === "savings")
    return `${EUROS.format(goal.value)} / ${EUROS.format(goal.target)} €`;
  return `${NUMBER.format(goal.value)}/${NUMBER.format(goal.target)}`;
}

function expectedText(goal: Goal, expected: number): string {
  if (goal.kind === "project") return `${Math.round(expected)}%`;
  if (goal.kind === "savings") return `${EUROS.format(expected)} €`;
  const value = goal.kind === "habit" ? Math.round(expected) : expected;
  return `${NUMBER.format(value)}/${NUMBER.format(goal.target)}`;
}

function sourceLine(goal: Goal): string {
  if (goal.sourceMissing) {
    return goal.kind === "habit"
      ? "Harjumus on arhiivis"
      : `${KIND_LABEL[goal.kind]} on kustutatud`;
  }
  if (goal.kind === "manual" || goal.kind === "savings") return KIND_LABEL[goal.kind];
  return `${KIND_LABEL[goal.kind]}: ${goal.sourceName}`;
}

type Status =
  | { type: "done" }
  | { type: "overdue" }
  | { type: "pace"; days: number }
  | { type: "left"; days: number }
  | { type: "open" };

function statusOf(goal: Goal, today: string, pace: GoalPace | null): Status {
  if (isAchieved(goal)) return { type: "done" };
  if (goal.deadline && today > goal.deadline) return { type: "overdue" };
  if (pace) return { type: "pace", days: Math.round(pace.days) };
  if (goal.deadline) return { type: "left", days: daysBetween(today, goal.deadline) };
  return { type: "open" };
}

/** Graafikus on see, kes pole maas; tähtajata eesmärk graafikusse ei loe. */
const isTracked = (status: Status) => status.type !== "open" && status.type !== "done";
const isOnTrack = (status: Status) =>
  (status.type === "pace" && status.days >= 0) || status.type === "left";

const ratioOf = (goal: Goal) => Math.min(Math.max(goal.value / goal.target, 0), 1);

const byDeadline = (a: Goal, b: Goal) =>
  (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
  a.created_at.localeCompare(b.created_at);

export function GoalsWidget() {
  const [tab, setTab] = useState<Tab>("active");
  const today = todayDate();
  const { data, isLoading, error } = useGoals();
  const add = useAddGoal();
  const setProgress = useSetGoalProgress();
  const remove = useDeleteGoal();
  const update = useUpdateGoal();
  const titleRef = useRef<HTMLInputElement>(null);

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [lingering, setLingering] = useState<string[]>([]);
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const goals = data?.goals ?? [];
  const active = goals.filter((g) => !isAchieved(g) || lingering.includes(g.id));
  const done = goals.filter((g) => isAchieved(g) && !lingering.includes(g.id));
  const list = tab === "active" ? active : done;

  const statuses = active.map((g) => statusOf(g, today, goalPace(g, today)));
  const tracked = statuses.filter(isTracked).length;
  const onTrack = statuses.filter(isOnTrack).length;
  const average = active.length
    ? Math.round((active.reduce((sum, g) => sum + ratioOf(g), 0) / active.length) * 100)
    : 0;
  const nextDeadline = active
    .flatMap((g) => (g.deadline && g.deadline >= today && !isAchieved(g) ? [g.deadline] : []))
    .sort()[0];

  const groups = AREAS.map((area) => ({
    ...area,
    goals: list.filter((g) => g.area === area.id).sort(byDeadline),
  })).filter((group) => group.goals.length > 0);

  function stopLinger(id: string) {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setLingering((ids) => ids.filter((x) => x !== id));
  }

  /** Aktiivsete all täis saanud eesmärk jääb hetkeks paigale; tagasi alla sihi kukkunud lahkub ootamisest. */
  function settle(goal: Goal, nowDone: boolean) {
    if (tab === "active" && nowDone && !isAchieved(goal)) {
      setLingering((ids) => [...ids, goal.id]);
      window.clearTimeout(timers.current.get(goal.id));
      timers.current.set(
        goal.id,
        window.setTimeout(() => stopLinger(goal.id), LINGER_MS),
      );
    } else if (!nowDone && lingering.includes(goal.id)) {
      stopLinger(goal.id);
    }
  }

  function changeProgress(goal: Goal, progress: number) {
    settle(goal, progress >= goal.target);
    setProgress.mutate({ id: goal.id, progress });
  }

  function openEdit(id: string | null) {
    setEditId(id);
    if (id) setConfirmId(null);
  }

  function saveEdit(goal: Goal, edit: GoalEdit) {
    setEditId(null);
    settle(goal, isAchieved(editedGoal(goal, edit, data?.sources)));
    update.mutate(edit);
  }

  function switchTab(next: Tab) {
    setTab(next);
    setEditId(null);
  }

  function deleteGoal(id: string) {
    setConfirmId(null);
    stopLinger(id);
    remove.mutate(id);
  }

  const code = (error as { code?: string } | null)?.code;
  const missingTable = code === "42P01" || code === "PGRST205";
  const failed = add.error || setProgress.error || remove.error || update.error;

  let rowIndex = 0;

  return (
    <Card>
      <div className="mb-6 shrink-0">
        <div className="flex items-center gap-5">
          <WidgetTitle icon={Target}>Goals</WidgetTitle>
          <div className="flex gap-1">
            <TabButton active={tab === "active"} onClick={() => switchTab("active")}>
              Aktiivsed
            </TabButton>
            <TabButton active={tab === "done"} onClick={() => switchTab("done")}>
              Saavutatud
            </TabButton>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="font-display text-3xl font-semibold leading-none tracking-[-0.03em] text-foreground [font-stretch:92%] sm:text-4xl">
              {tab === "active" ? "Eesmärgid käsil" : "Saavutatud"}
            </p>
            <p className="mt-2 font-mono text-xs text-muted">
              {goalCount(list.length)}
              {tab === "active" && nextDeadline
                ? `, järgmine tähtaeg ${formatDay(nextDeadline, today)}`
                : ""}
            </p>
          </div>
          {tab === "active" && active.length > 0 && (
            <GoalScore percent={average} onTrack={onTrack} tracked={tracked} />
          )}
        </div>
      </div>

      {tab === "active" && data && (
        <GoalForm
          sources={data.sources}
          today={today}
          titleRef={titleRef}
          onAdd={(goal) => add.mutate(goal)}
        />
      )}

      {failed && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Toiming ebaõnnestus, muudatus võeti tagasi.
        </p>
      )}

      <div className="mt-6">
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="text-sm text-destructive">
            {missingTable
              ? "Tabel goals puudub. Käivita supabase/goals.sql TaskManageri Supabase'i SQL editoris."
              : "Eesmärkide laadimine ebaõnnestus."}
          </p>
        ) : groups.length === 0 ? (
          <EmptyState
            tab={tab}
            hasGoals={goals.length > 0}
            onStart={() => titleRef.current?.focus()}
          />
        ) : (
          // key: vaate vahetusel tulevad read uuesti sisse ja meetrid täituvad uuesti.
          <div key={tab} className="space-y-6">
            {groups.map((group) => (
              <section
                key={group.id}
                style={toneStyle(group.tone)}
                aria-labelledby={`goals-${group.id}`}
              >
                <h3
                  id={`goals-${group.id}`}
                  className="mb-2 flex items-baseline gap-2 px-2 sm:px-3"
                >
                  <span className="border-b border-[rgb(var(--tone)/0.4)] pb-1.5 text-[11px] font-medium uppercase leading-tight tracking-[0.08em] text-[rgb(var(--tone)/0.9)]">
                    {group.label}
                  </span>
                  <span className="font-mono text-[11px] text-muted/60">{group.goals.length}</span>
                </h3>
                <ul className="space-y-1">
                  {group.goals.map((goal) => (
                    <GoalItem
                      key={goal.id}
                      goal={goal}
                      index={rowIndex++}
                      today={today}
                      sources={data?.sources}
                      lingering={lingering.includes(goal.id)}
                      confirming={confirmId === goal.id}
                      editing={editId === goal.id}
                      onConfirm={(open) => setConfirmId(open ? goal.id : null)}
                      onEdit={(open) => openEdit(open ? goal.id : null)}
                      onSave={(edit) => saveEdit(goal, edit)}
                      onProgress={(progress) => changeProgress(goal, progress)}
                      onDelete={() => deleteGoal(goal.id)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function GoalScore({
  percent,
  onTrack,
  tracked,
}: {
  percent: number;
  onTrack: number;
  tracked: number;
}) {
  const value = useCountUp(percent);

  return (
    // Telefonis murdub pealkirja alla, siis vasakule joondatult.
    <div className="text-left sm:text-right">
      <p className="font-display text-4xl font-semibold leading-none tracking-[-0.03em] text-foreground [font-stretch:92%] sm:text-5xl">
        <span className="tabular-nums">{Math.round(value)}</span>
        <span className="ml-0.5 text-2xl text-muted sm:text-3xl">%</span>
      </p>
      <p className="mt-2 font-mono text-xs text-muted">
        {tracked > 0 ? `${onTrack}/${tracked} graafikus` : "keskmine edenemine"}
      </p>
    </div>
  );
}

function EmptyState({
  tab,
  hasGoals,
  onStart,
}: {
  tab: Tab;
  hasGoals: boolean;
  onStart: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-white/10 px-6 py-12 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
        <Target className="h-5 w-5" aria-hidden />
      </span>
      {tab === "done" ? (
        <p className="max-w-xs text-sm text-muted">
          Saavutatud eesmärke veel pole. Kui meeter saab täis, liigub eesmärk siia.
        </p>
      ) : (
        <>
          <p className="max-w-xs text-sm text-muted">
            {hasGoals ? "Kõik eesmärgid on saavutatud." : "Eesmärke veel pole."} Lisa uus ja vali,
            kust edenemine tuleb: harjumus, projekt, pangasaldo, soov või käsitsi.
          </p>
          <Button variant="ghost" onClick={onStart} className="h-9">
            <Plus className="h-4 w-4" aria-hidden />
            Lisa eesmärk
          </Button>
        </>
      )}
    </div>
  );
}

// --- Rida -------------------------------------------------------------------------------------------------

interface GoalItemProps {
  goal: Goal;
  index: number;
  today: string;
  sources: GoalSources | undefined;
  lingering: boolean;
  confirming: boolean;
  editing: boolean;
  onConfirm: (open: boolean) => void;
  onEdit: (open: boolean) => void;
  onSave: (edit: GoalEdit) => void;
  onProgress: (progress: number) => void;
  onDelete: () => void;
}

function GoalItem({
  goal,
  index,
  today,
  sources,
  lingering,
  confirming,
  editing,
  onConfirm,
  onEdit,
  onSave,
  onProgress,
  onDelete,
}: GoalItemProps) {
  const achieved = isAchieved(goal);
  const pace = achieved ? null : goalPace(goal, today);
  const status = statusOf(goal, today, pace);
  const Icon =
    habitIcon(goal.title) ??
    (goal.sourceName ? habitIcon(goal.sourceName) : null) ??
    KIND_ICON[goal.kind];
  const trashRef = useRef<HTMLButtonElement>(null);
  const pencilRef = useRef<HTMLButtonElement>(null);
  const editTitleRef = useRef<HTMLInputElement>(null);
  // Viivitusel on lagi, et pika nimekirja viimane rida ei jääks ootama.
  const delay = 60 + Math.min(index, 12) * 45;

  function cancel() {
    onConfirm(false);
    requestAnimationFrame(() => trashRef.current?.focus());
  }

  /** Muutmise järel tagasi pliiatsile; teise valdkonda viidud rida on uus ja fookus jääb lehele. */
  const focusPencil = () => requestAnimationFrame(() => pencilRef.current?.focus());

  return (
    <li
      className="animate-rise-in"
      style={{ animationDelay: `${delay}ms`, "--row-delay": `${delay}ms` } as CSSProperties}
    >
      {editing && sources ? (
        <GoalForm
          sources={sources}
          today={today}
          titleRef={editTitleRef}
          editing={goal}
          onSave={(edit) => {
            onSave(edit);
            focusPencil();
          }}
          onCancel={() => {
            onEdit(false);
            focusPencil();
          }}
        />
      ) : (
        <div
          data-linger={lingering || undefined}
          onKeyDown={(e) => {
            if (e.key === "Escape" && confirming) cancel();
          }}
          className="goal-row group/row rounded-xl px-2 py-2.5 focus-within:bg-[rgb(var(--tone)/0.07)] hover:bg-[rgb(var(--tone)/0.07)] sm:px-3"
        >
          <span className="goal-icon flex h-9 w-9 items-center justify-center rounded-lg bg-[rgb(var(--tone)/0.12)] text-[rgb(var(--tone))] transition-[background-color,transform] duration-150 group-hover/row:scale-105 group-hover/row:bg-[rgb(var(--tone)/0.2)]">
            <Icon className="h-4 w-4" strokeWidth={2} aria-hidden />
          </span>

          <div className="goal-title min-w-0">
            <p className="truncate text-sm font-medium text-foreground" title={goal.title}>
              {goal.title}
            </p>
            <p
              className={`truncate text-xs ${goal.sourceMissing ? "text-flame/80" : "text-muted"}`}
            >
              {sourceLine(goal)}
            </p>
          </div>

          <GoalMeter goal={goal} achieved={achieved} pace={pace} />

          <span
            className={`goal-value text-right font-mono text-xs tabular-nums transition-colors duration-300 ${
              achieved ? "text-positive" : "text-foreground"
            }`}
          >
            {valueText(goal)}
          </span>

          {/* Telefonis seis ja nupud ühes reas meetri all; laial ekraanil on goal-foot display: contents. */}
          <div className="goal-foot">
            <div className="goal-meta flex items-center gap-3 font-mono text-xs lg:justify-end">
              <StatusLabel status={status} />
              <span className="shrink-0 text-muted lg:w-[4.75rem] lg:text-right">
                {goal.deadline ? formatDay(goal.deadline, today) : ""}
              </span>
            </div>

            <div className="goal-actions flex items-center justify-end gap-1">
              {confirming ? (
                <>
                  <button
                    type="button"
                    autoFocus
                    onClick={onDelete}
                    className="h-11 cursor-pointer rounded-lg bg-destructive/15 px-3 text-xs font-medium text-destructive outline-none transition-[background-color,transform] duration-150 hover:bg-destructive/25 focus-visible:ring-2 focus-visible:ring-destructive/60 active:scale-95 lg:h-9"
                  >
                    Kustuta
                  </button>
                  <IconButton label="Tühista" onClick={cancel}>
                    <X className="h-4 w-4" aria-hidden />
                  </IconButton>
                </>
              ) : (
                <>
                  {goal.kind === "manual" &&
                    (isBinary(goal) ? (
                      <CheckToggle goal={goal} onToggle={() => onProgress(achieved ? 0 : 1)} />
                    ) : (
                      <>
                        <IconButton
                          label={`Vähenda: ${goal.title}`}
                          disabled={goal.progress <= 0}
                          onClick={() => onProgress(Math.max(0, goal.progress - 1))}
                        >
                          <Minus className="h-4 w-4" aria-hidden />
                        </IconButton>
                        <IconButton
                          label={`Lisa 1: ${goal.title}`}
                          onClick={() => onProgress(goal.progress + 1)}
                        >
                          <Plus className="h-4 w-4" aria-hidden />
                        </IconButton>
                      </>
                    ))}
                  <IconButton
                    label={`Muuda eesmärki: ${goal.title}`}
                    buttonRef={pencilRef}
                    disabled={!sources}
                    onClick={() => onEdit(true)}
                    className={HOVER_REVEAL}
                  >
                    <Pencil className="h-4 w-4" aria-hidden />
                  </IconButton>
                  <IconButton
                    label={`Kustuta eesmärk: ${goal.title}`}
                    buttonRef={trashRef}
                    onClick={() => onConfirm(true)}
                    className={`hover:!text-destructive ${HOVER_REVEAL}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </IconButton>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function GoalMeter({
  goal,
  achieved,
  pace,
}: {
  goal: Goal;
  achieved: boolean;
  pace: GoalPace | null;
}) {
  const ratio = ratioOf(goal);
  // Täis ainult saavutatud eesmärgil; alustatud eesmärgil vähemalt üks segment.
  const filled = achieved
    ? SEGMENTS
    : Math.min(SEGMENTS - 1, Math.max(ratio > 0 ? 1 : 0, Math.round(ratio * SEGMENTS)));
  const fill = achieved ? "var(--positive)" : "rgb(var(--tone))";
  const marker = pace ? Math.min(Math.max(pace.expected / goal.target, 0), 1) * 100 : null;
  const expected = pace ? `Peaksid olema ${expectedText(goal, pace.expected)}` : null;
  // Silt jääb kaardi sisse: ääres joondub see kriipsu servaga, mujal keskele. Telefonis silti pole,
  // sest seal kataks see pärast puudutust väärtuse; kriips ja "N p maas" ütlevad sama.
  const align =
    marker === null
      ? ""
      : marker < 15
        ? "-translate-x-2"
        : marker > 85
          ? "-translate-x-full"
          : "-translate-x-1/2";

  return (
    <div
      role="progressbar"
      aria-label={goal.title}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuetext={expected ? `${valueText(goal)}, ${expected.toLowerCase()}` : valueText(goal)}
      className="goal-meter relative py-1.5"
    >
      <div className="flex gap-[3px]">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            className="goal-cell h-2.5 flex-1 rounded-[1.5px]"
            style={{ "--i": i, backgroundColor: i < filled ? fill : undefined } as CSSProperties}
          />
        ))}
      </div>
      {marker !== null && (
        <>
          <span
            aria-hidden
            className="goal-marker pointer-events-none absolute inset-y-0 -ml-px w-0.5 rounded-full bg-foreground/75 shadow-[0_0_0_1.5px_rgb(var(--background-rgb)/0.85)] transition-colors duration-150 group-hover/row:bg-foreground"
            style={{ left: `${marker}%` }}
          />
          <span
            aria-hidden
            className={`pointer-events-none absolute bottom-full z-20 mb-1 translate-y-1 whitespace-nowrap rounded-md border border-white/10 bg-surface-hover px-2 py-0.5 text-[11px] font-medium leading-4 text-foreground opacity-0 shadow-lg transition-[opacity,transform] duration-150 max-lg:hidden ${EASE_OUT} group-focus-within/row:translate-y-0 group-focus-within/row:opacity-100 group-hover/row:translate-y-0 group-hover/row:opacity-100 ${align}`}
            style={{ left: `${marker}%` }}
          >
            {expected}
          </span>
        </>
      )}
    </div>
  );
}

function StatusLabel({ status }: { status: Status }) {
  let text: ReactNode;
  let tone: string;
  switch (status.type) {
    case "done":
      text = (
        <span className="inline-flex items-center gap-1">
          <DrawnCheck className="h-3.5 w-3.5" />
          valmis
        </span>
      );
      tone = "text-positive";
      break;
    case "overdue":
      text = "tähtaeg möödas";
      tone = "text-destructive";
      break;
    case "pace":
      text =
        status.days === 0
          ? "graafikus"
          : status.days > 0
            ? `${status.days} p ees`
            : `${-status.days} p maas`;
      tone =
        status.days === 0 ? "text-accent-bright" : status.days > 0 ? "text-positive" : "text-flame";
      break;
    case "left":
      text = status.days === 0 ? "täna tähtaeg" : `${status.days} p jäänud`;
      tone = "text-muted";
      break;
    default:
      text = "tähtajatu";
      tone = "text-muted/60";
  }
  return <span className={`whitespace-nowrap transition-colors duration-300 ${tone}`}>{text}</span>;
}

/** Pliiats ja prügikast ilmuvad hiirega rea kohal; puuteekraanil on need alati näha. */
const HOVER_REVEAL =
  "focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/row:opacity-100 [@media(hover:hover)]:group-hover/row:opacity-100";

// Nupp on telefonis 44 px, laial ekraanil hiirega 36 px.
const ICON_BUTTON =
  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted outline-none transition-[color,background-color,transform,opacity] duration-150 hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent-bright/70 active:scale-90 disabled:cursor-default disabled:opacity-40 disabled:active:scale-100 lg:h-9 lg:w-9";

function IconButton({
  label,
  onClick,
  disabled,
  buttonRef,
  className = "",
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`${ICON_BUTTON} ${className}`}
    >
      {children}
    </button>
  );
}

/** Jah/ei eesmärgi linnuke, sama ring nagu Habitsi lahtris, aga tehtuna roheline nagu täis meeter. */
function CheckToggle({ goal, onToggle }: { goal: Goal; onToggle: () => void }) {
  const checked = isAchieved(goal);

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={`${goal.title} tehtud`}
      title={checked ? "Märgi tegemata" : "Märgi tehtuks"}
      onClick={onToggle}
      className="group/check flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-accent-bright/70 active:scale-90 lg:h-9 lg:w-9"
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-[color,background-color,border-color,box-shadow] duration-200 ${
          checked
            ? "border-positive bg-positive shadow-[0_0_14px_-2px_rgb(var(--positive-rgb)/0.55)]"
            : "border-[rgb(var(--tone)/0.4)] group-hover/check:border-[rgb(var(--tone))]"
        }`}
      >
        {checked && <DrawnCheck className="h-3.5 w-3.5 text-background" />}
      </span>
    </button>
  );
}

// --- Lisamine ja muutmine ---------------------------------------------------------------------------------

/** "12,5", "1 000", "€ 5" → arv. null = tühi, undefined = vigane või mitte üle nulli. */
function parseAmount(input: string): number | null | undefined {
  const cleaned = input.replace(/[\s\u00a0€]/g, "").replace(",", ".");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return undefined;
  const value = Number(cleaned);
  return value > 0 && value <= 1e9 ? value : undefined;
}

/** Valiku väärtus "manual", "savings" või "habit:<id>" jne. */
function parseSource(value: string): { kind: GoalKind; id: string | null } {
  const [kind, id] = value.split(":") as [GoalKind, string | undefined];
  return { kind, id: id ?? null };
}

const sourceValue = (goal: Pick<Goal, "kind" | "source_id">) =>
  goal.source_id ? `${goal.kind}:${goal.source_id}` : goal.kind;

/** Sihi väli muutmisel: käsitsi jah/ei eesmärgil tühi nagu lisamisel. */
const targetText = (goal: Goal) =>
  goal.kind === "manual" && goal.target === 1 ? "" : String(goal.target);

function sourceOption(sources: GoalSources, kind: GoalKind, id: string | null) {
  if (kind === "habit") {
    const habit = sources.habits.find((h) => h.id === id);
    return habit && { name: habit.name, start: 0 };
  }
  if (kind === "project") {
    const project = sources.projects.find((p) => p.id === id);
    return project && { name: project.title, start: project.percent };
  }
  if (kind === "wish") {
    const wish = sources.wishes.find((w) => w.id === id);
    return wish && { name: wish.name, start: 0 };
  }
  return { name: null, start: kind === "savings" ? sources.bankBalance : 0 };
}

type GoalFormProps = {
  sources: GoalSources;
  today: string;
  titleRef: RefObject<HTMLInputElement | null>;
} & (
  | { onAdd: (goal: NewGoal) => void }
  | { editing: Goal; onSave: (edit: GoalEdit) => void; onCancel: () => void }
);

function GoalForm(props: GoalFormProps) {
  const { sources, today, titleRef } = props;
  const editing = "editing" in props ? props.editing : null;
  const initialSource = editing ? sourceValue(editing) : "manual";
  const [title, setTitle] = useState(editing?.title ?? "");
  const [area, setArea] = useState<GoalArea>(editing?.area ?? "personal");
  // Muutmisel on valdkond juba valitud: allika vahetus seda ei muuda.
  const [areaTouched, setAreaTouched] = useState(editing !== null);
  const [source, setSource] = useState(initialSource);
  const [target, setTarget] = useState(editing ? targetText(editing) : "");
  const [deadline, setDeadline] = useState(editing?.deadline ?? "");
  const [focused, setFocused] = useState(false);
  const [problem, setProblem] = useState<{
    field: "target" | "deadline" | "source";
    text: string;
  } | null>(null);
  const targetRef = useRef<HTMLInputElement>(null);
  /** Allikast võetud nimi: teise allika valimine vahetab selle, kasutaja enda kirjutatud nime mitte. */
  const autoTitle = useRef<string | null>(
    editing && editing.title === editing.sourceName ? editing.title : null,
  );

  const { kind, id } = parseSource(source);
  const option = sourceOption(sources, kind, id);
  // Muutmisel jääb kehtima ka allikas, mida valikus enam pole (lõpetatud projekt, arhiveeritud harjumus).
  const keepsSource = editing !== null && source === initialSource;
  const currentMissing =
    editing !== null && !sourceOption(sources, editing.kind, editing.source_id);
  const needsTarget = kind === "manual" || kind === "habit" || kind === "savings";
  const expanded = editing !== null || focused || title.trim() !== "";
  const SourceIcon = KIND_ICON[kind];
  const sourceText =
    editing && keepsSource && !option
      ? sourceLine(editing)
      : option?.name
        ? `${KIND_LABEL[kind]}: ${option.name}`
        : KIND_LABEL[kind];

  function pickSource(value: string) {
    setSource(value);
    setProblem(null);
    const next = parseSource(value);
    if (!areaTouched) setArea(KIND_AREA[next.kind]);
    // Tühja nime asemel allika nimi, et harjumuse või projekti eesmärgi saaks lisada kahe klõpsuga.
    if (!title.trim() || title === autoTitle.current) {
      const name =
        sourceOption(sources, next.kind, next.id)?.name?.slice(0, MAX_TITLE_LENGTH) ?? "";
      setTitle(name);
      autoTitle.current = name || null;
    }
  }

  function fail(field: "target" | "deadline" | "source", text: string) {
    setProblem({ field, text });
    if (field === "target") targetRef.current?.focus();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      titleRef.current?.focus();
      return;
    }
    if (!option && !keepsSource) return fail("source", "Valitud allikat enam pole, vali uus.");

    let goalTarget = kind === "project" ? 100 : 1;
    if (needsTarget) {
      const parsed = parseAmount(target);
      if (parsed === undefined) return fail("target", "Siht peab olema arv üle nulli.");
      if (parsed === null && kind !== "manual") {
        return fail(
          "target",
          kind === "habit" ? "Lisa, mitu korda." : "Lisa summa, milleni säästad.",
        );
      }
      goalTarget = parsed ?? 1;
      if (kind === "habit" && !Number.isInteger(goalTarget)) {
        return fail("target", "Harjumuse siht on täisarv.");
      }
      // Säästusiht on üle alguse: uuel eesmärgil praegune saldo, muudetaval see, millest alustati.
      const floor = editing && keepsSource ? editing.start_value : sources.bankBalance;
      if (kind === "savings" && goalTarget <= floor) {
        return fail(
          "target",
          `Siht peab olema üle ${keepsSource ? "algse" : "praeguse"} saldo (${EUROS.format(floor)} €).`,
        );
      }
    }
    // Möödunud tähtaeg jääb muutmisel alles, kui seda ei puututa ja eesmärk ei alusta tänasest uuesti.
    const deadlineChanged = deadline !== (editing?.deadline ?? "");
    if (deadline && deadline < today && (deadlineChanged || !keepsSource)) {
      return fail("deadline", "Tähtaeg ei saa olla minevikus.");
    }

    const fields = {
      title: trimmed,
      area,
      kind,
      source_id: id,
      target: goalTarget,
      deadline: deadline || null,
    };
    const start = option?.start ?? 0;

    if ("onSave" in props) {
      const goal = props.editing;
      if (keepsSource) return props.onSave({ id: goal.id, ...fields });
      // Uus allikas: eesmärk alustab tänasest. Käsitsi jätkab harjumuse ja soovi seisust, euro ja protsent
      // on teises ühikus.
      const carried =
        kind === "manual" && (goal.kind === "habit" || goal.kind === "wish") ? goal.value : 0;
      return props.onSave({
        id: goal.id,
        ...fields,
        start_value: kind === "manual" ? carried : start,
        start_date: today,
        ...(kind === "manual" ? { progress: carried } : {}),
      });
    }

    props.onAdd({ id: newId(), ...fields, start_value: start, start_date: today });
    setTitle("");
    autoTitle.current = null;
    setTarget("");
    setDeadline("");
    setSource("manual");
    setArea("personal");
    setAreaTouched(false);
    setProblem(null);
    titleRef.current?.focus();
  }

  const field = (bad: boolean) =>
    `flex h-9 items-center gap-1.5 rounded-lg border bg-white/[0.04] px-3 text-sm text-foreground transition-colors duration-200 ${
      bad ? "border-destructive/70" : "border-transparent focus-within:border-accent/50"
    }`;

  return (
    <form
      onSubmit={submit}
      noValidate
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && "onCancel" in props) {
          e.preventDefault();
          props.onCancel();
        }
      }}
      className={`rounded-xl border p-1.5 transition-colors duration-200 ${
        editing
          ? "border-[rgb(var(--tone)/0.35)] bg-[rgb(var(--tone)/0.06)]"
          : "border-white/10 bg-white/[0.03] focus-within:border-accent/40"
      }`}
    >
      <div className="flex items-center gap-1.5">
        <label className="flex min-w-0 flex-1 items-center gap-2 pl-2">
          {editing ? (
            <Pencil className="h-4 w-4 shrink-0 text-[rgb(var(--tone))]" aria-hidden />
          ) : (
            <Plus className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          )}
          <span className="sr-only">Eesmärgi nimi</span>
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={MAX_TITLE_LENGTH}
            autoFocus={editing !== null}
            placeholder={editing ? "Eesmärgi nimi" : "Uus eesmärk, nt Jookse poolmaraton"}
            className="h-9 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted/60"
          />
        </label>
        {!editing && (
          <Button type="submit" disabled={!title.trim()} className="h-9 shrink-0">
            Lisa
          </Button>
        )}
      </div>

      {expanded && (
        <div className="animate-rise-in flex flex-wrap items-center gap-1.5 px-1 pb-0.5 pt-1.5 [animation-duration:260ms]">
          <div className="flex flex-wrap gap-1" aria-label="Valdkond" role="group">
            {AREAS.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={area === a.id}
                onClick={() => {
                  setArea(a.id);
                  setAreaTouched(true);
                }}
                style={toneStyle(a.tone)}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-accent-bright/70 ${
                  area === a.id
                    ? "bg-[rgb(var(--tone)/0.16)] text-[rgb(var(--tone))]"
                    : "text-muted hover:bg-white/[0.06] hover:text-foreground"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--tone))]" aria-hidden />
                {a.label}
              </button>
            ))}
          </div>

          {/* Vaikne valik nagu Wishlistis: päris <select> on nähtamatult peal. */}
          <span
            className={`relative flex h-9 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-xs transition-colors duration-200 focus-within:ring-1 focus-within:ring-accent/70 hover:bg-white/[0.06] hover:text-foreground ${
              problem?.field === "source" ? "text-destructive" : "text-muted"
            }`}
          >
            <SourceIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="max-w-[14rem] truncate">{sourceText}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <select
              value={source}
              onChange={(e) => pickSource(e.target.value)}
              aria-label="Kust edenemine tuleb"
              title="Kust edenemine tuleb"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [color-scheme:dark]"
            >
              {editing && currentMissing && (
                <option value={initialSource}>{sourceLine(editing)}</option>
              )}
              <option value="manual">Käsitsi</option>
              <option value="savings">Pangasaldo ({EUROS.format(sources.bankBalance)} €)</option>
              {sources.habits.length > 0 && (
                <optgroup label="Harjumus">
                  {sources.habits.map((h) => (
                    <option key={h.id} value={`habit:${h.id}`}>
                      {h.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {sources.projects.length > 0 && (
                <optgroup label="Projekt">
                  {sources.projects.map((p) => (
                    <option key={p.id} value={`project:${p.id}`}>
                      {p.title} ({Math.floor(p.percent)}%)
                    </option>
                  ))}
                </optgroup>
              )}
              {sources.wishes.length > 0 && (
                <optgroup label="Soov">
                  {sources.wishes.map((w) => (
                    <option key={w.id} value={`wish:${w.id}`}>
                      {w.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </span>

          {needsTarget && (
            <label className={`${field(problem?.field === "target")} w-40`}>
              <span className="shrink-0 text-xs text-muted">
                {kind === "habit" ? "Korda" : "Siht"}
              </span>
              <input
                ref={targetRef}
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value);
                  if (problem?.field === "target") setProblem(null);
                }}
                aria-invalid={problem?.field === "target" || undefined}
                inputMode="decimal"
                placeholder={kind === "manual" ? "1" : kind === "habit" ? "30" : "0"}
                className="w-full min-w-0 bg-transparent text-right tabular-nums outline-none placeholder:text-muted/50"
              />
              {kind === "savings" && (
                <span className="text-muted" aria-hidden>
                  €
                </span>
              )}
            </label>
          )}

          <label className={field(problem?.field === "deadline")}>
            <span className="shrink-0 text-xs text-muted">Tähtaeg</span>
            <input
              type="date"
              value={deadline}
              min={today}
              onChange={(e) => {
                setDeadline(e.target.value);
                if (problem?.field === "deadline") setProblem(null);
              }}
              aria-invalid={problem?.field === "deadline" || undefined}
              className="min-w-0 bg-transparent text-sm tabular-nums text-foreground outline-none [color-scheme:dark]"
            />
          </label>
        </div>
      )}

      {problem && (
        <p role="alert" className="px-2 pb-1 pt-1.5 text-xs text-destructive">
          {problem.text}
        </p>
      )}

      {"onCancel" in props && (
        <div className="flex justify-end gap-1.5 px-1 pb-0.5 pt-1.5">
          <Button type="button" variant="ghost" onClick={props.onCancel} className="h-9">
            Tühista
          </Button>
          <Button type="submit" disabled={!title.trim()} className="h-9">
            Salvesta
          </Button>
        </div>
      )}
    </form>
  );
}
