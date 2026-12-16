"use client";

import { CSSProperties } from "react";
import {
  Activity,
  Bandage,
  Brain,
  CigaretteOff,
  CloudLightning,
  Gauge,
  HeartPulse,
  MoonStar,
  TrainFront,
  Wind,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CheckToggle } from "@/components/ui/CheckToggle";
import { LiveFlame, useFlareKey } from "@/components/ui/LiveFlame";
import { ChecklistRow, checklistTextClass } from "@/components/ui/ChecklistRow";
import { Skeleton } from "@/components/ui/Skeleton";
import { WidgetTitle } from "@/components/ui/WidgetTitle";
import { useHabitStreaks, type HabitStreak, type StreakState } from "@/lib/queries/useHabitStreaks";
import { useToggleHabit } from "@/lib/queries/useTodayHabits";
import { useCountUp } from "@/lib/useCountUp";

// Habits-vaate plokk nikotiinipatjade mahajätmiseks. Puhtaid päevi loeb TaskManageri habit, mille
// nimes on "nikotiin" (või "nicotine"), ka alamhabit (Quit → No nicotine): iga linnuke on üks päev ilma padjata. Rongiliin on vanasõna
// pilt: iga puhas päev viib jaama võrra koju tagasi.

const HABITS_URL = "https://taskzen-phi.vercel.app/tasks/habits";
const HABIT_NAME = /nikotiin|nicotine/i;

const EYEBROW = "text-[11px] font-medium uppercase tracking-[0.08em] text-muted";

const PROVERB: { text: string; tone?: string }[] = [
  { text: "„Kui istud valel rongil," },
  { text: "astu maha esimeses peatuses.", tone: "text-positive" },
  { text: "Mida kauem sõidad, seda pikem ja kallim on tagasisõit.“" },
];
const PROVERB_TEXT = PROVERB.map((part) => part.text).join(" ");
const PROVERB_WORDS = PROVERB.flatMap(({ text, tone }) =>
  text.split(" ").map((word) => ({ word, tone })),
);

interface Station {
  day: number;
  label: string;
  gain: string;
}

// Ajad on tüüpilised, mitte garanteeritud; tekst ütleb seda ise ("tavaliselt"), kus vahe on suur.
const STATIONS: Station[] = [
  { day: 1, label: "1 p", gain: "Esimene päev ilma uue doosita: pulss ja vererõhk rahunevad." },
  {
    day: 3,
    label: "3 p",
    gain: "Nikotiin on kehast väljas ja võõrutuse raskeim osa on tavaliselt läbi.",
  },
  { day: 7, label: "7 p", gain: "Isud tulevad harvem ja lähevad mõne minutiga üle." },
  { day: 14, label: "14 p", gain: "Uni läheb sügavamaks ja keskendumine tuleb tagasi." },
  { day: 30, label: "30 p", gain: "Ärevus ja närvilisus taanduvad, igemed saavad paraneda." },
  { day: 90, label: "Kodu", gain: "Kodus. Päev ei käi enam padjast padjani." },
];

const STOPS: { day: number; label: string }[] = [{ day: 0, label: "Maha" }, ...STATIONS];

/** Rongi koht liinil (0–1). Jaamad on võrdsete vahedega, nende vahel liigub rong päevade järgi. */
function trackProgress(days: number): number {
  const last = STOPS.length - 1;
  if (days >= STOPS[last].day) return 1;
  const next = STOPS.findIndex((stop) => stop.day > days);
  const previous = STOPS[next - 1].day;
  return (next - 1 + (days - previous) / (STOPS[next].day - previous)) / last;
}

interface Harm {
  title: string;
  Icon: LucideIcon;
  /** Ikooni oma liikumine (globals.css), nt kiire süda. */
  motion?: string;
  cost: string;
  gain: string;
}

