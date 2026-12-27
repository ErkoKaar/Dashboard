"use client";

import {
  CSSProperties,
  FormEvent,
  KeyboardEvent,
  ReactNode,
  RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ArrowUpRight, ChevronDown, Euro, Gift, Link2, Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { WidgetTitle } from "@/components/ui/WidgetTitle";
import { useCountUp } from "@/lib/useCountUp";
import { useFinanceCategories } from "@/lib/queries/useFinance";
import {
  MAX_NAME_LENGTH,
  PartialBuyError,
  WishlistItem,
  WishlistPatch,
  domainOf,
  newWishlistId,
  normalizeUrl,
  parsePrice,
  useAddWishlistItem,
  useBuyWishlistItem,
  useDeleteWishlistItem,
  useUpdateWishlistItem,
  useWishlist,
} from "@/lib/queries/useWishlist";

// Ostunimekiri, sama mis FinanceTrackeri Wishlist (useWishlist). Iga soov on üks rida, kus nimi on peamine.
// Pood ja hind on vabatahtlikud, nii et need on hallid ja väikesed ning puuduva välja lisamisnupp ilmub alles
// rea kohal. × avab rea sees valiku: "Ostetud" lisab hinna kuluks, "Eemalda" kustutab. Uus rida libiseb sisse,
// lahkuv rida libiseb paremale ära ja ülejäänud nihkuvad tühja kohta.

const wholeEuro = new Intl.NumberFormat("et-EE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const centEuro = new Intl.NumberFormat("et-EE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

const formatterFor = (value: number) => (Number.isInteger(value) ? wholeEuro : centEuro);
const priceInputText = (price: number | null) => (price === null ? "" : String(price).replace(".", ","));

const URL_ERROR = "Link ei ole korrektne, näiteks naide.ee/toode.";
const PRICE_ERROR = "Hind peab olema arv, näiteks 12,50.";
const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

const formatPrice = (value: number) => formatterFor(value).format(value);

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** FLIP: capture() enne muudatust, pärast renderdust libisevad read vanast kohast uude. */
function useFlip(items: unknown) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const before = useRef<Map<string, DOMRect> | null>(null);

  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous || reduceMotion()) return;
    nodes.current.forEach((node, id) => {
      const from = previous.get(id);
      if (!from) return;
      const to = node.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], {
        duration: 420,
        easing: EASE,
      });
    });
  }, [items]);

  // Stabiilne objekt: funktsioonid loevad ainult ref'e.
  const [api] = useState(() => ({
    capture() {
      before.current = new Map(Array.from(nodes.current, ([id, node]) => [id, node.getBoundingClientRect()]));
    },
    register: (id: string) => (node: HTMLElement | null) => {
      if (node) nodes.current.set(id, node);
      else nodes.current.delete(id);
    },
    node: (id: string) => nodes.current.get(id),
  }));
  return api;
}

// --- Kohapeal muutmine ------------------------------------------------------------------------------------

interface InlineEditProps {
  initial: string;
  label: string;
  /** false = väärtus on vigane, väli jääb lahti. */
  commit: (raw: string) => boolean;
  /** Tavavaade; start avab välja. Avav nupp kannab data-edit, et fookus saaks sinna tagasi tulla. */
  children: (start: () => void) => ReactNode;
  className?: string;
  /** Lisaklass mähisele muutmise ajal (nt laius). */
  editClassName?: string;
  inputClassName?: string;
  inputMode?: "text" | "url" | "decimal";
  placeholder?: string;
  maxLength?: number;
  error?: string;
}

