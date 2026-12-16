import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shiftDate } from "@/lib/date";
import { getTasksClient } from "@/lib/supabase/tasksClient";

const ORDER_KEY = ["taskmanager-order"];

/**
 * Piirimärgid lõikavad järjekorra neljaks jaotiseks: enne `THIS_WEEK_KEY`-d on "Täna",
 * siis "See nädal" kuni `NEXT_WEEK_KEY`-ni, "Järgmine nädal" kuni `LATER_KEY`-ni ja selle
 * järel "Kunagi tulevikus". Elavad taskide võtmetega samas massiivis, et tabel ei vajaks
 * uut veergu; taski võti (`today-…`, `personal-…`, `projects-…`) ei saa nendega kattuda.
 */
export const THIS_WEEK_KEY = "--this-week--";
export const NEXT_WEEK_KEY = "--next-week--";
export const LATER_KEY = "--later--";

const MARKERS = [THIS_WEEK_KEY, NEXT_WEEK_KEY, LATER_KEY];

/** Jaotiste indeksid järjekorras ülalt alla. */
export const TODAY = 0;
export const THIS_WEEK = 1;
export const NEXT_WEEK = 2;
export const LATER = 3;

/**
 * Salvestatult kannab "Järgmine nädal" piir selle nädala esmaspäeva, mille kohta ta käib
 * (`--next-week--:2026-12-14`): selle nädala saabudes on taskid ise "See nädal" all.
 */
const SAVED_NEXT_WEEK = /^--next-week--(?::(\d{4}-\d{2}-\d{2}))?$/;

export const isMarker = (key: string) =>
  key === THIS_WEEK_KEY || key === LATER_KEY || SAVED_NEXT_WEEK.test(key);

/** Jaotised piirimärkidega kokku; `sections` on neli massiivi ülalt alla. */
export function joinSections(sections: string[][]): string[] {
  return sections.flatMap((keys, section) =>
    section === 0 ? keys : [MARKERS[section - 1], ...keys],
  );
}

/** Jaotised piirimärkideta: täna, see nädal, järgmine nädal, kunagi tulevikus. */
export function splitSections(order: string[]): string[][] {
  const bounds = [-1, ...MARKERS.map((marker) => order.indexOf(marker)), order.length];
  return bounds.slice(1).map((end, i) => order.slice(bounds[i] + 1, end));
}

/**
 * Täisjärjekord, milles kõik piirimärgid on alati sees ja õiges järjekorras:
 * salvestatud võtmed oma kohal, salvestamata (uued) taskid "See nädal" lõpus.
 * `unsaved` peab juba olema vaikejärjekorras, `weekStart` on jooksva nädala esmaspäev.
 * Vanemad salvestused ilma "Täna" või "Järgmine nädal" piirita annavad need jaotised tühjana.
 */
export function withSectionMarkers(
  saved: string[],
  unsaved: string[],
  weekStart: string,
): string[] {
  const unique = [...new Set(saved)];
  const laterAt = unique.indexOf(LATER_KEY);
  const head = laterAt === -1 ? unique : unique.slice(0, laterAt);
  const later = laterAt === -1 ? [] : unique.slice(laterAt + 1).filter((key) => !isMarker(key));

  const thisWeekAt = head.indexOf(THIS_WEEK_KEY);
  const today = thisWeekAt === -1 ? [] : head.slice(0, thisWeekAt).filter((key) => !isMarker(key));
  const rest = thisWeekAt === -1 ? head : head.slice(thisWeekAt + 1);

  const nextAt = rest.findIndex((key) => SAVED_NEXT_WEEK.test(key));
  const stamp = nextAt === -1 ? undefined : SAVED_NEXT_WEEK.exec(rest[nextAt])?.[1];
  // Nädal, mille kohta "Järgmine nädal" käis, on käes: need taskid on nüüd selle nädala omad.
  const arrived = stamp !== undefined && stamp <= weekStart;
  const tasks = rest.filter((key) => !isMarker(key));
  const split = nextAt === -1 || arrived ? tasks.length : nextAt;

  return joinSections([today, [...tasks.slice(0, split), ...unsaved], tasks.slice(split), later]);
}

/** Salvestuskuju: "Järgmine nädal" piir saab kaasa järgmise nädala esmaspäeva. */
export function toSavedOrder(order: string[], weekStart: string): string[] {
  const stamped = `${NEXT_WEEK_KEY}:${shiftDate(weekStart, 7)}`;
  return order.map((key) => (key === NEXT_WEEK_KEY ? stamped : key));
}

/**
 * Jaotis, kuhu kuupäev taski paneb: täna või möödas, ülejäänud see nädal (kuni
 * pühapäevani), järgmine nädal või hiljem. Kuupäevad on kujul YYYY-MM-DD.
 */
export function sectionForDate(date: string, today: string, weekStart: string): number {
  if (date <= today) return TODAY;
  if (date < shiftDate(weekStart, 7)) return THIS_WEEK;
  if (date < shiftDate(weekStart, 14)) return NEXT_WEEK;
  return LATER;
}

/**
 * Kuupäevaga taskid oma kuupäeva jaotisse. Lohistamata (`loose`) võti läheb täpselt sinna,
 * lohistatud ainult ülespoole: kuupäeva lähenedes tõuseb task ise, aga kuupäevast varasemaks
 * tõstetud task jääb sinna. Tõstetud võtmed lähevad uue jaotise lõppu.
 */
export function placeByDate(
  order: string[],
  dates: Map<string, string>,
  loose: Set<string>,
  today: string,
  weekStart: string,
): string[] {
  const sections = splitSections(order);
  const arriving: string[][] = sections.map(() => []);
  const staying = sections.map((keys, section) =>
    keys.filter((key) => {
      const date = dates.get(key);
      if (date === undefined) return true;
      const target = sectionForDate(date, today, weekStart);
      if (target === section || (target > section && !loose.has(key))) return true;
      arriving[target].push(key);
      return false;
    }),
  );
  return joinSections(staying.map((keys, section) => [...keys, ...arriving[section]]));
}

/** Võti jaotise lõppu; kui seda järjekorras veel pole (just lisatud task), tuleb see juurde. */
export function moveToSection(order: string[], key: string, section: number): string[] {
  const sections = splitSections(order.filter((k) => k !== key));
  sections[section].push(key);
  return joinSections(sections);
}

/**
 * Kannab nähtavas nimekirjas (lahtised read ja piirid) tehtud lohistamise täisjärjekorda.
 * Peidetud read (tehtud, kuupäevafiltri taga) hoiavad oma kohta ja oma jaotist ka siis,
 * kui nähtav rida liigub üle piiri. `visible` peab olema `full` alamhulk ja mõlemas
 * peavad kõik piirimärgid sees olema.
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
  return joinSections(
    sections.map((keys, section) => [
      ...strays(section, sections.slice(0, section)),
      ...keys.filter((key) => shown.has(key) || home.get(key) === section),
      ...strays(section, sections.slice(section + 1)),
    ]),
  );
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