const HARMS: Harm[] = [
  {
    title: "Halb hingeõhk",
    Icon: Wind,
    cost: "Padi kuivatab suu ja ärritab limaskesta. Lõhn tuleb kaasa igasse vestlusse.",
    gain: "suu niiskus ja hingeõhk taastuvad mõne päevaga.",
  },
  {
    title: "Kiirem südametöö",
    Icon: HeartPulse,
    motion: "heart-race",
    cost: "Pulss tõuseb juba esimestel minutitel ja süda teeb ka istudes rohkem tööd.",
    gain: "puhkepulss langeb tagasi oma tasemele.",
  },
  {
    title: "Kehvem koormustaluvus",
    Icon: Activity,
    cost: "Veresooned tõmbuvad kokku: trennis väsid varem ja taastud aeglasemalt.",
    gain: "trenn tundub kergem.",
  },
  {
    title: "Keskendumisraskused",
    Icon: Brain,
    cost: "Fookus kestab järgmise padjani. Siis võtab isu tähelepanu üle.",
    gain: "keskendumine stabiliseerub paari nädalaga.",
  },
  {
    title: "Uni ja unegraafik",
    Icon: MoonStar,
    cost: "Nikotiin on stimulant: uinumine venib, uni jääb pinnapealseks ja graafik nihkub.",
    gain: "uni süveneb, tavaliselt 2–4 nädalaga.",
  },
  {
    title: "Ärevus",
    Icon: CloudLightning,
    cost: "Padi ei võta ärevust ära. See leevendab ainult eelmise padja võõrutust, mis ärevuse tekitas.",
    gain: "ärevus väheneb, kui võõrutus on läbi.",
  },
  {
    title: "Närvilisus",
    Icon: Zap,
    cost: "Paari tunni tagant algab võõrutus ja sellega ärrituvus.",
    gain: "närvid rahunevad, kui keha enam doosi ei oota.",
  },
  {
    title: "Igemepõletik",
    Icon: Bandage,
    cost: "Padi ärritab iget iga päev samas kohas: põletik ja igeme taandumine.",
    gain: "ärritus paraneb nädalatega.",
  },
  {
    title: "Kõrge vererõhk",
    Icon: Gauge,
    cost: "Iga padi tõstab vererõhku uuesti, päevast päeva.",
    gain: "vererõhk ei saa enam iga päev uusi tõuke.",
  },
];

type DayQuote = { from: number; text: string; author: string; source: string };

