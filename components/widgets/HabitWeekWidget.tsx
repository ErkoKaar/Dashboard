"use client";

import { Fragment, useRef, useState, type CSSProperties, type SyntheticEvent } from "react";
import { Repeat } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { DrawnCheck } from "@/components/ui/DrawnCheck";
import { Skeleton } from "@/components/ui/Skeleton";
import { TabButton } from "@/components/ui/TabButton";
import { WidgetTitle } from "@/components/ui/WidgetTitle";
import { SegmentedMeter } from "@/components/ui/SegmentedMeter";
import { getCurrentMonthDates, getCurrentWeekDates, todayDate, type WeekDay } from "@/lib/date";
import { habitIcon, habitInitial } from "@/lib/habitIcons";
import { useCountUp } from "@/lib/useCountUp";
import {
  NOTE_MAX_LENGTH,
  useSaveDayNote,
  useToggleHabitLog,
  useWeekHabits,
  useWeekNotes,
  type WeekHabitColumn,
  type WeekHabitGroup,
} from "@/lib/queries/useWeekHabits";

// Habits-vaade: jooksva nädala või kuu tabel. Rida = päev, veerg = habit (alamhabitid ülemise nime
// all), lisaks päeva täituvus ja vaba märkus. Tänast ja möödunud päevi saab märkida, tulevased on lukus.

type Range = "week" | "month";

const RANGE_TITLE: Record<Range, string> = { week: "This week", month: "This month" };

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short" });
const FULL_DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** Kohalik kesköö: "2026-12-07" üksi loetaks UTC-na ja nihkuks läänepoolses ajavööndis eelmisesse päeva. */
const parseDay = (date: string) => new Date(`${date}T00:00:00`);

const percentOf = (done: number, total: number) =>
  total > 0 ? Math.round((done / total) * 100) : 0;

const HEAD =
  "px-2 pb-2.5 align-bottom text-[11px] font-medium uppercase tracking-[0.08em] text-muted";
const CELL = "border-t border-white/[0.06] px-2 py-1";
// Kui tabel ei mahu ära (kitsas ekraan või palju habiteid), keritakse seda külgsuunas ja kuupäev jääb
// paigale. Kattev taust tuleb alles siis, kui tabelit on päriselt keritud (data-scrolled): läbipaistval
// klaasil paistaks ühtlane taust muidu eraldi ribana.
const STICKY = "sticky left-0 z-10 transition-colors duration-200";
const STICKY_BG = "group-data-[scrolled=true]/scroll:bg-[rgb(9_17_22/0.96)]";
const STICKY_BG_TODAY = "group-data-[scrolled=true]/scroll:bg-[rgb(20_28_33/0.97)]";
const TODAY_TONE = "bg-white/[0.045]";

// Veeru toon (rgb kolmik CSS-muutujas --tone): rühma joon, päise ikoon, linnuke ja "Days done". Üksik
// habit on aktsendi tooniga, rühmad saavad järjekorras eri tooni, et naaberrühmad eristuksid.
const SOLO_TONE = "var(--accent-bright-rgb)";
const GROUP_TONES = [
  "167 139 250", // violett
  "var(--positive-rgb)",
  "var(--warning-rgb)",
  "var(--flame-rgb)",
  "244 114 182", // roosa
  "56 189 248", // taevasinine
];

const toneStyle = (tone: string) => ({ "--tone": tone }) as CSSProperties;
// Aktiivne veerg (hiir, fookus või puudutus) saab oma tooni riba päisest jaluseni.
const ACTIVE_BG = "bg-[rgb(var(--tone)/0.08)]";
const EASE_OUT = "ease-[cubic-bezier(0.23,1,0.32,1)]";

/** Habiti veeru id elemendi järgi (päis, lahter, jalus) või null väljaspool habiti veerge. */
const columnOf = (e: SyntheticEvent) =>
  (e.target as Element).closest<HTMLElement>("[data-col]")?.dataset.col ?? null;

/** Habiti id → toon. Rühma toon on tema esimese habiti toon. */
function habitTones(groups: WeekHabitGroup[]): Map<string, string> {
  const tones = new Map<string, string>();
  let parents = 0;
  for (const group of groups) {
    const tone = group.parent ? GROUP_TONES[parents++ % GROUP_TONES.length] : SOLO_TONE;
    for (const habit of group.habits) tones.set(habit.id, tone);
  }
  return tones;
}

