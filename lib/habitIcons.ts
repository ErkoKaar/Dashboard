import {
  BedDouble,
  BookOpen,
  Brain,
  ChessKnight,
  CigaretteOff,
  Dumbbell,
  EyeOff,
  Fish,
  FlaskConical,
  Footprints,
  GlassWater,
  Languages,
  Leaf,
  PersonStanding,
  Pill,
  Puzzle,
  SearchCheck,
  ShieldCheck,
  Smartphone,
  Sun,
  TvMinimalPlay,
  type LucideIcon,
} from "lucide-react";

// Habiti ikoon nime järgi (Habits-tabeli veerupäis). Esimene sobiv reegel võidab, seega kitsam enne
// laiemat: male nuputamine enne malet, D-vitamiin enne vitamiine. Uus habit: lisa üks rida.
const RULES: [RegExp, LucideIcon][] = [
  [/nicotine|nikotiin|snus|pouch/i, CigaretteOff],
  [/porn/i, EyeOff],
  [/shorts|reels|tiktok/i, TvMinimalPlay],
  [/phone|telefon/i, Smartphone],
  [/puzzle|nuputa/i, Puzzle],
  [/chess|\bmale\b/i, ChessKnight],
  [/\bcve\b|security|turva/i, ShieldCheck],
  [/\bseo\b/i, SearchCheck],
  [/vitamin d|d-?vitamii?n/i, Sun],
  [/creatine|kreatiin/i, FlaskConical],
  [/omega|magnesium|kalaõli|fish oil/i, Fish],
  [/vitamin|vitamiin|supplement|toidulisa/i, Pill],
  [/neurovizr|meditat|mindful/i, Brain],
  [/walk|jalutus|steps|sammu/i, Footprints],
  [/stretch|venit/i, PersonStanding],
  [/exercise|push-?up|pull-?up|gym|workout|trenn|jõusaal/i, Dumbbell],
  [/\btea\b|\btee\b|peppermint|piparmünt/i, Leaf],
  [/water|\bvesi\b|\bvett\b/i, GlassWater],
  [/\bread|book|pages|\bloe/i, BookOpen],
  [/spanish|english|language|\bkeel|duolingo/i, Languages],
  [/\bbed\b|sleep|\buni\b|voodi/i, BedDouble],
];

/** Nimele sobiv ikoon või null (siis näita esitähte, habitInitial). */
export function habitIcon(name: string): LucideIcon | null {
  return RULES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/** Esimene täht või number nimes; emoji, kirjavahemärgid ja eitus ("No sugar" → S) jäävad vahele. */
export function habitInitial(name: string): string {
  const subject = name.replace(/^\s*(no|ei)\s+/i, "");
  const char = [...subject].find((ch) => /\d/.test(ch) || ch.toLowerCase() !== ch.toUpperCase());
  return char?.toUpperCase() ?? "?";
}
