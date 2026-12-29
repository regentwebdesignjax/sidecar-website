/**
 * Calendar days in the budget's time zone.
 *
 * The iPhone app uses the phone's own zone. A browser might be on a laptop
 * three zones away, so here days follow the zone saved with the budget, and a
 * purchase stays on the day it was made.
 */

/** A calendar day as `YYYY-MM-DD`. */
export type Day = string;

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(zone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(zone, formatter);
  }
  return formatter;
}

function wallClock(at: number, zone: string) {
  const get: Record<string, string> = {};
  for (const part of partsFormatter(zone).formatToParts(at)) get[part.type] = part.value;
  return get as Record<"year" | "month" | "day" | "hour" | "minute" | "second", string>;
}

const dayCache = new Map<string, Day>();

/**
 * Asked for every transaction on every redraw, so remembered by quarter hour:
 * no zone's midnight falls anywhere but on one.
 */
export function dayOf(at: number, zone: string): Day {
  const key = `${zone}|${Math.floor(at / 900_000)}`;
  let day = dayCache.get(key);
  if (!day) {
    const w = wallClock(at, zone);
    day = `${w.year}-${w.month}-${w.day}`;
    dayCache.set(key, day);
  }
  return day;
}

/** The instant a wall-clock hour on a day falls at in the zone. */
export function instantOn(day: Day, hour: number, zone: string): number {
  const target = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
  let guess = target;
  // Twice: the first correction can cross a daylight-saving change.
  for (let i = 0; i < 2; i++) {
    const w = wallClock(guess, zone);
    const seen = Date.parse(`${w.year}-${w.month}-${w.day}T${w.hour}:${w.minute}:${w.second}Z`);
    guess += target - seen;
  }
  return guess;
}

export function addDays(day: Day, count: number): Day {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
}

export const previousDay = (day: Day): Day => addDays(day, -1);

/** `Aug 9`, or `Aug 9, 2025` when it isn't this year. */
export function shortDay(day: Day, today: Day): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  }).format(Date.parse(`${day}T00:00:00Z`));
}

/** `Fri` or `Friday`. */
export const weekday = (day: Day, length: "short" | "long"): string =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: length }).format(
    Date.parse(`${day}T00:00:00Z`),
  );

/** `Tuesday, December 29`. */
export const longDay = (day: Day): string =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(Date.parse(`${day}T00:00:00Z`));

/** `Today` / `Yesterday` / `Aug 9`. */
export function dayLabel(day: Day, today: Day): string {
  if (day === today) return "Today";
  if (day === previousDay(today)) return "Yesterday";
  return shortDay(day, today);
}

/**
 * The timestamp to save for a chosen day: now for today, otherwise midday, so
 * the entry can't slip onto a neighbouring day in a nearby zone.
 */
export function occurredAtFor(day: Day, zone: string, now: number): string {
  return new Date(day === dayOf(now, zone) ? now : instantOn(day, 12, zone)).toISOString();
}

/**
 * The zone to use for a budget. "UTC" is what the database stores when it was
 * never told, so the browser's own zone is the better answer then.
 */
export function budgetZone(saved: string | null | undefined): string {
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  if (!saved || saved === "UTC") return local;
  try {
    partsFormatter(saved);
    return saved;
  } catch {
    return local;
  }
}
