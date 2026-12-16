import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getTasksClient } from "@/lib/supabase/tasksClient";
import { todayDate } from "@/lib/date";
import { groupTodayHabits, HABIT_COLUMNS, type TodayHabit } from "@/lib/today";
import { WEEK_HABITS_KEY } from "@/lib/queries/useWeekHabits";
import { HABIT_STREAKS_KEY } from "@/lib/queries/useHabitStreaks";

export type { TodayHabit };

const TODAY_HABITS_KEY = ["today-habits"];

export function useTodayHabits() {
  return useQuery({
    queryKey: TODAY_HABITS_KEY,
    queryFn: async (): Promise<TodayHabit[]> => {
      const client = getTasksClient();
      const today = todayDate();

      const [{ data: habits, error: habitsError }, { data: logs, error: logsError }] =
        await Promise.all([
          client
            .from("habits")
            .select(HABIT_COLUMNS)
            .is("archived_at", null)
            .order("id", { ascending: true }),
          client.from("habit_logs").select("habit_id").eq("date", today),
        ]);

      if (habitsError) throw habitsError;
      if (logsError) throw logsError;

      return groupTodayHabits(habits ?? [], new Set((logs ?? []).map((log) => log.habit_id)));
    },
  });
}

export function useToggleHabit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ habitId, done }: { habitId: string; done: boolean }) => {
      const client = getTasksClient();
      const today = todayDate();

      const { error } = done
        ? await client.from("habit_logs").insert({ habit_id: habitId, date: today })
        : await client.from("habit_logs").delete().eq("habit_id", habitId).eq("date", today);

      if (error) throw error;
    },
    onSuccess: () => {
      // Habits-vaate nädalatabel ja Streaks loevad samu logisid.
      queryClient.invalidateQueries({ queryKey: WEEK_HABITS_KEY });
      queryClient.invalidateQueries({ queryKey: HABIT_STREAKS_KEY });
      return queryClient.invalidateQueries({ queryKey: TODAY_HABITS_KEY });
    },
  });
}