export function HabitWeekWidget() {
  const [range, setRange] = useState<Range>("week");
  const days = range === "week" ? getCurrentWeekDates() : getCurrentMonthDates();
  const today = todayDate();

  const { data, isLoading, error } = useWeekHabits(days);
  const notes = useWeekNotes(days);
  const toggle = useToggleHabitLog();
  const saveNote = useSaveDayNote();

  const groups = data?.groups ?? [];
  const columns = groups.flatMap((group) => group.habits);
  const hasParents = groups.some((group) => group.parent);
  const headRows = hasParents ? 2 : 1;
  const tones = habitTones(groups);
  const [scrolled, setScrolled] = useState(false);
  const [activeCol, setActiveCol] = useState<string | null>(null);
  const pickColumn = (e: SyntheticEvent) => setActiveCol(columnOf(e));

  // Seis arvestab ainult kätte jõudnud päevi, muidu oleks esmaspäeval lagi 14%.
  const elapsed = days.filter((day) => day.date <= today);
  const checkIns = elapsed.reduce((sum, day) => sum + (data?.done[day.date]?.length ?? 0), 0);

  return (
    <Card>
      <div className="mb-6 shrink-0">
        {/* Lüliti on omaette real: pealkirja kõrval teeks see vasaku ploki nii laiaks, et skoor murduks
            telefonis uuele reale. */}
        <div className="flex items-center gap-5">
          <WidgetTitle icon={Repeat} href="https://taskzen-phi.vercel.app/tasks/habits">
            Habits
          </WidgetTitle>
          <div className="flex gap-1">
            <TabButton active={range === "week"} onClick={() => setRange("week")}>
              Week
            </TabButton>
            <TabButton active={range === "month"} onClick={() => setRange("month")}>
              Month
            </TabButton>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="font-display text-3xl font-semibold leading-none tracking-[-0.03em] text-foreground [font-stretch:92%] sm:text-4xl">
              {RANGE_TITLE[range]}
            </p>
            <p className="mt-2 font-mono text-xs text-muted">
              {DAY_MONTH.format(parseDay(days[0].date))} –{" "}
              {DAY_MONTH.format(parseDay(days[days.length - 1].date))}
            </p>
          </div>
          {columns.length > 0 && (
            <WeekScore done={checkIns} total={elapsed.length * columns.length} />
          )}
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : error ? (
        <p className="text-sm text-destructive">Habitite laadimine ebaõnnestus.</p>
      ) : columns.length === 0 ? (
        <p className="text-sm text-muted">Aktiivseid habiteid pole.</p>
      ) : (
        <div
          data-scrolled={scrolled}
          onScroll={(e) => setScrolled(e.currentTarget.scrollLeft > 0)}
          className="group/scroll overflow-x-auto"
        >
          {/* Veeru esiletõst ühest kohast: hiir, klaviatuuri fookus ja puudutus (päisel või lahtril)
              valivad veeru, mille ikooni kohale tuleb nimi. */}
          <table
            onMouseOver={pickColumn}
            onFocus={pickColumn}
            onClick={pickColumn}
            onMouseLeave={() => setActiveCol(null)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setActiveCol(null);
            }}
            className="w-full border-separate border-spacing-0 text-sm"
          >
            <thead>
              <tr>
                {/* w-px: kuupäev ja täituvus jäävad sisu laiuseks, ülejäänud ruum läheb märkustele. */}
                <th
                  scope="col"
                  rowSpan={headRows}
                  className={`${HEAD} ${STICKY} ${STICKY_BG} w-px text-left`}
                >
                  Date
                </th>
                <th scope="col" rowSpan={headRows} className={`${HEAD} w-px text-left`}>
                  Progress
                </th>
                {groups.map((group) =>
                  group.parent ? (
                    <th
                      key={group.id}
                      scope="colgroup"
                      colSpan={group.habits.length}
                      style={toneStyle(tones.get(group.habits[0]?.id) ?? SOLO_TONE)}
                      className="px-2 pb-1.5 align-bottom"
                    >
                      <span
                        title={group.name}
                        className="line-clamp-2 border-b border-[rgb(var(--tone)/0.4)] pb-1.5 text-center text-[11px] font-medium uppercase leading-tight tracking-[0.08em] text-[rgb(var(--tone)/0.9)]"
                      >
                        {group.name}
                      </span>
                    </th>
                  ) : (
                    <HabitHead
                      key={group.id}
                      habit={group.habits[0]}
                      tone={SOLO_TONE}
                      active={activeCol === group.habits[0].id}
                      rowSpan={headRows}
                    />
                  ),
                )}
                <th scope="col" rowSpan={headRows} className={`${HEAD} pl-4 text-left`}>
                  Notes
                </th>
              </tr>
              {hasParents && (
                <tr>
                  {groups
                    .filter((group) => group.parent)
                    .flatMap((group) => group.habits)
                    .map((habit) => (
                      <HabitHead
                        key={habit.id}
                        habit={habit}
                        tone={tones.get(habit.id) ?? SOLO_TONE}
                        active={activeCol === habit.id}
                      />
                    ))}
                </tr>
              )}
            </thead>

            {/* key: vaate vahetusel mängivad read sisse uuesti, ka need päevad, mis on mõlemas vaates. */}
            <tbody key={range}>
              {days.map((day, index) => (
                <Fragment key={day.date}>
                  {/* Kuuvaates eraldab nädalaid väike vahe enne iga esmaspäeva. */}
                  {range === "month" && index > 0 && parseDay(day.date).getDay() === 1 && (
                    <tr aria-hidden>
                      <td colSpan={columns.length + 3} className="h-3" />
                    </tr>
                  )}
                  <DayRow
                    day={day}
                    index={index}
                    timing={day.date === today ? "today" : day.date < today ? "past" : "future"}
                    columns={columns}
                    tones={tones}
                    activeCol={activeCol}
                    doneIds={data?.done[day.date] ?? []}
                    note={notes.data?.[day.date] ?? ""}
                    // Kuni märkmed pole kohal, on väli lukus: muidu kirjutaks uus tekst olemasoleva üle.
                    notesReady={notes.isSuccess}
                    onToggle={(habitId, done) => toggle.mutate({ habitId, date: day.date, done })}
                    onSaveNote={(note) => saveNote.mutate({ date: day.date, note })}
                  />
                </Fragment>
              ))}
            </tbody>

            <tfoot>
              <tr>
                <th
                  scope="row"
                  className={`${STICKY} ${STICKY_BG} border-t border-white/10 px-2 pt-3 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted`}
                >
                  Days done
                </th>
                <td className="border-t border-white/10" />
                {columns.map((habit) => {
                  const days = elapsed.filter((day) =>
                    data?.done[day.date]?.includes(habit.id),
                  ).length;
                  return (
                    <td
                      key={habit.id}
                      data-col={habit.id}
                      style={toneStyle(tones.get(habit.id) ?? SOLO_TONE)}
                      className={`rounded-b-lg border-t border-white/10 px-0.5 pb-2 pt-3 text-center font-mono text-xs tabular-nums transition-colors duration-150 ${activeCol === habit.id ? ACTIVE_BG : ""}`}
                    >
                      <span className={days > 0 ? "text-[rgb(var(--tone))]" : "text-muted"}>
                        {days}
                      </span>
                      <span className="text-muted/60">/{elapsed.length}</span>
                    </td>
                  );
                })}
                <td className="border-t border-white/10" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {toggle.error && <p className="mt-3 text-sm text-destructive">Toiming ebaõnnestus.</p>}
      {notes.error && (
        <p className="mt-3 text-sm text-destructive">Märkmete laadimine ebaõnnestus.</p>
      )}
      {saveNote.error && (
        <p className="mt-3 text-sm text-destructive">Märkuse salvestamine ebaõnnestus.</p>
      )}
    </Card>
  );
}

