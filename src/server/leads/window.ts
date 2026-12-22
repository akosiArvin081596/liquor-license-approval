// The "new" window in Texas time. No imports, so the e2e fixture can load it under Playwright too.

export const TEXAS_TIME_ZONE = "America/Chicago";

const DAY_MS = 24 * 60 * 60 * 1000;

const texasDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TEXAS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date in Texas, as UTC midnight: the form Prisma uses for `@db.Date` columns. */
export function texasToday(now: Date): Date {
  return new Date(`${texasDateFormat.format(now)}T00:00:00.000Z`);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export type DateWindow = { start: Date; end: Date };

/** From today minus `windowDays` up to today, both inclusive (plan A1: 30 days on Dec 21 starts Nov 21). */
export function newWindow(windowDays: number, now: Date): DateWindow {
  const end = texasToday(now);
  return { start: addDays(end, -windowDays), end };
}

export function isInWindow(date: Date | null | undefined, window: DateWindow): boolean {
  if (!date) return false;
  return date.getTime() >= window.start.getTime() && date.getTime() <= window.end.getTime();
}
