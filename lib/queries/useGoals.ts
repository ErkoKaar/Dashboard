import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getFinanceClient } from "@/lib/supabase/financeClient";
import { getTasksClient } from "@/lib/supabase/tasksClient";

// Goals-vaade. Eesmärgid on TaskManageri projekti tabelis goals (supabase/goals.sql). Käsitsi eesmärgi
// edenemine on veerus progress, teiste oma loetakse allikast: harjumuse märkimised (habit_logs), pangasaldo
// ja soovid (FinanceTracker), projekti tehtud ülesanded.

export type GoalArea = "health" | "money" | "work" | "personal";
export type GoalKind = "manual" | "habit" | "savings" | "project" | "wish";

export interface GoalRow {
  id: string;
  title: string;
  area: GoalArea;
  kind: GoalKind;
  source_id: string | null;
  target: number;
  /** Ainult käsitsi eesmärgil. */
  progress: number;
  /** Seis loomise hetkel, graafik algab siit. */
  start_value: number;
  start_date: string;
  deadline: string | null;
  created_at: string;
}

export interface Goal extends GoalRow {
  /** Edenemine samas ühikus kui target. */
  value: number;
  /** Allika nimi (harjumus, projekt, soov); null käsitsi ja säästueesmärgil või kui allikas on kustutatud. */
  sourceName: string | null;
  sourceMissing: boolean;
}

export interface GoalSources {
  habits: { id: string; name: string }[];
  projects: { id: string; title: string; percent: number }[];
  wishes: { id: string; name: string }[];
  bankBalance: number;
}

export interface GoalsData {
  goals: Goal[];
  sources: GoalSources;
}

export type NewGoal = Pick<
  GoalRow,
  | "id"
  | "title"
  | "area"
  | "kind"
  | "source_id"
  | "target"
  | "start_value"
  | "start_date"
  | "deadline"
>;

/** Muudetud väljad. Allika vahetusel alustab eesmärk tänasest: kaasa tulevad start_value, start_date ja
 *  käsitsi eesmärgil progress. */
export type GoalEdit = Pick<
  GoalRow,
  "id" | "title" | "area" | "kind" | "source_id" | "target" | "deadline"
> &
  Partial<Pick<GoalRow, "start_value" | "start_date" | "progress">>;

const GOALS_KEY = ["goals"];
const PROGRESS_KEY = ["goals", "progress"];
const COLUMNS =
  "id, title, area, kind, source_id, target, progress, start_value, start_date, deadline, created_at";
export const MAX_TITLE_LENGTH = 120;

async function rows<T>(query: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}
const none = <T>() => Promise.resolve([] as T[]);

interface HabitRow {
  id: string;
  name: string;
  parent_id: string | null;
}
interface ProjectRow {
  id: string;
  title: string;
  completed_at: string | null;
}
interface WishRow {
  id: string;
  name: string;
  bought_at: string | null;
}

