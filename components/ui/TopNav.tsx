"use client";

import { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { SideMenuItem } from "@/components/ui/SideMenu";

/** Väike seis nime järel (nt tegemata taskid). label läheb ekraanilugejale nime järel. */
export type NavBadge = { text: string; label: string; complete?: boolean };

interface TopNavProps<T extends string> {
  views: SideMenuItem<T>[];
  /** Korvpalliliigad: ühe "Korvpall" nupu all dropdownis, valitud liiga logo ja nimi jäävad nupule. */
  leagues: SideMenuItem<T>[];
  active: T;
  onSelect: (id: T) => void;
  badges?: Partial<Record<T, NavBadge>>;
}

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-bright";
// Tähis on pilli sees inset-1 (4 px) kaugusel servast, mõõdud arvestavad seda.
const INSET = 4;
// Lamp (.nav-lamp) on 100 px lai ja venitatakse scaleX-iga 70 %-ni aktiivse nupu laiusest.
const LAMP_BASE = 100;
const LAMP_SHARE = 0.7;

type ActiveBox = { left: number; right: number; width: number };

// Arvutis vaadete riba (telefonis on sama nimekiri SideMenu's). Aktiivse taust on üks kiht kogu riba
// laiuses, mille clip-path lõikab aktiivse nupu kujuliseks; selle all põleb aktsendilamp, mille kuma
// langeb pillist välja. Vahetusel libisevad mõlemad koos uue nupu alla. Hiire all olevale lingile
// libiseb nõrgem hover-pill, mis ribalt lahkudes hajub.
export function TopNav<T extends string>({ views, leagues, active, onSelect, badges }: TopNavProps<T>) {
  const navRef = useRef<HTMLElement>(null);
  const hoverRef = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<ActiveBox | null>(null);

  // Hover-pill liigub otse DOM-is: iga lingivahetus ei pea renderdama kogu riba.
  function onPointerOver(e: ReactPointerEvent<HTMLUListElement>) {
    // Puudutusel jääks pill pärast tapi lingi alla, seega ainult hiir.
    if (e.pointerType !== "mouse") return;
    const link = (e.target as Element).closest<HTMLElement>(".nav-link");
    const nav = navRef.current;
    const pill = hoverRef.current;
    // Liigade paneelis (link puudub) jääb pill Korvpalli nupu alla.
    if (!link || !nav || !pill) return;
    const navBox = nav.getBoundingClientRect();
    const b = link.getBoundingClientRect();
    const clip = `inset(0 ${navBox.right - b.right - INSET}px 0 ${b.left - navBox.left - INSET}px round 9999px)`;
    if (pill.hasAttribute("data-on")) {
      pill.style.clipPath = clip;
      return;
    }
    // Ribale sisenedes tekib pill kohe lingi alla, mitte ei libise sinna eelmisest kohast.
    pill.style.transition = "none";
    pill.style.clipPath = clip;
    void pill.offsetWidth;
    pill.style.transition = "";
    pill.setAttribute("data-on", "");
  }

  function onPointerLeave() {
    hoverRef.current?.removeAttribute("data-on");
  }

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const target = nav.querySelector<HTMLElement>("[data-nav-active]");
      if (!target) return setBox(null);
      const navBox = nav.getBoundingClientRect();
      // Peidetud riba (telefonis display: none) mõõta ei saa; ResizeObserver mõõdab nähtavaks muutudes.
      if (navBox.width === 0) return;
      const b = target.getBoundingClientRect();
      setBox({ left: b.left - navBox.left, right: navBox.right - b.right, width: b.width });
    };
    measure();
    // Riba laius muutub fondi laadimisel, akna laiuse, liiga nime ja numbrite muutusel.
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [active]);

  return (
    <nav ref={navRef} aria-label="Vaated" className="liquid-glass inline-flex h-10 items-center rounded-full p-1">
      <span ref={hoverRef} className="nav-hover-fill absolute inset-1 rounded-full" aria-hidden />
      {box && (
        <>
          <span
            className="nav-active-fill absolute inset-1 rounded-full"
            style={{ clipPath: `inset(0 ${box.right - INSET}px 0 ${box.left - INSET}px round 9999px)` }}
            aria-hidden
          />
          <span
            className="nav-lamp"
            style={{
              transform: `translateX(${box.left + (box.width * (1 - LAMP_SHARE)) / 2}px) scaleX(${(box.width * LAMP_SHARE) / LAMP_BASE})`,
            }}
            aria-hidden
          />
        </>
      )}
      <ul className="nav-list flex items-center" onPointerOver={onPointerOver} onPointerLeave={onPointerLeave}>
        {views.map(({ id, label, icon: Icon }) => {
          const isActive = id === active;
          const badge = badges?.[id];
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(id)}
                aria-current={isActive ? "page" : undefined}
                aria-label={badge ? `${label}, ${badge.label}` : label}
                data-nav-active={isActive ? "" : undefined}
                className={`nav-link relative inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-sm lg:px-2.5 xl:px-3 font-medium ${FOCUS_RING} ${
                  isActive ? "text-foreground" : "text-muted hover:text-foreground"
                }`}
              >
                {Icon && (
                  <Icon
                    className={`hidden h-4 w-4 shrink-0 transition-colors duration-300 lg:block ${isActive ? "text-accent-bright" : ""}`}
                    aria-hidden
                  />
                )}
                {label}
                {badge && <Badge badge={badge} />}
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

function Badge({ badge }: { badge: NavBadge }) {
  return (
    <span
      className={`hidden rounded-full px-1.5 font-mono text-[11px] leading-[18px] tabular-nums transition-colors duration-300 lg:inline-block ${
        badge.complete ? "bg-accent/15 text-accent-bright" : "bg-white/[0.08] text-muted"
      }`}
      aria-hidden
    >
      {badge.text}
    </span>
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
        aria-label={activeLeague ? `Korvpall: ${activeLeague.label}` : "Korvpall"}
        data-nav-active={activeLeague ? "" : undefined}
        className={`nav-link nav-trigger relative inline-flex h-8 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-2 text-sm lg:px-2.5 xl:px-3 font-medium ${FOCUS_RING} ${
          activeLeague || open ? "text-foreground" : "text-muted hover:text-foreground"
        }`}
      >
        {activeLeague?.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={activeLeague.logo} alt="" width={20} height={20} className="hidden h-5 w-5 object-contain xl:block" />
        ) : (
          <LogoStack leagues={leagues} />
        )}
        <span aria-hidden>{activeLeague?.label ?? "Korvpall"}</span>
        <ChevronDown
          className={`-ml-0.5 h-3.5 w-3.5 text-muted transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      <div
        id={panelId}
        data-open={open ? "" : undefined}
        className="nav-dropdown glass absolute right-0 top-full z-50 mt-2.5 w-64 rounded-2xl border border-white/10 bg-[rgb(8_16_21/0.8)] p-1.5 shadow-[0_24px_48px_-16px_rgb(0_5_8/0.8),inset_0_1px_0_rgb(255_255_255/0.12)]"
      >
        <p className="px-2.5 pb-1.5 pt-1 font-mono text-[11px] text-muted">
          Korvpall · {leagues.length} liigat
        </p>
        <ul ref={listRef} onKeyDown={onListKeyDown} className="flex flex-col gap-0.5">
          {leagues.map(({ id, label, logo }, i) => {
            const isActive = id === active;
            return (
              <li key={id} className="nav-dropdown-item" style={{ "--i": i } as CSSProperties}>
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
                      width={28}
                      height={28}
                      className={`h-7 w-7 shrink-0 object-contain transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        isActive ? "" : "opacity-60 group-hover:scale-110 group-hover:opacity-100"
                      }`}
                    />
                  )}
                  {label}
                  {isActive && <span className="glow-sm ml-auto h-1.5 w-1.5 rounded-full bg-accent-bright" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// Kui ükski liiga pole valitud, näitab nupp kõiki logosid kattuva virnana; hoveril hargneb virn keskelt laiali.
// Logod alates 1280 px: kitsamal ekraanil ei mahuks vaadete riba muidu ühele reale.
function LogoStack<T extends string>({ leagues }: { leagues: SideMenuItem<T>[] }) {
  return (
    <span className="hidden xl:flex" style={{ "--mid": (leagues.length - 1) / 2 } as CSSProperties} aria-hidden>
      {leagues.map(({ id, logo }, i) =>
        logo ? (
          <span
            key={id}
            className="nav-stack-item grid h-5 w-5 place-items-center rounded-full bg-[rgb(11_22_28)] ring-1 ring-white/15 [&:not(:first-child)]:-ml-1.5"
            style={{ "--i": i, zIndex: leagues.length - i } as CSSProperties}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="" width={14} height={14} className="h-3.5 w-3.5 object-contain" />
          </span>
        ) : null,
      )}
    </span>
  );
}
