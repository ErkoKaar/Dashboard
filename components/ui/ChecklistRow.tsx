"use client";

import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

// Kontrollnimekirja rida (Today's Tasks, Habits): linnuke vasakul esimese rea kõrgusel, tekst murdub
// nii mitmele reale kui vaja. Rea kõrgus tuleb tekstist, mitte ruudustikust, nii et midagi ei lõigata.

/** Rea tekst: leading-6 = linnukese kõrgus; anywhere murrab ka tühikuta pika sõna. */
export function checklistTextClass(done: boolean): string {
  return `block text-sm leading-6 text-foreground [overflow-wrap:anywhere] ${done ? "font-semibold" : ""}`;
}

interface ChecklistRowProps {
  done: boolean;
  /** Muutmisel esile tõstetud, valmis tooni asemel. */
  active?: boolean;
  leading: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function ChecklistRow({ done, active, leading, trailing, children, className = "" }: ChecklistRowProps) {
  // Valgusjoon jookseb üle rea ainult siis, kui rida saab tehtuks, mitte laadimisel.
  const wasDone = useRef(done);
  const [shineKey, setShineKey] = useState(0);
  useEffect(() => {
    if (done && !wasDone.current && !active) setShineKey((key) => key + 1);
    wasDone.current = done;
  }, [done, active]);

  // Tehtud rea aktsenditoon on eraldi kihil (.row-fill), et see saaks linnukese järel vasakult
  // sisse pühkida; rea enda taust jääb samaks.
  const tone = active
    ? "border-accent/60 bg-white/[0.06]"
    : done
      ? "border-accent/45 bg-white/[0.025] shadow-[0_8px_24px_-16px_var(--accent)]"
      : "border-transparent bg-white/[0.025] hover:bg-white/[0.055]";
  return (
    <div
      data-row
      className={`group/row tile-enter relative isolate flex items-start gap-3 rounded-xl border px-3 py-2.5 ${tone} ${className}`}
    >
      <span
        data-on={done && !active ? "" : undefined}
        className="row-fill pointer-events-none absolute inset-0 -z-10 origin-left rounded-[inherit] bg-accent/[0.13]"
        aria-hidden
      />
      {/* Oma lõikav kiht: rida ise ei lõika, sest linnukese sädemed lendavad reast välja. */}
      {shineKey > 0 && (
        <span
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
          aria-hidden
        >
          <span key={shineKey} className="row-shine absolute inset-y-0 -left-1/2 w-1/2" />
        </span>
      )}
      <span className="flex h-6 shrink-0 items-center">{leading}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {trailing && <span className="flex h-6 shrink-0 items-center gap-1.5">{trailing}</span>}
    </div>
  );
}

/**
 * Rea tegevusnupp (nt X). Hiirega näha rea kohal või fookuses, puuteekraanil kogu aeg, sest seal
 * pole hoverit (puude võltshover ei peida seda). 36 px ala, aga rea kõrgust ei kasvata (-my).
 */
export function ChecklistRowAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="-my-1.5 -mr-1.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted transition-[opacity,color,background-color] duration-150 ease-[ease] hover:bg-white/[0.06] hover:text-destructive focus-visible:opacity-100 group-focus-within/row:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover/row:opacity-100"
    >
      {children}
    </button>
  );
}

interface ChecklistRowEditorProps {
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  onCancel: () => void;
  "aria-label": string;
}

/** Rea sees muutmine: lahter kasvab koos tekstiga, Enter salvestab, Escape loobub. */
export function ChecklistRowEditor({ value, onChange, onCommit, onCancel, ...props }: ChecklistRowEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  // Kursor teksti lõppu: pikka kirjet muudetakse enamasti lõpust.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onCommit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onCommit();
        }
        if (e.key === "Escape") onCancel();
      }}
      className="block w-full resize-none overflow-hidden bg-transparent text-sm leading-6 text-foreground outline-none [overflow-wrap:anywhere]"
      {...props}
    />
  );
}
