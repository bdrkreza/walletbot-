/**
 * The bills' days as a calendar file (.ics), to put them in the phone's own calendar (Google
 * Calendar, Samsung, Outlook): what /bills shows, a year ahead, each an all-day event with a
 * reminder the evening before. Each keeps the same UID from one file to the next, so a calendar
 * that is given a newer file changes the old events rather than adding them twice. Pure.
 */

/** How far ahead the file looks, in days. */
export const CALENDAR_DAYS = 365;
/** The reminder: 3 hours before an all-day event starts, 9 in the evening the day before. */
export const REMIND = "-PT3H";

export interface CalendarEvent {
  /** Stable for the same bill on the same day, across files. */
  uid: string;
  /** YYYY-MM-DD. */
  date: string;
  summary: string;
  description?: string | null;
}

/** Text as an iCalendar value: backslashes, commas, semicolons and line breaks escaped. */
export function icsText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const encoder = new TextEncoder();

/**
 * A content line folded as the standard asks: at most 75 bytes a line, the rest on lines that
 * start with a space. Cut between letters only, never inside one (Bangla takes 3 bytes a letter).
 */
export function fold(line: string): string {
  const out: string[] = [];
  let part = "";
  let size = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    // The first line holds 75 bytes; the others 74 after their leading space.
    if (size + n > (out.length ? 74 : 75)) {
      out.push(part);
      part = "";
      size = 0;
    }
    part += ch;
    size += n;
  }
  out.push(part);
  return out.join("\r\n ");
}

const day = (date: string) => date.replace(/-/g, "");

/** The day after, for an all-day event's end (not included). */
function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** A UID part from a key: letters, digits and - only. */
const uidPart = (key: string) => key.replace(/[^A-Za-z0-9-]/g, "-");

/** The calendar file: `name` is what the calendar is called, `now` when the file was made (an ISO time). */
export function toIcs(events: CalendarEvent[], { name, now }: { name: string; now: string }): string {
  const stamp = now.replace(/[-:]/g, "").replace(/\.\d+/, "").slice(0, 15) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//My Wallet//Bills//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${icsText(name)}`];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uidPart(e.uid)}@my-wallet`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(e.date)}`,
      `DTEND;VALUE=DATE:${day(nextDay(e.date))}`,
      `SUMMARY:${icsText(e.summary)}`,
      ...(e.description ? [`DESCRIPTION:${icsText(e.description)}`] : []),
      // A bill's day doesn't make the user busy.
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsText(e.summary)}`,
      `TRIGGER:${REMIND}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
