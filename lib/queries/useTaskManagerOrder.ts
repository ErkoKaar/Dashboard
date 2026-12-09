import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shiftDate } from "@/lib/date";
import { getTasksClient } from "@/lib/supabase/tasksClient";

const ORDER_KEY = ["taskmanager-order"];

/**
 * Piirimärgid lõikavad järjekorra kolmeks jaotiseks: enne `NEXT_WEEK_KEY`-d on "See nädal",
 * selle ja `LATER_KEY` vahel "Järgmine nädal", pärast `LATER_KEY`-d "Kunagi tulevikus".
 * Elavad taskide võtmetega samas massiivis, et tabel ei vajaks uut veergu; taski võti
 * (`today-…`, `personal-…`, `projects-…`) ei saa nendega kattuda.
 */
export const NEXT_WEEK_KEY = "--next-week--";
export const LATER_KEY = "--later--";

/**
 * Salvestatult kannab "Järgmine nädal" piir selle nädala esmaspäeva, mille kohta ta käib
 * (`--next-week--:2026-12-14`): selle nädala saabudes on taskid ise "See nädal" all.
 */
const SAVED_NEXT_WEEK = /^--next-week--(?::(\d{4}-\d{2}-\d{2}))?$/;

/**
 * Täisjärjekord, milles mõlemad piirimärgid on alati sees ja õiges järjekorras:
 * salvestatud võtmed oma kohal, salvestamata (uued) taskid "See nädal" lõpus.
 * `unsaved` peab juba olema vaikejärjekorras, `weekStart` on jooksva nädala esmaspäev.
 */
export function withSectionMarkers(
  saved: string[],
  unsaved: string[],
  weekStart: string,
): string[] {
  const isNextWeek = (key: string) => SAVED_NEXT_WEEK.test(key);
  const unique = [...new Set(saved)];
  const laterAt = unique.indexOf(LATER_KEY);
  const head = laterAt === -1 ? unique : unique.slice(0, laterAt);
  const later = laterAt === -1 ? [] : unique.slice(laterAt + 1).filter((key) => !isNextWeek(key));

  const nextAt = head.findIndex(isNextWeek);
  const stamp = nextAt === -1 ? undefined : SAVED_NEXT_WEEK.exec(head[nextAt])?.[1];
  // Nädal, mille kohta "Järgmine nädal" käis, on käes: need taskid on nüüd selle nädala omad.
  const arrived = stamp !== undefined && stamp <= weekStart;
  const tasks = head.filter((key) => !isNextWeek(key));
  const split = nextAt === -1 || arrived ? tasks.length : nextAt;

  return [
    ...tasks.slice(0, split),
    ...unsaved,
    NEXT_WEEK_KEY,
    ...tasks.slice(split),
    LATER_KEY,
    ...later,
  ];
}

/** Salvestuskuju: "Järgmine nädal" piir saab kaasa järgmise nädala esmaspäeva. */
export function toSavedOrder(order: string[], weekStart: string): string[] {
  const stamped = `${NEXT_WEEK_KEY}:${shiftDate(weekStart, 7)}`;
  return order.map((key) => (key === NEXT_WEEK_KEY ? stamped : key));
}

/** Jaotised piirimärkideta: see nädal, järgmine nädal, kunagi tulevikus. */
export function splitSections(order: string[]): [string[], string[], string[]] {
  const nextAt = order.indexOf(NEXT_WEEK_KEY);
  const laterAt = order.indexOf(LATER_KEY);
  return [order.slice(0, nextAt), order.slice(nextAt + 1, laterAt), order.slice(laterAt + 1)];
}

/**
 * Kannab nähtavas nimekirjas (lahtised read ja piirid) tehtud lohistamise täisjärjekorda.
 * Peidetud read (tehtud, kuupäevafiltri taga) hoiavad oma kohta ja oma jaotist ka siis,
 * kui nähtav rida liigub üle piiri. `visible` peab olema `full` alamhulk ja mõlemas
 * peavad mõlemad piirimärgid sees olema.
 */
export function moveInOrder(full: string[], visible: string[], from: number, to: number): string[] {
  const moved = [...visible];
  moved.splice(to, 0, ...moved.splice(from, 1));

  const shown = new Set(visible);
  let next = 0;
  const placed = full.map((key) => (shown.has(key) ? moved[next++] : key));

  // Peidetud rea jaotis enne lohistamist.
  const home = new Map<string, number>();
  splitSections(full).forEach((keys, section) => {
    for (const key of keys) if (!shown.has(key)) home.set(key, section);
  });

  const sections = splitSections(placed);
  // Peidetud read, mille nähtavate ridade nihkumine viis võõrasse jaotisse.
  const strays = (section: number, from: string[][]) =>
    from.flat().filter((key) => home.get(key) === section);
  const [thisWeek, nextWeek, later] = sections.map((keys, section) => [
    ...strays(section, sections.slice(0, section)),
    ...keys.filter((key) => shown.has(key) || home.get(key) === section),
    ...strays(section, sections.slice(section + 1)),
  ]);

  return [...thisWeek, NEXT_WEEK_KEY, ...nextWeek, LATER_KEY, ...later];
}

export function useTaskManagerOrder() {
  return useQuery({
    queryKey: ORDER_KEY,
    queryFn: async (): Promise<string[] | null> => {
      const { data, error } = await getTasksClient()
        .from("taskmanager_order")
        .select("task_order")
        .maybeSingle();

      if (error) throw error;
      return data?.task_order ?? null;
    },
  });
}

export function useUpdateTaskManagerOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (order: string[]) => {
      const client = getTasksClient();
      const { data: sessionData } = await client.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId) throw new Error("Pole sisse logitud");

      const { error } = await client
        .from("taskmanager_order")
        .upsert({ user_id: userId, task_order: order }, { onConflict: "user_id" });

      if (error) throw error;
    },
    // Optimistlik uuendus, et lohistatud rida ei hüppaks enne serveri vastust tagasi.
    onMutate: async (order) => {
      await queryClient.cancelQueries({ queryKey: ORDER_KEY });
      const previous = queryClient.getQueryData<string[] | null>(ORDER_KEY);
      queryClient.setQueryData(ORDER_KEY, order);
      return { previous };
    },
    onError: (_err, _order, context) => {
      queryClient.setQueryData(ORDER_KEY, context?.previous ?? null);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ORDER_KEY }),
  });
}