function WeekScore({ done, total }: { done: number; total: number }) {
  const percent = useCountUp(percentOf(done, total));

  return (
    <div className="text-right">
      <p className="font-display text-4xl font-semibold leading-none tracking-[-0.03em] text-foreground [font-stretch:92%] sm:text-5xl">
        <span className="tabular-nums">{Math.round(percent)}</span>
        <span className="ml-0.5 text-2xl text-muted sm:text-3xl">%</span>
      </p>
      <p className="mt-2 font-mono text-xs text-muted">
        {done}/{total} check-ins
      </p>
    </div>
  );
}

interface HabitHeadProps {
  habit: WeekHabitColumn;
  tone: string;
  active: boolean;
  rowSpan?: number;
}

/** Veeru päis: rühma tooni ikoon (või esitäht). Nimi tuleb ikooni kohale, kui veerg on aktiivne;
 *  ekraanilugeja saab nime alati. */
function HabitHead({ habit, tone, active, rowSpan }: HabitHeadProps) {
  const Icon = habitIcon(habit.name);

  return (
    <th
      scope="col"
      rowSpan={rowSpan}
      data-col={habit.id}
      style={toneStyle(tone)}
      className={`w-11 rounded-t-lg px-0.5 pb-2.5 align-bottom transition-colors duration-150 ${active ? ACTIVE_BG : ""}`}
    >
      <span className="sr-only">{habit.name}</span>
      <span aria-hidden className="relative mx-auto flex h-8 w-8">
        <span
          className={`pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 max-w-[14rem] -translate-x-1/2 truncate whitespace-nowrap rounded-md border border-white/10 bg-surface-hover px-2 py-0.5 text-[11px] font-medium leading-4 text-foreground shadow-lg transition-[opacity,transform] duration-150 ${EASE_OUT} ${
            active ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
          }`}
        >
          {habit.name}
        </span>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-[color,background-color,transform] duration-150 ${EASE_OUT} ${
            active
              ? "scale-110 bg-[rgb(var(--tone)/0.22)] text-[rgb(var(--tone))]"
              : "bg-[rgb(var(--tone)/0.1)] text-[rgb(var(--tone)/0.85)]"
          }`}
        >
          {Icon ? (
            <Icon className="h-4 w-4" strokeWidth={2} />
          ) : (
            <span className="font-mono text-xs font-semibold">{habitInitial(habit.name)}</span>
          )}
        </span>
      </span>
    </th>
  );
}

interface DayRowProps {
  day: WeekDay;
  index: number;
  timing: "past" | "today" | "future";
  columns: WeekHabitColumn[];
  tones: Map<string, string>;
  activeCol: string | null;
  doneIds: string[];
  note: string;
  notesReady: boolean;
  onToggle: (habitId: string, done: boolean) => void;
  onSaveNote: (note: string) => void;
}

function DayRow({
  day,
  index,
  timing,
  columns,
  tones,
  activeCol,
  doneIds,
  note,
  notesReady,
  onToggle,
  onSaveNote,
}: DayRowProps) {
  const date = parseDay(day.date);
  const isToday = timing === "today";
  const isFuture = timing === "future";
  const done = columns.filter((habit) => doneIds.includes(habit.id)).length;
  const target = percentOf(done, columns.length);
  const percent = useCountUp(target);
  const dayLabel = FULL_DAY.format(date);
  const tone = isToday ? TODAY_TONE : "";

  return (
    // Viivitusel on lagi, muidu ilmuks kuu viimane rida alles pooleteise sekundi pärast.
    <tr
      className="animate-rise-in"
      style={{ animationDelay: `${80 + Math.min(index, 12) * 45}ms` }}
    >
      <th
        scope="row"
        className={`${CELL} ${STICKY} ${isToday ? `${TODAY_TONE} ${STICKY_BG_TODAY}` : STICKY_BG} whitespace-nowrap rounded-l-xl pr-2 text-left font-normal sm:pr-4`}
      >
        <span className="flex items-center gap-2">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${isToday ? "bg-accent-bright" : "bg-transparent"}`}
            aria-hidden
          />
          <span className={`w-9 font-medium ${isFuture ? "text-muted/60" : "text-foreground"}`}>
            {WEEKDAY.format(date)}
          </span>
          <span className={isFuture ? "text-muted/50" : "text-muted"}>
            {date.getDate()}
            {/* Telefonis jääb kuu ära, et habititele jääks rohkem laiust. */}
            <span className="max-sm:hidden"> {MONTH.format(date)}</span>
          </span>
          {isToday && <span className="sr-only">, täna</span>}
        </span>
      </th>

      <td className={`${CELL} ${tone}`}>
        <div className="flex items-center gap-3">
          <div className="hidden w-36 sm:block">
            <SegmentedMeter
              totalSegments={10}
              segments={[
                { value: done, color: target === 100 ? "var(--positive)" : "var(--accent)" },
                // Hele läbipaistev toon: surface-hover kaoks tänase rea heledamal taustal ära.
                { value: columns.length - done, color: "rgb(255 255 255 / 0.09)" },
              ]}
            />
          </div>
          <span
            className={`w-10 font-mono text-xs tabular-nums ${
              isFuture ? "text-muted/40" : target === 100 ? "text-positive" : "text-foreground"
            }`}
          >
            {isFuture ? "–" : `${Math.round(percent)}%`}
          </span>
        </div>
      </td>

      {columns.map((habit) => {
        const checked = doneIds.includes(habit.id);
        return (
          // !px-0.5: CELL-i px-2 jääks muidu peale ja veerg oleks 56 px, mitte 44.
          <td
            key={habit.id}
            data-col={habit.id}
            style={toneStyle(tones.get(habit.id) ?? SOLO_TONE)}
            className={`${CELL} ${habit.id === activeCol ? ACTIVE_BG : tone} text-center !px-0.5 transition-colors duration-150`}
          >
            <HabitCell
              checked={checked}
              disabled={isFuture}
              label={`${habit.name}, ${dayLabel}`}
              onToggle={() => onToggle(habit.id, !checked)}
            />
          </td>
        );
      })}

      <td className={`${CELL} ${tone} rounded-r-xl pl-2`}>
        <NoteCell
          value={note}
          disabled={isFuture || !notesReady}
          placeholder={isFuture ? "" : "Add a note"}
          label={`Märkus, ${dayLabel}`}
          onSave={onSaveNote}
        />
      </td>
    </tr>
  );
}