// Päeva tsitaat: päevad 1–30 igaüks oma (võõrutus ja harjumus), edasi iga 3 päeva tagant,
// päevast 90 jääb viimane. Sõnastus on Wikiquote'ist või algteksti avalikust tõlkest
// (Long, Gummere, Legge, Ross, Müller), omistus on kontrollitud.
const DAY_QUOTES: DayQuote[] = [
  { from: 1, text: "He who has begun has half done. Dare to be wise; begin!", author: "Horace", source: "Epistles I.2" },
  { from: 2, text: "Impression, wait for me a little. Let me see what you are and what you represent. Let me try you.", author: "Epictetus", source: "Discourses II.18" },
  { from: 3, text: "Be patient and tough; some day this pain will be useful to you.", author: "Ovid", source: "Amores III.11" },
  { from: 4, text: "We suffer more often in imagination than in reality.", author: "Seneca", source: "Letters to Lucilius 13" },
  { from: 5, text: "It is difficulties that show what men are.", author: "Epictetus", source: "Discourses I.24" },
  { from: 6, text: "What does not kill me, makes me stronger.", author: "Friedrich Nietzsche", source: "Twilight of the Idols" },
  { from: 7, text: "Habit is habit, and not to be flung out of the window by any man, but coaxed downstairs one step at a time.", author: "Mark Twain", source: "Pudd'nhead Wilson" },
  { from: 8, text: "Never suffer an exception to occur till the new habit is securely rooted in your life.", author: "William James", source: "The Principles of Psychology" },
  { from: 9, text: "Each lapse is like the letting fall of a ball of string which one is carefully winding up; a single slip undoes more than a great many turns will wind again.", author: "William James", source: "The Principles of Psychology" },
  { from: 10, text: "‘I won’t count this time!’ Well! he may not count it, and a kind Heaven may not count it; but it is being counted none the less.", author: "William James", source: "The Principles of Psychology" },
  { from: 11, text: "Do not feed the habit: throw nothing on it which will increase it.", author: "Epictetus", source: "Discourses II.18" },
  { from: 12, text: "Every habit and faculty is confirmed and strengthened by the corresponding actions.", author: "Epictetus", source: "Discourses II.18" },
  { from: 13, text: "It is not because things are difficult that we do not dare, but because we do not dare, things are difficult.", author: "Seneca", source: "Letters to Lucilius 104" },
  { from: 14, text: "Nothing great is produced suddenly, since not even the grape or the fig is.", author: "Epictetus", source: "Discourses I.15" },
  { from: 15, text: "The tree which fills the arms grew from the tiniest sprout.", author: "Laozi", source: "Tao Te Ching 64" },
  { from: 16, text: "It is by doing just acts that the just man is produced, and by doing temperate acts the temperate man.", author: "Aristotle", source: "Nicomachean Ethics II" },
  { from: 17, text: "Drops of water hollow out a stone.", author: "Ovid", source: "Letters from the Black Sea IV.10" },
  { from: 18, text: "Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts.", author: "Marcus Aurelius", source: "Meditations V.16" },
  { from: 19, text: "Begin at once to live, and count each separate day as a separate life.", author: "Seneca", source: "Letters to Lucilius 101" },
  { from: 20, text: "Every noble work is at first impossible.", author: "Thomas Carlyle", source: "Past and Present" },
  { from: 21, text: "We are what we repeatedly do. Excellence, then, is not an act but a habit.", author: "Will Durant", source: "The Story of Philosophy" },
  { from: 22, text: "Each year one vicious habit rooted out, in time might make the worst man good throughout.", author: "Benjamin Franklin", source: "Poor Richard's Almanack, 1738" },
  { from: 23, text: "That which is an obstacle on the road helps us on this road.", author: "Marcus Aurelius", source: "Meditations V.20" },
  { from: 24, text: "Our greatest glory is not in never falling, but in rising every time we fall.", author: "Oliver Goldsmith", source: "The Citizen of the World" },
  { from: 25, text: "In front of excellence the immortal gods have put sweat, and long and steep is the way to it, and rough at first.", author: "Hesiod", source: "Works and Days" },
  { from: 26, text: "Practice is the best of all instructors.", author: "Publilius Syrus", source: "Maxim 439" },
  { from: 27, text: "Well done is better than well said.", author: "Benjamin Franklin", source: "Poor Richard's Almanack, 1737" },
  { from: 28, text: "First say to yourself what you would be; and then do what you have to do.", author: "Epictetus", source: "Discourses III.23" },
  { from: 29, text: "When a man does not know what harbour he is making for, no wind is the right wind.", author: "Seneca", source: "Letters to Lucilius 71" },
  { from: 30, text: "If you have intermitted thirty days, make a sacrifice to God. For the habit at first begins to be weakened, and then is completely destroyed.", author: "Epictetus", source: "Discourses II.18" },
  { from: 33, text: "Keep the faculty of effort alive in you by a little gratuitous exercise every day.", author: "William James", source: "The Principles of Psychology" },
  { from: 36, text: "Very little is needed to make a happy life.", author: "Marcus Aurelius", source: "Meditations VII.67" },
  { from: 39, text: "Things do not change; we change.", author: "Henry David Thoreau", source: "Walden" },
  { from: 42, text: "Courage is resistance to fear, mastery of fear — not absence of fear.", author: "Mark Twain", source: "Pudd'nhead Wilson" },
  { from: 45, text: "If we have our own why in life, we shall get along with almost any how.", author: "Friedrich Nietzsche", source: "Twilight of the Idols" },
  { from: 48, text: "As long as you live, keep learning how to live.", author: "Seneca", source: "Letters to Lucilius 76" },
  { from: 51, text: "Wipe out the imagination. Stop pulling the strings. Confine thyself to the present.", author: "Marcus Aurelius", source: "Meditations VII.29" },
  { from: 54, text: "One who, as often as he falls, rises again with greater defiance than ever.", author: "Seneca", source: "Letters to Lucilius 13" },
  { from: 57, text: "No longer talk at all about the kind of man that a good man ought to be, but be such.", author: "Marcus Aurelius", source: "Meditations X.16" },
  { from: 60, text: "Character is destiny.", author: "Heraclitus", source: "Fragment 119" },
  { from: 63, text: "He who overcomes others is strong; he who overcomes himself is mighty.", author: "Laozi", source: "Tao Te Ching 33" },
  { from: 66, text: "There is a victory and defeat — the first and best of victories, the lowest and worst of defeats — which each man gains or sustains at the hands, not of another, but of himself.", author: "Plato", source: "Laws I" },
  { from: 69, text: "If one advances confidently in the direction of his dreams, and endeavors to live the life which he has imagined, he will meet with a success unexpected in common hours.", author: "Henry David Thoreau", source: "Walden" },
  { from: 72, text: "Everybody thinks of changing humanity, and nobody thinks of changing himself.", author: "Leo Tolstoy", source: "Three Methods of Reform" },
  { from: 75, text: "Do not act as if thou wert going to live ten thousand years. Death hangs over thee. While thou livest, while it is in thy power, be good.", author: "Marcus Aurelius", source: "Meditations IV.17" },
  { from: 78, text: "One swallow does not make a summer, nor does one day; and so too one day, or a short time, does not make a man blessed and happy.", author: "Aristotle", source: "Nicomachean Ethics I" },
  { from: 81, text: "Seize the very first possible opportunity to act on every resolution you make.", author: "William James", source: "The Principles of Psychology" },
  { from: 84, text: "The journey of a thousand li commenced with a single step.", author: "Laozi", source: "Tao Te Ching 64" },
  { from: 87, text: "But when you come to the top, then it is easy, even though it is hard.", author: "Hesiod", source: "Works and Days" },
  { from: 90, text: "If one man conquer in battle a thousand times thousand men, and if another conquer himself, he is the greatest of conquerors.", author: "The Buddha", source: "Dhammapada 103" },
];