async function fetchGoals(): Promise<GoalsData> {
  const tasks = getTasksClient();
  const finance = getFinanceClient();

  const [goalRows, habits, openProjects, openWishes, banks] = await Promise.all([
    rows<GoalRow>(tasks.from("goals").select(COLUMNS).order("created_at", { ascending: true })),
    rows<HabitRow>(tasks.from("habits").select("id, name, parent_id").is("archived_at", null)),
    rows<ProjectRow>(
      tasks
        .from("projects")
        .select("id, title, completed_at")
        .is("completed_at", null)
        .order("sort_order", { ascending: true }),
    ),
    rows<WishRow>(
      finance
        .from("wishlist_items")
        .select("id, name, bought_at")
        .is("bought_at", null)
        .order("created_at", { ascending: false }),
    ),
    rows<{ balance: number | null }>(finance.from("bank_connections").select("balance")),
  ]);

  // Numbrilised veerud võivad tulla ka stringina.
  const goals = goalRows.map((g) => ({
    ...g,
    target: Number(g.target),
    progress: Number(g.progress),
    start_value: Number(g.start_value),
  }));
  const sourceIds = (kind: GoalKind) =>
    goals.flatMap((g) => (g.kind === kind && g.source_id ? [g.source_id] : []));

  // Lõpetatud projektid ja ostetud soovid tulevad eraldi, ainult need, millele mõni eesmärk viitab.
  const openProjectIds = new Set(openProjects.map((p) => p.id));
  const closedProjectIds = sourceIds("project").filter((id) => !openProjectIds.has(id));
  const openWishIds = new Set(openWishes.map((w) => w.id));
  const boughtWishIds = sourceIds("wish").filter((id) => !openWishIds.has(id));
  const habitGoals = goals.flatMap((g) =>
    g.kind === "habit" && g.source_id ? [{ ...g, habitId: g.source_id }] : [],
  );
  const projectIds = [...openProjectIds, ...closedProjectIds];

  const [closedProjects, projectTasks, boughtWishes, ...habitLogs] = await Promise.all([
    closedProjectIds.length
      ? rows<ProjectRow>(
          tasks.from("projects").select("id, title, completed_at").in("id", closedProjectIds),
        )
      : none<ProjectRow>(),
    projectIds.length
      ? rows<{ project_id: string; completed_at: string | null }>(
          tasks
            .from("project_tasks")
            .select("project_id, completed_at")
            .in("project_id", projectIds),
        )
      : none<{ project_id: string; completed_at: string | null }>(),
    boughtWishIds.length
      ? rows<WishRow>(
          finance.from("wishlist_items").select("id, name, bought_at").in("id", boughtWishIds),
        )
      : none<WishRow>(),
    // Iga harjumuse eesmärk eraldi: ühe päringu 1000 rea piir ei jagune siis mitme harjumuse vahel.
    ...habitGoals.map((g) =>
      rows<{ habit_id: string }>(
        tasks
          .from("habit_logs")
          .select("habit_id")
          .eq("habit_id", g.habitId)
          .gte("date", g.start_date),
      ),
    ),
  ]);

  const taskStats = new Map<string, { done: number; total: number }>();
  for (const t of projectTasks) {
    const stats = taskStats.get(t.project_id) ?? { done: 0, total: 0 };
    stats.total += 1;
    if (t.completed_at) stats.done += 1;
    taskStats.set(t.project_id, stats);
  }
  const percentOf = (project: ProjectRow) => {
    if (project.completed_at) return 100;
    const stats = taskStats.get(project.id);
    return stats && stats.total > 0 ? (stats.done / stats.total) * 100 : 0;
  };

  const habitNames = new Map(habits.map((h) => [h.id, h.name]));
  const projects = new Map([...openProjects, ...closedProjects].map((p) => [p.id, p]));
  const wishes = new Map([...openWishes, ...boughtWishes].map((w) => [w.id, w]));
  const logCounts = new Map(habitGoals.map((g, i) => [g.id, habitLogs[i].length]));
  const bankBalance = banks.reduce((sum, row) => sum + Number(row.balance ?? 0), 0);

  function resolve(goal: GoalRow): Pick<Goal, "value" | "sourceName" | "sourceMissing"> {
    const id = goal.source_id ?? "";
    switch (goal.kind) {
      case "habit": {
        // Arhiveeritud harjumuse märkimised loevad edasi, puudub ainult nimi.
        const name = habitNames.get(id) ?? null;
        return {
          value: logCounts.get(goal.id) ?? 0,
          sourceName: name,
          sourceMissing: name === null,
        };
      }
      case "savings":
        return { value: bankBalance, sourceName: null, sourceMissing: false };
      case "project": {
        const project = projects.get(id);
        return project
          ? { value: percentOf(project), sourceName: project.title, sourceMissing: false }
          : { value: 0, sourceName: null, sourceMissing: true };
      }
      case "wish": {
        const wish = wishes.get(id);
        return wish
          ? { value: wish.bought_at ? 1 : 0, sourceName: wish.name, sourceMissing: false }
          : { value: 0, sourceName: null, sourceMissing: true };
      }
      default:
        return { value: goal.progress, sourceName: null, sourceMissing: false };
    }
  }

  // Valikusse ainult märgitavad harjumused: ülemise harjumuse märkimised on tema alamatel.
  const parents = new Set(habits.map((h) => h.parent_id).filter(Boolean));

  return {
    goals: goals.map((g) => ({ ...g, ...resolve(g) })),
    sources: {
      habits: habits.filter((h) => !parents.has(h.id)).map(({ id, name }) => ({ id, name })),
      projects: openProjects.map((p) => ({ id: p.id, title: p.title, percent: percentOf(p) })),
      wishes: openWishes.map(({ id, name }) => ({ id, name })),
      bankBalance,
    },
  };
}

export function useGoals() {
  return useQuery({ queryKey: GOALS_KEY, queryFn: fetchGoals });
}

async function requireUserId() {
  const { data } = await getTasksClient().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Pole TaskManagerisse sisse logitud");
  return userId;
}

function sourceNameOf(
  sources: GoalSources | undefined,
  goal: Pick<GoalRow, "kind" | "source_id">,
): string | null {
  const id = goal.source_id;
  if (!sources || !id) return null;
  if (goal.kind === "habit") return sources.habits.find((h) => h.id === id)?.name ?? null;
  if (goal.kind === "project") return sources.projects.find((p) => p.id === id)?.title ?? null;
  if (goal.kind === "wish") return sources.wishes.find((w) => w.id === id)?.name ?? null;
  return null;
}

