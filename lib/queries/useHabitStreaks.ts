import { useQuery } from "@tanstack/react-query";
import { getTasksClient } from "@/lib/supabase/tasksClient";
import { shiftDate, todayDate } from "@/lib/date";
import { groupTodayHabits, HABIT_COLUMNS } from "@/lib/today";

// Streaks-vidin: iga ülemise habiti järjestikused tehtud päevad. Ülemine habit on päeval tehtud, kui
// kõik tema praegused alamhabitid on tehtud (sama reegel mis Daily score'il). Vahemälus on ka iga
// alamhabiti oma jada (nikotiiniplokk loeb Quit → No nicotine), Streaks-vidin näeb ainult ülemisi.

export const HABIT_STREAKS_KEY = ["habit-streaks"];

/** Verstapostid, mille poole riba täitub; nendeni jõudmine tähistatakse. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 180, 365] as const;

/** Üle aasta, et 365 päeva verstapost oleks saavutatav. Pikem streak näitab akna pikkust. */
const WINDOW_DAYS = 400;
/** Supabase annab päringule kuni 1000 rida (projekti seadetes võib vähem olla). */
const PAGE_SIZE = 1000;
const MAX_PAGES = 50;

/**
 * lit: täna tehtud. at-risk: täna veel tegemata, aga eile oli tehtud, streak katkeb südaööl.
 * cold: käimasolevat streaki pole.
 */
export type StreakState = "lit" | "at-risk" | "cold";

export interface HabitStreak {
  id: string;
  name: string;
  current: number;
  best: number;
  state: StreakState;
  /** Ülemise habiti id alamhabitil, ülemisel habitil null. */
  parentId: string | null;
  /** Alamhabititega habiti päev tuleb alamhabitidest; tema enda linnuke streaki ei muuda. */
  hasChildren: boolean;
  /** Viimane läbitud verstapost (või 0) ja järgmine; järgmine on null pärast viimast. */
  milestone: { from: number; to: number | null };
}

interface LogRow {
  habit_id: string;
  date: string;
}

function milestoneRange(current: number): HabitStreak["milestone"] {
  const to = STREAK_MILESTONES.find((m) => m > current) ?? null;
  const from = [...STREAK_MILESTONES].reverse().find((m) => m <= current) ?? 0;
  return { from, to };
}

/**
 * Tänase linnukese mõju kohe, enne serveri vastust (optimistlik uuendus). Ainult alamhabititeta
 * habitil; rekord võib tagasi võttes jääda hetkeks liiga suureks, kuni päring selle parandab.
 */
export function withStreakToday(
  streaks: HabitStreak[],
  habitId: string,
  done: boolean,
): HabitStreak[] {
  return streaks.map((streak) => {
    if (streak.id !== habitId || streak.hasChildren || done === (streak.state === "lit")) {
      return streak;
    }
    const current = Math.max(0, streak.current + (done ? 1 : -1));
    const state: StreakState = done ? "lit" : current > 0 ? "at-risk" : "cold";
    return {
      ...streak,
      current,
      state,
      best: Math.max(streak.best, current),
      milestone: milestoneRange(current),
    };
  });
}

/** Praegune ja pikim järjestikune jada. Täna tegemata päev streaki veel ei katkesta. */
export function computeStreak(
  done: Set<string>,
  today: string,
  windowStart: string,
): Pick<HabitStreak, "current" | "best" | "state"> {
  const doneToday = done.has(today);
  let current = 0;
  for (
    let day = doneToday ? today : shiftDate(today, -1);
    day >= windowStart && done.has(day);
    day = shiftDate(day, -1)
  ) {
    current++;
  }

  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of [...done].sort()) {
    run = previous !== null && shiftDate(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }

  const state: StreakState = doneToday ? "lit" : current > 0 ? "at-risk" : "cold";
  return { current, best, state };
}

/** Kõik akna logid lehekülgede kaupa. Ainult tühi lehekülg lõpetab: server võib anda vähem kui PAGE_SIZE. */
async function fetchLogs(from: string, to: string): Promise<LogRow[]> {
  const client = getTasksClient();
  const rows: LogRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const offset = rows.length;
    const { data, error } = await client
      .from("habit_logs")
      .select("habit_id, date")
      .gte("date", from)
      .lte("date", to)
      .order("date", { ascending: true })
      .order("habit_id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...(data as LogRow[]));
  }

  return rows;
}

const rootsOnly = (streaks: HabitStreak[]) => streaks.filter((streak) => streak.parentId === null);

/** Vaikimisi ainult ülemised habitid; `withChildren` annab ka alamhabitite jadad. */
export function useHabitStreaks({ withChildren = false }: { withChildren?: boolean } = {}) {
  const today = todayDate();

  return useQuery({
    // Päev on võtmes: üle südaöö lahti olnud leht arvutab uue päeva järgi.
    queryKey: [...HABIT_STREAKS_KEY, today],
    queryFn: async (): Promise<HabitStreak[]> => {
      const windowStart = shiftDate(today, -(WINDOW_DAYS - 1));

      const [{ data: habits, error: habitsError }, logs] = await Promise.all([
        getTasksClient()
          .from("habits")
          .select(HABIT_COLUMNS)
          .is("archived_at", null)
          .order("id", { ascending: true }),
        fetchLogs(windowStart, today),
      ]);

      if (habitsError) throw habitsError;

      const datesByHabit = new Map<string, Set<string>>();
      for (const log of logs) {
        let dates = datesByHabit.get(log.habit_id);
        if (!dates) datesByHabit.set(log.habit_id, (dates = new Set()));
        dates.add(log.date);
      }

      const empty = new Set<string>();
      const toStreak = (
        habit: { id: string; name: string },
        parentId: string | null,
        hasChildren: boolean,
        done: Set<string>,
      ): HabitStreak => {
        const streak = computeStreak(done, today, windowStart);
        return {
          id: habit.id,
          name: habit.name,
          ...streak,
          parentId,
          hasChildren,
          milestone: milestoneRange(streak.current),
        };
      };

      const streaks = groupTodayHabits(habits ?? [], new Set()).flatMap((root) => {
        // Ülemise habiti enda logid ei loe: päev on tehtud, kui kõigil alamhabitidel on logi.
        const childDates = root.children.map((child) => datesByHabit.get(child.id) ?? empty);
        let done: Set<string>;
        if (childDates.length === 0) {
          done = datesByHabit.get(root.id) ?? empty;
        } else {
          const [first, ...rest] = childDates;
          done = new Set([...first].filter((day) => rest.every((dates) => dates.has(day))));
        }

        return [
          toStreak(root, null, root.children.length > 0, done),
          ...root.children.map((child, i) => toStreak(child, root.id, false, childDates[i])),
        ];
      });

      // Pikim käimasolev ees; võrdsete puhul täna tehtud enne ohus olevat, siis rekord.
      const stateOrder: Record<StreakState, number> = { lit: 0, "at-risk": 1, cold: 2 };
      return streaks.sort(
        (a, b) =>
          b.current - a.current ||
          stateOrder[a.state] - stateOrder[b.state] ||
          b.best - a.best ||
          a.name.localeCompare(b.name, "et"),
      );
    },
    select: withChildren ? undefined : rootsOnly,
  });
}
