import { TEXAS_TIME_ZONE } from "@/server/leads/window";

// `@db.Date` columns arrive as UTC midnight, so calendar dates format in UTC to never shift a day.
const calendarDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const texasDate = new Intl.DateTimeFormat("en-US", {
  timeZone: TEXAS_TIME_ZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function formatCalendarDate(date: Date | null | undefined): string {
  return date ? calendarDate.format(date) : "Not given";
}

/** An instant (such as an import's "as of" time) as its date in Texas. */
export function formatTexasDate(date: Date): string {
  return texasDate.format(date);
}