function dayQuote(day: number): DayQuote {
  return DAY_QUOTES.reduce((quote, entry) => (day >= entry.from ? entry : quote), DAY_QUOTES[0]);
}

const ROW_HINT: Record<StreakState, string> = {
  lit: "Tänane jaam on käes.",
  "at-risk": "Märgi enne südaööd, muidu katkeb jada.",
  cold: "Esimene linnuke alustab tagasisõitu.",
};

function Counter({ streak }: { streak: HabitStreak }) {
  const toggle = useToggleHabit();
  const count = Math.round(useCountUp(streak.current, 900));
  const flareKey = useFlareKey(streak);
  const { current, state } = streak;
  const done = state === "lit";
  /** Mitmes päev täna on: täna märgitud päev on jadas juba sees, märkimata päev tuleb järgmisena. */
  const day = done ? current : current + 1;
  const quote = dayQuote(day);

  return (
    <div className="flex h-full flex-col">
      <p className="flex items-baseline gap-3">
        <span className="sr-only">{current} päeva ilma nikotiinipadjata</span>
        <span
          className={`font-display text-7xl font-semibold leading-[0.85] tracking-[-0.04em] tabular-nums transition-colors duration-500 sm:text-8xl ${
            state === "cold" ? "text-muted/50" : "text-foreground"
          }`}
          aria-hidden
        >
          {count}
        </span>
        <span
          key={flareKey}
          className={`flex ${flareKey > 0 ? "flame-flare" : ""}`}
          aria-hidden
        >
          <LiveFlame state={state} size="xl" />
        </span>
        <span className="text-sm text-muted" aria-hidden>
          {current === 1 ? "päev ilma padjata" : "päeva ilma padjata"}
        </span>
      </p>
      {/* Ohus jada hoiatus on linnukese rea vihjes (ROW_HINT). */}
      <figure key={day} className="day-line mt-5 border-l-2 border-positive/60 pl-4">
        <p className="font-mono text-xs text-positive">Päev {day}</p>
        <blockquote className="mt-1.5 text-pretty font-display text-base font-medium leading-snug tracking-[-0.01em] text-foreground sm:text-lg">
          {/* Avajutumärk ripub vasakule, et tekst jääks „Päev N“ joonele. */}
          <span className="-ml-[0.42em] text-positive" aria-hidden>
            “
          </span>
          {quote.text}
          <span className="text-positive" aria-hidden>
            ”
          </span>
        </blockquote>
        <figcaption className="mt-2 text-xs text-muted">
          {quote.author}, <cite className="not-italic text-muted/70">{quote.source}</cite>
        </figcaption>
      </figure>

      <div className="mt-5 lg:mt-auto lg:pt-5">
        {streak.hasChildren ? (
          <p className="text-xs text-muted">
            „{streak.name}“ päev tuleb alamhabitidest: märgi need Habits-tabelis.
          </p>
        ) : (
          <ChecklistRow
            done={done}
            leading={
              <CheckToggle
                checked={done}
                onChange={() => toggle.mutate({ habitId: streak.id, done: !done })}
                aria-label="Täna ei võtnud padja"
              />
            }
          >
            <span className={checklistTextClass(done)}>Täna ei võtnud padja</span>
            <span className="block text-xs text-muted">{ROW_HINT[state]}</span>
          </ChecklistRow>
        )}
      </div>
    </div>
  );
}

