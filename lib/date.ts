const WEEKDAY_LABELS = ["E", "T", "K", "N", "R", "L", "P"];

export interface WeekDay {
  date: string;
  label: string;
}

// Local (not UTC) calendar date — new Date().toISOString() converts to UTC
// first, which is the wrong day for a few hours around local midnight.
export function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayDate(): string {
  return toDateString(new Date());
}

export function getCurrentWeekDates(): WeekDay[] {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;

  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);

  return WEEKDAY_LABELS.map((label, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return { date: toDateString(d), label };
  });
}

/** Jooksva kuu kõik päevad; label on nädalapäeva täht nagu getCurrentWeekDates'is. */
export function getCurrentMonthDates(): WeekDay[] {
  const now = new Date();
  const count = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), i + 1);
    return { date: toDateString(d), label: WEEKDAY_LABELS[(d.getDay() + 6) % 7] };
  });
}

export function nextDate(date: string): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** ISO kuupäev nihutatuna päevade võrra (negatiivne = varasem), UTC-s nagu nextDate. */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function toDayRange(date: string): { start: string; end: string } {
  return { start: `${date}T00:00:00.000Z`, end: `${nextDate(date)}T00:00:00.000Z` };
}

export function getCurrentMonthRange(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
  return { start, end };
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return "Good night";
  if (hour < 11) return "Good morning";
  if (hour < 18) return "Good afternoon";
  if (hour < 23) return "Good evening";
  return "Good night";
}
