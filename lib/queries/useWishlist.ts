import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getFinanceClient } from "@/lib/supabase/financeClient";

// Sama tabel mis FinanceTrackeri Wishlistis (finance-projekt, supabase/schema.sql seal), nii et mõlemad
// rakendused näevad samu soove. Ostetud soov saab bought_at-i ja jääb FinanceTrackeris "Bought" alla;
// siin näidatakse ainult ostmata soove.

export interface WishlistItem {
  id: string;
  name: string;
  url: string | null;
  /** Eurodes. */
  price: number | null;
  created_at: string;
}

export type WishlistPatch = Partial<Pick<WishlistItem, "name" | "url" | "price">>;
export type NewWishlistItem = Pick<WishlistItem, "id" | "name" | "url" | "price">;

const WISHLIST_KEY = ["wishlist"];
export const MAX_NAME_LENGTH = 200;
const MAX_URL_LENGTH = 2048;
const MAX_PRICE = 99_999_999.99;

async function requireUserId() {
  const { data } = await getFinanceClient().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Pole FinanceTrackerisse sisse logitud");
  return userId;
}

/** Kulu lisati, aga soovi ei saanud ostetuks märkida. Teade ütleb, mida teha, sest uus "Ostetud" lisaks kulu
 *  teist korda. */
export class PartialBuyError extends Error {}

export function useWishlist() {
  return useQuery({
    queryKey: WISHLIST_KEY,
    queryFn: async (): Promise<WishlistItem[]> => {
      const { data, error } = await getFinanceClient()
        .from("wishlist_items")
        .select("id, name, url, price, created_at")
        .is("bought_at", null)
        .order("created_at", { ascending: false });

      if (error) throw error;
      // Igaks juhuks: numbriline veerg võib tulla ka stringina.
      return (data ?? []).map((row) => ({ ...row, price: row.price === null ? null : Number(row.price) }));
    },
  });
}

/** Optimistlik: rida ilmub kohe, vea korral võetakse tagasi. id tuleb kutsujalt (newWishlistId), et rida ei
 *  mountiks pärast serveri vastust uuesti. */
export function useAddWishlistItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (item: NewWishlistItem) => {
      const userId = await requireUserId();
      const { error } = await getFinanceClient()
        .from("wishlist_items")
        .insert({ ...item, user_id: userId });
      if (error) throw error;
    },
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: WISHLIST_KEY });
      const previous = queryClient.getQueryData<WishlistItem[]>(WISHLIST_KEY);
      queryClient.setQueryData<WishlistItem[]>(WISHLIST_KEY, (old = []) => [
        { ...item, created_at: new Date().toISOString() },
        ...old,
      ]);
      return { previous };
    },
    onError: (_error, _item, context) => queryClient.setQueryData(WISHLIST_KEY, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: WISHLIST_KEY }),
  });
}

export function useUpdateWishlistItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: WishlistPatch }) => {
      const { error } = await getFinanceClient().from("wishlist_items").update(patch).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: WISHLIST_KEY });
      const previous = queryClient.getQueryData<WishlistItem[]>(WISHLIST_KEY);
      queryClient.setQueryData<WishlistItem[]>(WISHLIST_KEY, (old = []) =>
        old.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => queryClient.setQueryData(WISHLIST_KEY, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: WISHLIST_KEY }),
  });
}

/** Optimistlik eemaldus nimekirjast; vea korral tuleb rida tagasi. */
function useRemoveFromList<T>(mutationFn: (vars: T) => Promise<void>, idOf: (vars: T) => string, alsoInvalidate: string[][] = []) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onMutate: async (vars: T) => {
      await queryClient.cancelQueries({ queryKey: WISHLIST_KEY });
      const previous = queryClient.getQueryData<WishlistItem[]>(WISHLIST_KEY);
      const id = idOf(vars);
      queryClient.setQueryData<WishlistItem[]>(WISHLIST_KEY, (old = []) => old.filter((item) => item.id !== id));
      return { previous };
    },
    onError: (_error, _vars, context) => queryClient.setQueryData(WISHLIST_KEY, context?.previous),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: WISHLIST_KEY });
      alsoInvalidate.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
    },
  });
}

/** Eemaldab soovi ka FinanceTrackerist (enam ei soovi, kulu ei teki). */
export function useDeleteWishlistItem() {
  return useRemoveFromList(
    async (id: string) => {
      const { error } = await getFinanceClient().from("wishlist_items").delete().eq("id", id);
      if (error) throw error;
    },
    (id) => id,
  );
}

/** "Ostetud" nagu FinanceTrackeris: hind läheb kuluks valitud kategooriasse ja soov saab bought_at-i. Kaks
 *  kirjutust, mitte transaktsioon: kulu enne, nii et ostetuks märgitud soovil on alati kulu taga. */
export function useBuyWishlistItem() {
  return useRemoveFromList(
    async ({ item, category }: { item: WishlistItem; category: string }) => {
      if (item.price === null) throw new Error("Hinnata soovi ei saa kuluks lisada");
      const userId = await requireUserId();
      const client = getFinanceClient();
      const now = new Date().toISOString();
      const { error: expenseError } = await client
        .from("expenses")
        .insert({ user_id: userId, amount: item.price, description: item.name, category, date: now });
      if (expenseError) throw expenseError;
      const { error } = await client.from("wishlist_items").update({ bought_at: now }).eq("id", item.id);
      if (error) throw new PartialBuyError(`Kulu lisati, aga „${item.name}“ jäi nimekirja. Eemalda see, kulu on juba kirjas.`);
    },
    ({ item }) => item.id,
    [["finance-balance"]],
  );
}

/** crypto.randomUUID puudub ebaturvalises kontekstis (dev-server telefonist LAN-IP kaudu). */
export function newWishlistId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// --- Sisendi tõlgendamine: null = tühi väli, undefined = vigane ------------------------------------------

/** "12,50", "1 299", "€ 5" → arv. 0 ei sobi: FinanceTracker lubab ainult tühja või positiivse hinna. */
export function parsePrice(input: string): number | null | undefined {
  const cleaned = input.replace(/[\s\u00a0€]/g, "").replace(",", ".");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return undefined;
  const value = Number(cleaned);
  return value > 0 && value <= MAX_PRICE ? value : undefined;
}

/** "naide.ee/x" → "https://naide.ee/x". Lubatud on ainult http(s) ja punktiga host. */
export function normalizeUrl(input: string): string | null | undefined {
  const trimmed = input.trim();
  if (trimmed === "") return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes(".") || url.href.length > MAX_URL_LENGTH) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

/** Ainult http(s) link läheb href-i, ka siis, kui andmebaasis on midagi muud. */
export function domainOf(url: string): string | null {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "http:" && protocol !== "https:") return null;
    return hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