function MissingHabit() {
  return (
    <div>
      <p className="font-display text-7xl font-semibold leading-[0.85] tracking-[-0.04em] text-muted/40 sm:text-8xl">
        0
      </p>
      <p className="mt-4 text-sm text-foreground/80">
        Lisa TaskManageris habit, mille nimes on „nicotine“ või „nikotiin“ (nt Quit → No nicotine).
        Siis on iga linnuke üks puhas päev ja rong hakkab koju sõitma.
      </p>
      <a
        href={HABITS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex text-sm font-medium text-accent transition-colors duration-200 hover:text-accent-bright"
      >
        Ava habitid
      </a>
    </div>
  );
}

function Proverb() {
  return (
    <figure>
      <blockquote className="text-balance font-display text-2xl font-medium leading-[1.15] tracking-[-0.02em] text-foreground sm:text-[2rem]">
        <span className="sr-only">{PROVERB_TEXT}</span>
        <span aria-hidden>
          {PROVERB_WORDS.map(({ word, tone }, i) => (
            <span key={i}>
              {i > 0 && " "}
              <span
                className={`proverb-word inline-block ${tone ?? ""}`}
                style={{ "--w": i } as CSSProperties}
              >
                {word}
              </span>
            </span>
          ))}
        </span>
      </blockquote>
      <figcaption className="mt-2 text-xs text-muted">Vanasõna</figcaption>
    </figure>
  );
}

function TrainLine({ days, moving }: { days: number; moving: boolean }) {
  const progress = trackProgress(days);
  const next = STATIONS.find((station) => station.day > days) ?? null;
  const last = STOPS.length - 1;

  return (
    <div className="mt-8">
      <p className="sr-only">
        {next
          ? `Järgmine jaam ${next.day} päeva, veel ${next.day - days}: ${next.gain}`
          : "Kõik jaamad läbitud."}
      </p>
      <div className="relative h-10" aria-hidden>
        <span className="rail-ties absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2" />
        <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-white/[0.08]" />
        <span
          className="track-fill absolute inset-x-0 top-1/2 -mt-px h-0.5 origin-left rounded-full bg-gradient-to-r from-accent to-positive"
          style={{ "--fill": progress } as CSSProperties}
        />
        {STOPS.map((stop, i) => {
          const passed = days >= stop.day;
          const isNext = next?.day === stop.day;
          return (
            <span
              key={stop.day}
              className="absolute top-1/2"
              style={{ left: `${(i / last) * 100}%` }}
            >
              <span
                className={`station absolute left-0 top-0 block h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${
                  passed
                    ? "scale-100 border-positive bg-positive"
                    : isNext
                      ? "scale-100 border-positive/70 bg-background"
                      : "scale-75 border-white/20 bg-background"
                }`}
              >
                {isNext && (
                  <span className="station-ping absolute -inset-1 rounded-full border border-positive/60" />
                )}
              </span>
            </span>
          );
        })}
        <span
          className="train-move pointer-events-none absolute inset-0"
          style={{ "--progress": progress } as CSSProperties}
        >
          <span className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <span
              className={`flex h-7 items-center rounded-full bg-foreground px-2 text-background shadow-[0_6px_18px_-6px_rgb(var(--positive-rgb)/0.7)] ${
                moving ? "train-bob" : ""
              }`}
            >
              <TrainFront className="h-3.5 w-3.5" />
            </span>
          </span>
        </span>
      </div>

      <div className="relative h-4" aria-hidden>
        {STOPS.map((stop, i) => {
          const edge = i === 0 ? "translate-x-0" : i === last ? "-translate-x-full" : "-translate-x-1/2";
          const tone =
            next?.day === stop.day
              ? "text-foreground"
              : days >= stop.day
                ? "text-positive"
                : "text-muted/70";
          return (
            <span
              key={stop.day}
              className={`absolute top-0 whitespace-nowrap font-mono text-[10px] transition-colors duration-300 ${edge} ${tone}`}
              style={{ left: `${(i / last) * 100}%` }}
            >
              {stop.label}
            </span>
          );
        })}
      </div>

      {/* Kitsal ekraanil: silt ja "veel N p" üleval, tekst täislaiuses all; laiemal ühes reas. */}
      <div
        className="mt-5 flex flex-wrap items-start gap-x-3 gap-y-1.5 rounded-xl bg-white/[0.03] px-3.5 py-3 ring-1 ring-inset ring-white/[0.06]"
        aria-hidden
      >
        <span className="mt-px shrink-0 font-mono text-xs text-positive">
          {next ? `Järgmine jaam · ${next.day} p` : "Kodus"}
        </span>
        <p className="order-last w-full text-sm leading-snug text-foreground/85 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
          {next ? next.gain : "Iga päev siit edasi hoiab sind kodus."}
        </p>
        {next && (
          <span className="ml-auto mt-px shrink-0 font-mono text-xs text-muted sm:ml-0">
            veel {next.day - days} p
          </span>
        )}
      </div>
    </div>
  );
}

function HarmCard({ harm, index }: { harm: Harm; index: number }) {
  const { Icon } = harm;
  return (
    // Fookuseeritav, et puuteekraanil (hoverit pole) avaks puudutus "Kui lõpetad" poole.
    <li
      tabIndex={0}
      className="harm-card relative overflow-hidden rounded-2xl bg-white/[0.025] p-4 outline-none ring-1 ring-inset ring-white/[0.06] focus-visible:ring-accent/60"
      style={{ "--i": index } as CSSProperties}
    >
      <div className="flex items-center gap-3">
        <span className="harm-icon grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-destructive/[0.09] text-destructive ring-1 ring-inset ring-destructive/20">
          <Icon className={`h-[18px] w-[18px] ${harm.motion ?? ""}`} aria-hidden />
        </span>
        <h4 className="text-sm font-semibold text-foreground">{harm.title}</h4>
      </div>
      <div className="mt-3 grid text-[13px] leading-snug">
        <p className="harm-cost text-muted [grid-area:1/1]">{harm.cost}</p>
        <p className="harm-gain text-positive [grid-area:1/1]">
          <span className="font-semibold">Kui lõpetad:</span> {harm.gain}
        </p>
      </div>
    </li>
  );
}

export function NicotineWidget() {
  const { data, isLoading, error } = useHabitStreaks({ withChildren: true });
  const streak = data?.find((s) => HABIT_NAME.test(s.name));

  return (
    <Card>
      <div className="mb-6 flex shrink-0 items-center justify-between">
        <WidgetTitle icon={CigaretteOff} href={HABITS_URL}>
          Nikotiinivaba
        </WidgetTitle>
        {streak && streak.best > 0 && (
          <span className="font-mono text-xs text-muted">rekord {streak.best} p</span>
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <section className="lg:col-span-4">
          {isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : error ? (
            <p className="text-sm text-destructive">Puhaste päevade laadimine ebaõnnestus.</p>
          ) : streak ? (
            <Counter streak={streak} />
          ) : (
            <MissingHabit />
          )}
        </section>
        <section className="lg:col-span-8">
          <Proverb />
          <TrainLine days={streak?.current ?? 0} moving={streak?.state === "lit"} />
        </section>
      </div>

      <div className="mt-8 border-t border-white/[0.06] pt-6">
        <h3 className={EYEBROW}>Mida iga padi sulle maksab</h3>
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-3">
          {HARMS.map((harm, i) => (
            <HarmCard key={harm.title} harm={harm} index={i} />
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-muted/80">
          Hiirega üle või puudutusega näed, mida tagasi saad. Ajad on tüüpilised, mitte lubadus.
        </p>
      </div>
    </Card>
  );
}
