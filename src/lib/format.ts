import {
  differenceInMinutes,
  format,
  formatDistanceToNowStrict,
  isSameDay,
} from "date-fns";
import { es } from "date-fns/locale";

/** Formats a date in an arbitrary IANA timezone without extra dependencies. */
export function formatInTimeZone(
  date: Date,
  timeZone: string,
  pattern: "HH:mm" | "dd/MM" | "dd/MM HH:mm" | "full",
): string {
  const options: Intl.DateTimeFormatOptions = { timeZone };

  switch (pattern) {
    case "HH:mm":
      options.hour = "2-digit";
      options.minute = "2-digit";
      options.hour12 = false;
      break;
    case "dd/MM":
      options.day = "2-digit";
      options.month = "2-digit";
      break;
    case "dd/MM HH:mm":
      options.day = "2-digit";
      options.month = "2-digit";
      options.hour = "2-digit";
      options.minute = "2-digit";
      options.hour12 = false;
      break;
    case "full":
      options.dateStyle = "full";
      options.timeStyle = "short";
      break;
  }

  return new Intl.DateTimeFormat("es-ES", options).format(date);
}

const LOCAL_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** Milliseconds `timeZone` is ahead of UTC at the given instant. */
function timeZoneOffset(date: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(date)
      .map((part) => [part.type, Number(part.value)]),
  );

  return (
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ) - Math.floor(date.getTime() / 1000) * 1000
  );
}

/**
 * Parses a date written as wall-clock time in `timeZone` ("2026-12-17T09:30").
 * A bare day means 00:00, or 23:59 with `endOfDay`. Strings that carry their
 * own offset are taken as they are.
 */
export function parseInTimeZone(
  value: string,
  timeZone: string,
  endOfDay = false,
): Date {
  const invalid = () => new Error(`Fecha no válida: "${value}"`);
  const match = LOCAL_DATE_TIME.exec(value.trim());

  if (!match) {
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(value.trim())) throw invalid();
    const date = new Date(value.trim());
    if (Number.isNaN(date.getTime())) throw invalid();
    return date;
  }

  const [year, month, day] = match.slice(1, 4).map(Number);
  const hour = match[4] ? Number(match[4]) : endOfDay ? 23 : 0;
  const minute = match[5] ? Number(match[5]) : endOfDay ? 59 : 0;
  const wall = new Date(
    Date.UTC(year, month - 1, day, hour, minute, Number(match[6] ?? 0)),
  );

  // `Date.UTC` rolls 31 Feb over to March instead of rejecting it.
  if (
    wall.getUTCMonth() !== month - 1 ||
    wall.getUTCDate() !== day ||
    wall.getUTCHours() !== hour ||
    wall.getUTCMinutes() !== minute
  ) {
    throw invalid();
  }

  // The offset depends on the instant, so refine once to settle DST changes.
  const guess = wall.getTime() - timeZoneOffset(wall, timeZone);
  return new Date(wall.getTime() - timeZoneOffset(new Date(guess), timeZone));
}

export function formatTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(new Date(date), "HH:mm", { locale: es });
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(new Date(date), "d MMM yyyy", { locale: es });
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(new Date(date), "d MMM yyyy · HH:mm", { locale: es });
}

export function formatDayLabel(date: Date | string): string {
  return format(new Date(date), "EEEE d 'de' MMMM", { locale: es });
}

export function formatRelative(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return formatDistanceToNowStrict(new Date(date), {
    locale: es,
    addSuffix: true,
  });
}

/** Renders a shift range compactly: "12 mar · 10:00 → 11:30". */
export function formatRange(start: Date | string, end: Date | string): string {
  const from = new Date(start);
  const to = new Date(end);

  if (isSameDay(from, to)) {
    return `${format(from, "d MMM", { locale: es })} · ${format(from, "HH:mm")} → ${format(to, "HH:mm")}`;
  }

  return `${format(from, "d MMM HH:mm", { locale: es })} → ${format(to, "d MMM HH:mm", { locale: es })}`;
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "—";
  if (minutes < 60) return `${Math.round(minutes)} min`;

  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function durationBetween(start: Date, end: Date): number {
  return Math.max(0, differenceInMinutes(end, start));
}

export function formatPercent(value: number, fractionDigits = 0): string {
  return `${value.toFixed(fractionDigits)}%`;
}

export function initials(name: string): string {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}