function InlineEdit({
  initial,
  label,
  commit,
  children,
  className = "",
  editClassName = "",
  inputClassName = "",
  inputMode = "text",
  placeholder,
  maxLength,
  error,
}: InlineEditProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  // Pärast sulgemist ei tohi eemaldatava välja blur muudatust teist korda salvestada.
  const closed = useRef(false);

  useEffect(() => {
    if (draft !== null || !refocus.current) return;
    refocus.current = false;
    wrapRef.current?.querySelector<HTMLElement>("[data-edit]")?.focus();
  }, [draft]);

  function close(save: boolean, fromKeyboard: boolean) {
    if (save && draft !== null && !commit(draft)) {
      setInvalid(true);
      return;
    }
    closed.current = true;
    refocus.current = fromKeyboard;
    setInvalid(false);
    setDraft(null);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      close(true, true);
    } else if (e.key === "Escape") {
      close(false, true);
    }
  }

  return (
    <div ref={wrapRef} className={`${className} ${draft === null ? "" : editClassName}`}>
      {draft === null ? (
        children(() => {
          closed.current = false;
          setDraft(initial);
        })
      ) : (
        <>
          <input
            autoFocus
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setInvalid(false);
            }}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => {
              if (!closed.current) close(true, false);
            }}
            onKeyDown={onKeyDown}
            aria-label={label}
            aria-invalid={invalid || undefined}
            inputMode={inputMode}
            placeholder={placeholder}
            maxLength={maxLength}
            className={`wish-field-in w-full rounded-md border bg-white/[0.05] px-1.5 text-foreground outline-none placeholder:text-muted/50 ${
              invalid ? "border-destructive/70" : "border-accent/50"
            } ${inputClassName}`}
          />
          {invalid && error && (
            <p role="alert" className="mt-1 text-[11px] leading-tight text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}

// --- Lisamisriba ------------------------------------------------------------------------------------------

type Draft = Pick<WishlistItem, "name" | "url" | "price">;

function AddBar({ onAdd, nameRef }: { onAdd: (draft: Draft) => void; nameRef: RefObject<HTMLInputElement | null> }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [price, setPrice] = useState("");
  const [urlOpen, setUrlOpen] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const [invalid, setInvalid] = useState<"url" | "price" | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      nameRef.current?.focus();
      return;
    }
    const parsedUrl = normalizeUrl(url);
    if (parsedUrl === undefined) {
      setInvalid("url");
      urlRef.current?.focus();
      return;
    }
    const parsedPrice = parsePrice(price);
    if (parsedPrice === undefined) {
      setInvalid("price");
      priceRef.current?.focus();
      return;
    }
    onAdd({ name: trimmed, url: parsedUrl, price: parsedPrice });
    setName("");
    setUrl("");
    setPrice("");
    setUrlOpen(false);
    setPriceOpen(false);
    setInvalid(null);
    nameRef.current?.focus();
  }

  /** Esc tühjal lisaväljal paneb selle kinni. */
  function closeIfEmpty(e: KeyboardEvent<HTMLInputElement>, value: string, close: () => void) {
    if (e.key !== "Escape" || value !== "") return;
    close();
    setInvalid(null);
    nameRef.current?.focus();
  }

  const chip =
    "wish-chip group/chip inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors duration-200 hover:bg-white/[0.06] hover:text-foreground";
  const field = (bad: boolean) =>
    `wish-field-in h-9 rounded-lg border bg-white/[0.04] px-3 text-sm text-foreground outline-none transition-colors duration-200 placeholder:text-muted/50 ${
      bad ? "border-destructive/70" : "border-transparent focus:border-accent/50"
    }`;

  return (
    <form onSubmit={submit} noValidate className="mt-4">
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-1.5 transition-colors duration-200 focus-within:border-accent/40">
        <label className="flex min-w-0 flex-1 basis-56 items-center gap-2 pl-2">
          <Plus className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <span className="sr-only">Soovi nimi</span>
          <input
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Mida soovid?"
            className="h-9 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted/60"
          />
        </label>

        {urlOpen ? (
          <input
            ref={urlRef}
            autoFocus
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (invalid === "url") setInvalid(null);
            }}
            onKeyDown={(e) => closeIfEmpty(e, url, () => setUrlOpen(false))}
            aria-label="Link"
            aria-invalid={invalid === "url" || undefined}
            inputMode="url"
            placeholder="naide.ee/toode"
            className={`${field(invalid === "url")} w-full sm:w-64`}
          />
        ) : (
          <button type="button" onClick={() => setUrlOpen(true)} className={chip}>
            <Link2 className="wish-chip-icon h-3.5 w-3.5" aria-hidden />
            Link
          </button>
        )}

        {priceOpen ? (
          <label className={`${field(invalid === "price")} flex w-32 items-center gap-1 focus-within:border-accent/50`}>
            <span className="sr-only">Hind eurodes</span>
            <input
              ref={priceRef}
              autoFocus
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                if (invalid === "price") setInvalid(null);
              }}
              onKeyDown={(e) => closeIfEmpty(e, price, () => setPriceOpen(false))}
              aria-invalid={invalid === "price" || undefined}
              inputMode="decimal"
              placeholder="0,00"
              className="w-full min-w-0 bg-transparent text-right tabular-nums outline-none placeholder:text-muted/50"
            />
            <span className="text-muted" aria-hidden>
              €
            </span>
          </label>
        ) : (
          <button type="button" onClick={() => setPriceOpen(true)} className={chip}>
            <Euro className="wish-chip-icon h-3.5 w-3.5" aria-hidden />
            Hind
          </button>
        )}

        <Button type="submit" disabled={!name.trim()} className="h-9 shrink-0">
          Lisa
        </Button>
      </div>
      {invalid && (
        <p role="alert" className="mt-1.5 pl-2 text-xs text-destructive">
          {invalid === "url" ? URL_ERROR : PRICE_ERROR}
        </p>
      )}
    </form>
  );
}