interface HabitCellProps {
  checked: boolean;
  disabled: boolean;
  label: string;
  onToggle: () => void;
}

// Nupp on 40 px, nähtav ring 24 px: tihedas ruudustikus peab pihta saama ka sõrmega. Värv tuleb
// veeru --tone'ist. Tulevane päev on ringi asemel täpp, et tühjad ringid ei kordaks ruudustikku.
function HabitCell({ checked, disabled, label, onToggle }: HabitCellProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      // Pikas kuutabelis kerib veerupäis vaatest välja, nimi tuleb siis hiirega peale minnes.
      title={label}
      disabled={disabled}
      onClick={onToggle}
      className="group/cell mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-full outline-none transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-accent-bright/70 enabled:active:scale-90 disabled:cursor-default"
    >
      {disabled && !checked ? (
        <span className="h-1 w-1 rounded-full bg-muted/30" />
      ) : (
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-[color,background-color,border-color,box-shadow] duration-200 ${
            checked
              ? "border-[rgb(var(--tone))] bg-[rgb(var(--tone))] shadow-[0_0_14px_-2px_rgb(var(--tone)/0.55)]"
              : "border-[rgb(var(--tone)/0.4)] group-hover/cell:border-[rgb(var(--tone))]"
          }`}
        >
          {checked && <DrawnCheck className="h-3.5 w-3.5 text-background" />}
        </span>
      )}
    </button>
  );
}

interface NoteCellProps {
  value: string;
  disabled: boolean;
  placeholder: string;
  label: string;
  onSave: (note: string) => void;
}

// Salvestub väljalt lahkudes või Enteriga, Esc taastab salvestatud teksti.
function NoteCell({ value, disabled, placeholder, label, onSave }: NoteCellProps) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  const cancelled = useRef(false);

  // Serveri väärtus muutus (laadimine lõppes, salvestus kärpis tühikud): mustand järgib seda.
  if (value !== synced) {
    setSynced(value);
    setDraft(value);
  }

  function commit() {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (draft.trim() === value) {
      setDraft(value);
      return;
    }
    onSave(draft);
  }

  return (
    <input
      type="text"
      value={draft}
      maxLength={NOTE_MAX_LENGTH}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancelled.current = true;
          setDraft(value);
          e.currentTarget.blur();
        }
      }}
      className="h-9 w-full min-w-[12rem] rounded-lg border border-transparent bg-transparent px-2.5 text-sm text-foreground transition-colors duration-200 placeholder:text-muted/40 focus:border-accent/60 focus:bg-white/[0.06] focus:outline-none enabled:hover:bg-white/[0.04]"
    />
  );
}
