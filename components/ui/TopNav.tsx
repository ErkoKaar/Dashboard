"use client";

import { KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { SideMenuItem } from "@/components/ui/SideMenu";

interface TopNavProps<T extends string> {
  views: SideMenuItem<T>[];
  /** Korvpalliliigad: ühe "Korvpall" nupu all dropdownis, valitud liiga logo ja nimi jäävad nupule. */
  leagues: SideMenuItem<T>[];
  active: T;
  onSelect: (id: T) => void;
}

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-bright";
// Tähis on pilli sees inset-1 (4 px) kaugusel servast, mõõdud arvestavad seda.
const INSET = 4;

// Arvutis vaadete riba (telefonis on sama nimekiri SideMenu's). Aktiivse taust on üks kiht kogu riba
// laiuses, mille clip-path lõikab aktiivse nupu kujuliseks: vahetusel libiseb see uue nupu alla.
export function TopNav<T extends string>({ views, leagues, active, onSelect }: TopNavProps<T>) {
  const navRef = useRef<HTMLElement>(null);
  const [clip, setClip] = useState<{ left: number; right: number } | null>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const target = nav.querySelector<HTMLElement>("[data-nav-active]");
      if (!target) return setClip(null);
      const navBox = nav.getBoundingClientRect();
      // Peidetud riba (telefonis display: none) mõõta ei saa; ResizeObserver mõõdab nähtavaks muutudes.
      if (navBox.width === 0) return;
      const box = target.getBoundingClientRect();
      setClip({ left: box.left - navBox.left - INSET, right: navBox.right - box.right - INSET });
    };
    measure();
    // Riba laius muutub fondi laadimisel, akna laiuse ja liiga nime vahetusel.
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [active]);

  return (
    <nav ref={navRef} aria-label="Vaated" className="liquid-glass inline-flex h-10 items-center rounded-full p-1">
      {clip && (
        <span
          className="absolute inset-1 rounded-full bg-white/[0.12] shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] transition-[clip-path] duration-[250ms] ease-[cubic-bezier(0.77,0,0.175,1)]"
          style={{ clipPath: `inset(0 ${clip.right}px 0 ${clip.left}px round 9999px)` }}
          aria-hidden
        />
      )}
      <ul className="flex items-center">
        {views.map(({ id, label }) => {
          const isActive = id === active;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(id)}
                aria-current={isActive ? "page" : undefined}
                data-nav-active={isActive ? "" : undefined}
                className={`relative h-8 cursor-pointer whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors duration-200 xl:px-4 ${FOCUS_RING} ${
                  isActive ? "text-foreground" : "text-muted hover:text-foreground"
                }`}
              >
                {label}
              </button>
            </li>
          );
        })}
        <li>
          <LeagueMenu leagues={leagues} active={active} onSelect={onSelect} />
        </li>
      </ul>
    </nav>
  );
}

function LeagueMenu<T extends string>({
  leagues,
  active,
  onSelect,
}: {
  leagues: SideMenuItem<T>[];
  active: T;
  onSelect: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Klaviatuuriga avades liigub fookus nimekirja; hiirega avades jääb nupule.
  const focusOnOpen = useRef<"first" | "last" | null>(null);
  const panelId = useId();
  const activeLeague = leagues.find((league) => league.id === active);

  function items() {
    return Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
  }

  useEffect(() => {
    if (!open) return;
    if (focusOnOpen.current) {
      const all = items();
      const current = all.find((item) => item.getAttribute("aria-current") === "page");
      (current ?? (focusOnOpen.current === "last" ? all.at(-1) : all[0]))?.focus();
      focusOnOpen.current = null;
    }
    function onPointerDown(e: PointerEvent) {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    focusOnOpen.current = e.key === "ArrowDown" ? "first" : "last";
    if (open) {
      const all = items();
      (e.key === "ArrowDown" ? all[0] : all.at(-1))?.focus();
      focusOnOpen.current = null;
    } else {
      setOpen(true);
    }
  }

  function onListKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    const all = items();
    const index = all.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === "ArrowDown"
        ? all[(index + 1) % all.length]
        : e.key === "ArrowUp"
          ? all[(index - 1 + all.length) % all.length]
          : e.key === "Home"
            ? all[0]
            : e.key === "End"
              ? all.at(-1)
              : null;
    if (!next) return;
    e.preventDefault();
    next.focus();
  }

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          close(true);
        }
      }}
      // Tab viib fookuse mujale: menüü sulgub. Ilma uue fookuseta (klõps, Safari nupuklõps) otsustab
      // pointerdown, muidu sulgeks Safari päästikule klõpsamine menüü ja klõps avaks selle kohe uuesti.
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null;
        if (open && next && !wrapperRef.current?.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        onKeyDown={onTriggerKeyDown}
        aria-expanded={open}
        aria-controls={panelId}
        data-nav-active={activeLeague ? "" : undefined}
        className={`relative inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors duration-200 xl:px-4 ${FOCUS_RING} ${
          activeLeague || open ? "text-foreground" : "text-muted hover:text-foreground"
        }`}
      >
        {activeLeague?.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={activeLeague.logo} alt="" width={20} height={20} className="h-5 w-5 object-contain" />
        )}
        {activeLeague && <span className="sr-only">Korvpall: </span>}
        {activeLeague?.label ?? "Korvpall"}
        <ChevronDown
          className={`h-3.5 w-3.5 text-muted transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      <div
        id={panelId}
        data-open={open ? "" : undefined}
        className="nav-dropdown glass absolute right-0 top-full z-50 mt-2.5 w-60 rounded-2xl border border-white/10 bg-[rgb(8_16_21/0.78)] p-1.5 shadow-[0_24px_48px_-16px_rgb(0_5_8/0.8),inset_0_1px_0_rgb(255_255_255/0.12)]"
      >
        <ul ref={listRef} onKeyDown={onListKeyDown} className="flex flex-col gap-0.5">
          {leagues.map(({ id, label, logo }) => {
            const isActive = id === active;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    onSelect(id);
                    close(true);
                  }}
                  className={`group flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-bright ${
                    isActive
                      ? "bg-white/[0.1] text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.14)]"
                      : "text-muted hover:bg-white/[0.05] hover:text-foreground"
                  }`}
                >
                  {logo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logo}
                      alt=""
                      width={24}
                      height={24}
                      className={`h-6 w-6 shrink-0 object-contain transition-opacity duration-150 ${
                        isActive ? "" : "opacity-75 group-hover:opacity-100"
                      }`}
                    />
                  )}
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