// --- Rida -------------------------------------------------------------------------------------------------

/** Vaikne tekstivalik nagu Taskmanageris: päris <select> on nähtamatult peal. */
function CategoryPicker({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <span className="relative flex h-8 items-center gap-0.5 rounded-lg px-2 text-xs text-muted transition-colors duration-200 focus-within:ring-1 focus-within:ring-accent/70 hover:bg-white/[0.06] hover:text-foreground">
      <span className="max-w-[6rem] truncate sm:max-w-[8rem]">{value}</span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Kulu kategooria"
        title="Kulu kategooria"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [color-scheme:dark]"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Rida pärast ×: kas soov on ostetud (kuluks) või lihtsalt eemaldatakse. Esc tühistab. */
function DecideBar({
  item,
  categories,
  category,
  onCategory,
  onBuy,
  onDelete,
  onCancel,
}: {
  item: WishlistItem;
  categories: string[];
  category: string | null;
  onCategory: (category: string) => void;
  onBuy: (trigger: HTMLButtonElement) => void;
  onDelete: (trigger: HTMLButtonElement) => void;
  onCancel: () => void;
}) {
  const hint = item.price === null ? "lisa enne hind" : category === null ? "kategooriaid pole" : null;

  return (
    <div
      role="group"
      aria-label={`${item.name}: ostetud või eemalda`}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-white/[0.035] px-3 py-2.5 sm:px-4"
    >
      <p className="min-w-0 flex-1 basis-40 truncate text-sm leading-8 text-foreground/60">{item.name}</p>
      {/* Kitsal ekraanil läheb nupurida nime alla ja murdub vajadusel ise. */}
      <div className="wish-field-in flex max-w-full flex-wrap items-center gap-1.5">
        {hint ? (
          <span className="px-2 text-xs text-muted">{hint}</span>
        ) : (
          <CategoryPicker value={category!} options={categories} onChange={onCategory} />
        )}
        <Button
          data-primary
          disabled={hint !== null}
          onClick={(e) => onBuy(e.currentTarget)}
          aria-label={item.price === null ? "Ostetud" : `Ostetud, lisa ${formatPrice(item.price)} kuluks`}
          title={item.price === null ? undefined : `${formatPrice(item.price)} läheb kuluks kategooriasse ${category}`}
          className="h-8 px-3 text-xs"
        >
          Ostetud
        </Button>
        <Button data-secondary variant="ghost" onClick={(e) => onDelete(e.currentTarget)} className="h-8 px-3 text-xs">
          Eemalda
        </Button>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Tühista"
          title="Tühista (Esc)"
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition-colors duration-200 hover:bg-white/[0.08] hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function WishRow({
  item,
  deciding,
  categories,
  category,
  onCategory,
  onDecide,
  onBuy,
  onDelete,
  onUpdate,
}: {
  item: WishlistItem;
  deciding: boolean;
  categories: string[];
  category: string | null;
  onCategory: (category: string) => void;
  onDecide: (open: boolean) => void;
  onBuy: (trigger: HTMLButtonElement) => void;
  onDelete: (trigger: HTMLButtonElement) => void;
  onUpdate: (patch: WishlistPatch) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  // Tühistades tuleb fookus ristile tagasi; teise rea × avamisel mitte.
  const restoreFocus = useRef(false);

  useEffect(() => {
    const row = rowRef.current;
    if (deciding) {
      row?.querySelector<HTMLElement>("[data-primary]:not(:disabled), [data-secondary]")?.focus();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      row?.querySelector<HTMLElement>("[data-remove]")?.focus();
    }
  }, [deciding]);

  if (deciding) {
    return (
      <div ref={rowRef}>
        <DecideBar
          item={item}
          categories={categories}
          category={category}
          onCategory={onCategory}
          onBuy={onBuy}
          onDelete={onDelete}
          onCancel={() => {
            restoreFocus.current = true;
            onDecide(false);
          }}
        />
      </div>
    );
  }

  const domain = item.url ? domainOf(item.url) : null;
  const editButton = "-mx-1.5 cursor-text rounded-md px-1.5 transition-colors duration-200 hover:bg-white/[0.05]";
  const ghost =
    "wish-ghost inline-flex cursor-pointer items-center gap-1 rounded-full border border-dashed border-white/15 px-2 py-0.5 text-[11px] text-muted transition-colors duration-200 hover:border-accent/50 hover:text-accent-bright";

  return (
    <div ref={rowRef} className="wish-row flex items-center gap-2 px-3 py-2.5 sm:gap-4 sm:px-4">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
        <InlineEdit
          initial={item.name}
          label="Soovi nimi"
          maxLength={MAX_NAME_LENGTH}
          // Negatiivne marginaal mähisel, mitte nupul: nupul ahendaks see nime mõõtmist ja nimi murduks.
          className="-mx-1.5 min-w-0"
          editClassName="w-[calc(100%+0.75rem)] sm:flex-1"
          inputClassName="text-sm leading-6"
          commit={(raw) => {
            // Tühja nime ei salvestata: vana jääb alles.
            const name = raw.trim();
            if (name && name !== item.name) onUpdate({ name });
            return true;
          }}
        >
          {(start) => (
            <button
              type="button"
              data-edit
              onClick={start}
              title="Muuda nime"
              className="block max-w-full cursor-text break-words rounded-md px-1.5 text-left text-sm leading-6 text-foreground transition-colors duration-200 hover:bg-white/[0.05]"
            >
              {item.name}
            </button>
          )}
        </InlineEdit>

        <InlineEdit
          initial={item.url ?? ""}
          label="Link"
          inputMode="url"
          placeholder="naide.ee/toode"
          error={URL_ERROR}
          className="min-w-0 shrink-0"
          editClassName="w-full sm:w-64"
          inputClassName="font-mono text-xs leading-6"
          commit={(raw) => {
            const url = normalizeUrl(raw);
            if (url === undefined) return false;
            if (url !== item.url) onUpdate({ url });
            return true;
          }}
        >
          {(start) =>
            domain && item.url ? (
              <div className="flex min-w-0 items-center gap-0.5">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wish-link inline-flex min-w-0 items-center gap-1 font-mono text-xs text-muted transition-colors duration-200 hover:text-accent-bright"
                >
                  <span className="truncate">{domain}</span>
                  <ArrowUpRight className="wish-link-arrow h-3 w-3 shrink-0" aria-hidden />
                </a>
                <button
                  type="button"
                  data-edit
                  onClick={start}
                  aria-label="Muuda linki"
                  title="Muuda linki"
                  className="wish-reveal flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-200 hover:bg-white/[0.06] hover:text-foreground"
                >
                  <Pencil className="h-3 w-3" aria-hidden />
                </button>
              </div>
            ) : (
              <button type="button" data-edit onClick={start} className={`${ghost} wish-reveal`}>
                <Plus className="h-3 w-3" aria-hidden />
                link
              </button>
            )
          }
        </InlineEdit>
      </div>

      <InlineEdit
        initial={priceInputText(item.price)}
        label="Hind eurodes"
        inputMode="decimal"
        placeholder="0,00"
        error={PRICE_ERROR}
        className="flex shrink-0 flex-col items-end"
        editClassName="w-24 text-right"
        inputClassName="text-right text-sm leading-6 tabular-nums"
        commit={(raw) => {
          const price = parsePrice(raw);
          if (price === undefined) return false;
          if (price !== item.price) onUpdate({ price });
          return true;
        }}
      >
        {(start) =>
          item.price === null ? (
            <button type="button" data-edit onClick={start} className={`${ghost} wish-reveal`}>
              <Plus className="h-3 w-3" aria-hidden />
              hind
            </button>
          ) : (
            <button
              type="button"
              data-edit
              onClick={start}
              title="Muuda hinda"
              className={`${editButton} whitespace-nowrap text-right text-sm leading-6 tabular-nums text-muted hover:text-foreground`}
            >
              {formatPrice(item.price)}
            </button>
          )
        }
      </InlineEdit>

      <button
        type="button"
        data-remove
        onClick={() => onDecide(true)}
        aria-label={`Ostetud või eemalda: ${item.name}`}
        title="Ostetud või eemalda"
        className="wish-remove -mr-1.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted/70 transition-colors duration-200 hover:bg-white/[0.08] hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

// --- Vidin ------------------------------------------------------------------------------------------------

type Phase = "leaving" | "gone";
type Exit = { phase: Phase; buy: string | null }; // buy = kulu kategooria, null = lihtsalt kustuta

export function WishlistWidget() {
  const { data, isLoading, error } = useWishlist();
  const { data: categoryRows } = useFinanceCategories();
  const addItem = useAddWishlistItem();
  const updateItem = useUpdateWishlistItem();
  const deleteItem = useDeleteWishlistItem();
  const buyItem = useBuyWishlistItem();
  const mutationError = addItem.error || updateItem.error || deleteItem.error || buyItem.error;

  const categories = (categoryRows ?? []).map((row) => row.name);
  // Viimati valitud kategooria jääb meelde; vaikimisi FinanceTrackeri esimene.
  const [chosenCategory, setChosenCategory] = useState<string | null>(null);
  const category = chosenCategory && categories.includes(chosenCategory) ? chosenCategory : (categories[0] ?? null);
  // Rida, mille × on lahti (korraga üks).
  const [deciding, setDeciding] = useState<string | null>(null);

  const items = useMemo(() => data ?? [], [data]);
  const flip = useFlip(data);
  const nameRef = useRef<HTMLInputElement>(null);
  // Rida libiseb enne kustutamist või ostetuks märkimist ära ("leaving"); pärast animatsiooni ootab see
  // nähtamatult ("gone") serveri vastust. Vea korral tuleb rida tagasi.
  const [exits, setExits] = useState<Map<string, Exit>>(new Map());
  // Klaviatuuriga kustutades liigub fookus järgmise rea ristile (null = lisamisriba).
  const focusAfterDelete = useRef<{ deleted: string; next: string | null } | null>(null);
  // Esimesel laadimisel tulevad read järjest; hiljem lisatud kohe.
  const firstIds = useRef<Set<string> | null>(null);
  if (data && firstIds.current === null) firstIds.current = new Set(data.map((item) => item.id));

  const total = Math.round(items.reduce((sum, item) => sum + (item.price ?? 0), 0) * 100) / 100;
  const priced = items.some((item) => item.price !== null);
  const shownTotal = useCountUp(total, 700);

  useEffect(() => {
    const pending = focusAfterDelete.current;
    if (!pending || items.some((item) => item.id === pending.deleted)) return;
    focusAfterDelete.current = null;
    const target = pending.next ? flip.node(pending.next)?.querySelector<HTMLElement>("[data-remove]") : null;
    (target ?? nameRef.current)?.focus();
  }, [items, flip]);

  function setExit(id: string, exit: Exit | null) {
    setExits((previous) => {
      const next = new Map(previous);
      if (exit) next.set(id, exit);
      else next.delete(id);
      return next;
    });
  }

  function add(draft: Draft) {
    flip.capture();
    addItem.mutate({ id: newWishlistId(), ...draft });
  }

  function remove(item: WishlistItem, trigger: HTMLButtonElement, buy: string | null) {
    if (exits.has(item.id)) return;
    if (document.activeElement === trigger) {
      const index = items.findIndex((i) => i.id === item.id);
      focusAfterDelete.current = { deleted: item.id, next: (items[index + 1] ?? items[index - 1])?.id ?? null };
    }
    setExit(item.id, { phase: "leaving", buy });
  }

  function onSlidOut(item: WishlistItem) {
    const exit = exits.get(item.id);
    if (!exit) return;
    setExit(item.id, { ...exit, phase: "gone" });
    flip.capture();
    const callbacks = {
      // Valik jääb lahti, et saaks uuesti proovida või eemaldada.
      onError: () => {
        focusAfterDelete.current = null;
        setExit(item.id, null);
      },
      onSuccess: () => {
        setExit(item.id, null);
        setDeciding((open) => (open === item.id ? null : open));
      },
    };
    if (exit.buy === null) deleteItem.mutate(item.id, callbacks);
    else buyItem.mutate({ item, category: exit.buy }, callbacks);
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <WidgetTitle icon={Gift}>Wishlist</WidgetTitle>
        {items.length > 0 && (
          <p className="pt-0.5 font-mono text-[11px] text-muted">
            {items.length} {items.length === 1 ? "soov" : "soovi"}
            {priced && (
              <>
                {" · kokku "}
                <span aria-hidden className="tabular-nums text-foreground/70">
                  {formatPrice(shownTotal === total ? total : Math.round(shownTotal))}
                </span>
                <span className="sr-only" aria-live="polite">
                  {formatPrice(total)}
                </span>
              </>
            )}
          </p>
        )}
      </div>

      <AddBar onAdd={add} nameRef={nameRef} />

      {isLoading ? (
        <Skeleton className="mt-4 h-40 w-full" />
      ) : error ? (
        <p className="mt-4 text-sm text-destructive">Wishlisti laadimine ebaõnnestus.</p>
      ) : items.length === 0 ? (
        <div className="wish-empty mt-4 flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/10 py-12 text-center">
          <Gift className="wish-empty-icon mb-1 h-6 w-6 text-accent/70" aria-hidden />
          <p className="text-sm text-foreground">Soovinimekiri on tühi</p>
          <p className="text-xs text-muted">Kirjuta ülal, mida soovid. Link ja hind on vabatahtlikud.</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]">
          {items.map((item, index) => {
            const first = firstIds.current?.has(item.id);
            return (
              <li
                key={item.id}
                ref={flip.register(item.id)}
                data-state={exits.get(item.id)?.phase}
                className="wish-shell"
                style={first ? ({ "--wish-d": `${80 + Math.min(index, 12) * 35}ms` } as CSSProperties) : undefined}
                onAnimationEnd={(e) => {
                  if (e.target === e.currentTarget && e.animationName === "wish-out") onSlidOut(item);
                }}
              >
                <WishRow
                  item={item}
                  deciding={deciding === item.id}
                  categories={categories}
                  category={category}
                  onCategory={setChosenCategory}
                  onDecide={(open) => setDeciding(open ? item.id : null)}
                  onBuy={(trigger) => category && remove(item, trigger, category)}
                  onDelete={(trigger) => remove(item, trigger, null)}
                  onUpdate={(patch) => updateItem.mutate({ id: item.id, patch })}
                />
              </li>
            );
          })}
        </ul>
      )}

      {mutationError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {mutationError instanceof PartialBuyError ? mutationError.message : "Salvestamine ebaõnnestus."}
        </p>
      )}
    </Card>
  );
}
