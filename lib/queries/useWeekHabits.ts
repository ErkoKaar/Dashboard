import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getTasksClient } from "@/lib/supabase/tasksClient";
import type { WeekDay } from "@/lib/date";
import { groupTodayHabits, HABIT_COLUMNS } from "@/lib/today";
import { HABIT_STREAKS_KEY } from "@/lib/queries/useHabitStreaks";

// Habits-vaate tabel: aktiivsed habitid veergudena, päevade vahemiku (jooksev nädal või kuu) logid ja
// päevamärkmed. Märkmed on eraldi päring (tabel supabase/habit_day_notes.sql), et nende viga tabelit
// ei peataks. Nädal ja kuu on eraldi vahemälus, muudatused kirjutatakse mõlemasse.

export const WEEK_HABITS_KEY = ["week-habits"];
const WEEK_NOTES_KEY = ["week-habit-notes"];
const TOGGLE_KEY = ["toggle-habit-log"];

/** Sama piir mis andmebaasi check'is. */
export const NOTE_MAX_LENGTH = 500;

export interface WeekHabitColumn {
  id: string;
  name: string;
}

/** Ülemine habit oma alamhabitidega; ilma alamhabitideta habit on iseenda ainus veerg (parent = false). */
export interface WeekHabitGroup {
  id: string;
  name: string;
  parent: boolean;
  habits: WeekHabitColumn[];
}

export interface WeekHabits {
  groups: WeekHabitGroup[];
  /** Kuupäev → sel päeval logitud veergude id-d. */
  done: Record<string, string[]>;
}

/** `days`: järjestikused päevad, nt getCurrentWeekDates() või getCurrentMonthDates(). */
export function useWeekHabits(days: WeekDay[]) {
  const start = days[0].date;
  const end = days[days.length - 1].date;

  return useQuery({
    queryKey: [...WEEK_HABITS_KEY, start, end],
    queryFn: async (): Promise<WeekHabits> => {
      const client = getTasksClient();

      const [{ data: habits, error: habitsError }, { data: logs, error: logsError }] =
        await Promise.all([
          client
            .from("habits")
            .select(HABIT_COLUMNS)
            .is("archived_at", null)
            .order("id", { ascending: true }),
          client.from("habit_logs").select("habit_id, date").gte("date", start).lte("date", end),
        ]);

      if (habitsError) throw habitsError;
      if (logsError) throw logsError;

      // Sama rühmitus mis Personali vidinas: alamhabitid ülemise all, ülemist ennast ei logita.
      const groups: WeekHabitGroup[] = groupTodayHabits(habits ?? [], new Set()).map((root) => ({
        id: root.id,
        name: root.name,
        parent: root.children.length > 0,
        habits: (root.children.length > 0 ? root.children : [root]).map(({ id, name }) => ({
          id,
          name,
        })),
      }));

      // Arhiveeritud habitite ja ülemiste habitite juhuslikud logid ei lähe arvesse.
      const columnIds = new Set(groups.flatMap((group) => group.habits.map((habit) => habit.id)));
      const done: Record<string, string[]> = {};
      for (const log of logs ?? []) {
        if (!columnIds.has(log.habit_id)) continue;
        (done[log.date] ??= []).push(log.habit_id);
      }

      return { groups, done };
    },
  });
}

function withCell(data: WeekHabits, habitId: string, date: string, done: boolean): WeekHabits {
  const others = (data.done[date] ?? []).filter((id) => id !== habitId);
  return { ...data, done: { ...data.done, [date]: done ? [...others, habitId] : others } };
}

interface ToggleHabitLog {
  habitId: string;
  date: string;
  done: boolean;
}

export function useToggleHabitLog() {
  const queryClient = useQueryClient();
  const filter = { queryKey: WEEK_HABITS_KEY };

  return useMutation({
    mutationKey: TOGGLE_KEY,
    mutationFn: async ({ habitId, date, done }: ToggleHabitLog) => {
      const client = getTasksClient();
      // Upsert, mitte insert: teises aknas juba logitud päev ei anna viga.
      const { error } = done
        ? await client
            .from("habit_logs")
            .upsert(
              { habit_id: habitId, date },
              { onConflict: "habit_id,date", ignoreDuplicates: true },
            )
        : await client.from("habit_logs").delete().eq("habit_id", habitId).eq("date", date);

      if (error) throw error;
    },
    onMutate: async ({ habitId, date, done }) => {
      await queryClient.cancelQueries(filter);
      queryClient.setQueriesData<WeekHabits>(
        filter,
        (data) => data && withCell(data, habitId, date, done),
      );
    },
    // Tagasi pööratakse ainult see lahter: hetktõmmise taastamine kustutaks teised pooleli klõpsud.
    onError: (_error, { habitId, date, done }) => {
      queryClient.setQueriesData<WeekHabits>(
        filter,
        (data) => data && withCell(data, habitId, date, !done),
      );
    },
    onSettled: () => {
      // Mitu klõpsu järjest: uuesti laaditakse alles pärast viimast, muidu kirjutaks vahepealne
      // vastus veel salvestamata linnukesed korraks üle.
      if (queryClient.isMutating({ mutationKey: TOGGLE_KEY }) > 1) return;
      queryClient.invalidateQueries(filter);
      queryClient.invalidateQueries({ queryKey: ["today-habits"] });
      queryClient.invalidateQueries({ queryKey: ["weekly-habit-stats"] });
      queryClient.invalidateQueries({ queryKey: HABIT_STREAKS_KEY });
    },
  });
}

export function useWeekNotes(days: WeekDay[]) {
  const start = days[0].date;
  const end = days[days.length - 1].date;

  return useQuery({
    queryKey: [...WEEK_NOTES_KEY, start, end],
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await getTasksClient()
        .from("habit_day_notes")
        .select("date, note")
        .gte("date", start)
        .lte("date", end);

      if (error) throw error;
      return Object.fromEntries((data ?? []).map((row) => [row.date, row.note]));
    },
  });
}

export function useSaveDayNote() {
  const queryClient = useQueryClient();

  return useMutation({
    /** Tagastab salvestatud kuju (kärbitud); tühi märkus kustutab rea. */
    mutationFn: async ({ date, note }: { date: string; note: string }): Promise<string> => {
      const client = getTasksClient();
      const { data: sessionData } = await client.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId) throw new Error("Pole sisse logitud");

      const trimmed = note.trim().slice(0, NOTE_MAX_LENGTH);
      const { error } = trimmed
        ? await client
            .from("habit_day_notes")
            .upsert(
              { user_id: userId, date, note: trimmed, updated_at: new Date().toISOString() },
              { onConflict: "user_id,date" },
            )
        : await client.from("habit_day_notes").delete().eq("user_id", userId).eq("date", date);

      if (error) throw error;
      return trimmed;
    },
    onSuccess: (saved, { date }) => {
      queryClient.setQueriesData<Record<string, string>>(
        { queryKey: WEEK_NOTES_KEY },
        (notes) => notes && { ...notes, [date]: saved },
      );
    },
  });
}