/** Optimistlik: rida ilmub kohe, vea korral võetakse tagasi. id tuleb kutsujalt. */
export function useAddGoal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (goal: NewGoal) => {
      const userId = await requireUserId();
      const { error } = await getTasksClient()
        .from("goals")
        .insert({ ...goal, user_id: userId });
      if (error) throw error;
    },
    onMutate: async (goal) => {
      await queryClient.cancelQueries({ queryKey: GOALS_KEY });
      const previous = queryClient.getQueryData<GoalsData>(GOALS_KEY);
      if (previous) {
        const sourceName = sourceNameOf(previous.sources, goal);
        queryClient.setQueryData<GoalsData>(GOALS_KEY, {
          ...previous,
          goals: [
            ...previous.goals,
            {
              ...goal,
              progress: 0,
              created_at: new Date().toISOString(),
              // Loomise hetkel on seis sama mis algväärtus; harjumuse tänane märkimine tuleb uuesti laadides.
              value: goal.start_value,
              sourceName,
              sourceMissing: false,
            },
          ],
        });
      }
      return { previous };
    },
    onError: (_error, _goal, context) => queryClient.setQueryData(GOALS_KEY, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: GOALS_KEY }),
  });
}

/** Käsitsi eesmärgi seis. Kiired klõpsud saadavad igaüks lõppväärtuse, värskendus tuleb pärast viimast. */
export function useSetGoalProgress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: PROGRESS_KEY,
    mutationFn: async ({ id, progress }: { id: string; progress: number }) => {
      const { error } = await getTasksClient().from("goals").update({ progress }).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, progress }) => {
      await queryClient.cancelQueries({ queryKey: GOALS_KEY });
      const previous = queryClient.getQueryData<GoalsData>(GOALS_KEY);
      if (previous) {
        queryClient.setQueryData<GoalsData>(GOALS_KEY, {
          ...previous,
          goals: previous.goals.map((g) => (g.id === id ? { ...g, progress, value: progress } : g)),
        });
      }
      return { previous };
    },
    onError: (_error, _vars, context) => queryClient.setQueryData(GOALS_KEY, context?.previous),
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: PROGRESS_KEY }) === 1) {
        return queryClient.invalidateQueries({ queryKey: GOALS_KEY });
      }
    },
  });
}

/** Eesmärk pärast muutmist, enne serveri vastust. Uue allika täpne seis (nt tänane märkimine) tuleb uuesti
 *  laadides; seni on seis alguses. */
export function editedGoal(goal: Goal, edit: GoalEdit, sources: GoalSources | undefined): Goal {
  const next = { ...goal, ...edit };
  if (edit.kind === goal.kind && edit.source_id === goal.source_id) return next;
  return {
    ...next,
    value: next.kind === "manual" ? next.progress : next.start_value,
    sourceName: sourceNameOf(sources, next),
    sourceMissing: false,
  };
}

/** Optimistlik: muudatus on kohe näha, vea korral võetakse tagasi. */
export function useUpdateGoal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...fields }: GoalEdit) => {
      const { error } = await getTasksClient().from("goals").update(fields).eq("id", id);
      if (error) throw error;
    },
    onMutate: async (edit) => {
      await queryClient.cancelQueries({ queryKey: GOALS_KEY });
      const previous = queryClient.getQueryData<GoalsData>(GOALS_KEY);
      if (previous) {
        queryClient.setQueryData<GoalsData>(GOALS_KEY, {
          ...previous,
          goals: previous.goals.map((g) =>
            g.id === edit.id ? editedGoal(g, edit, previous.sources) : g,
          ),
        });
      }
      return { previous };
    },
    onError: (_error, _edit, context) => queryClient.setQueryData(GOALS_KEY, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: GOALS_KEY }),
  });
}

export function useDeleteGoal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await getTasksClient().from("goals").delete().eq("id", id);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: GOALS_KEY });
      const previous = queryClient.getQueryData<GoalsData>(GOALS_KEY);
      if (previous) {
        queryClient.setQueryData<GoalsData>(GOALS_KEY, {
          ...previous,
          goals: previous.goals.filter((g) => g.id !== id),
        });
      }
      return { previous };
    },
    onError: (_error, _id, context) => queryClient.setQueryData(GOALS_KEY, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: GOALS_KEY }),
  });
}

// --- Graafik ----------------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;
/** UTC keskööna, et suveaja vahetus ei nihutaks päevade vahet. */
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

export const isAchieved = (goal: Goal) => goal.value >= goal.target;

/** Jah/ei eesmärk: soov või käsitsi eesmärk sihiga 1. Graafikut päevades sellel pole. */
export const isBinary = (goal: Pick<Goal, "kind" | "target">) =>
  goal.kind === "wish" || (goal.kind === "manual" && goal.target === 1);

export interface GoalPace {
  /** Kus peaks täna olema, target'i ühikutes. */
  expected: number;
  /** Mitu päeva ees (+) või maas (−). */
  days: number;
}

/** Ühtlane tempo algusest tähtajani. null, kui tähtaega pole või graafikut ei saa arvutada. */
export function goalPace(goal: Goal, today: string): GoalPace | null {
  if (!goal.deadline || isBinary(goal)) return null;
  const total = daysBetween(goal.start_date, goal.deadline);
  const span = goal.target - goal.start_value;
  if (total <= 0 || span <= 0) return null;
  const elapsed = Math.min(Math.max(daysBetween(goal.start_date, today), 0), total);
  const expected = goal.start_value + span * (elapsed / total);
  return { expected, days: (goal.value - expected) / (span / total) };
}
