// Reads the usage limit messages Claude, ChatGPT and Gemini show, and the reset
// time they name. Shared by the browser extension and Hopper's Limit hit dialog.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Limits reset within a week; anything later is a misread. */
const MAX_AHEAD = 8 * DAY;

const LIMIT_PHRASES = [
  // "You've hit your limit", "You've reached the current usage cap for GPT-4"
  /\b(?:you(?:'|’)?ve|you have) (?:hit|reached|used up)\b.{0,60}?\b(?:limit|cap)\b/i,
  // "5-hour limit reached", "Usage limit reached"
  /\b(?:limit|cap) (?:reached|hit|exceeded)\b/i,
  // "You are out of free messages until 5 PM"
  /\bout of (?:free )?messages\b/i,
  // "Your limit resets at 3:00 PM"
  /\blimit (?:will )?resets?\b/i,
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const RELATIVE = /\bin (\d{1,3})\s*(hours?|hrs?|h|minutes?|mins?|m)\b(?:\s*(?:and\s*)?(\d{1,2})\s*(?:minutes?|mins?|m)\b)?/i;
const CLOCK_12 = /\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?\s*m\b\.?/i;
const CLOCK_24 = /\b([01]?\d|2[0-3]):([0-5]\d)\b/;
const MONTH_DAY = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i;
const DAY_MONTH = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\b/i;
const WEEKDAY = /\b(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs?|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/i;
const TOMORROW = /\btomorrow\b/i;

/** True when the text is a usage limit message rather than ordinary text. */
export function isLimitMessage(text) {
  return LIMIT_PHRASES.some((re) => re.test(text));
}

/**
 * The reset time a limit message names, as epoch ms, or null when it names
 * none or one that cannot be right. Times are read in local time.
 */
export function readResetTime(text, now) {
  const at = relativeTime(text, now) ?? clockTime(text, now);
  return at !== null && at > now && at <= now + MAX_AHEAD ? at : null;
}

function relativeTime(text, now) {
  const m = RELATIVE.exec(text);
  if (!m) return null;
  const amount = Number(m[1]);
  const minutes = /^h/i.test(m[2]) ? amount * 60 + Number(m[3] ?? 0) : amount;
  return now + minutes * 60_000;
}

function clockTime(text, now) {
  const clock = readClock(text);
  if (!clock) return null;
  const d = new Date(now);
  d.setHours(clock.hours, clock.minutes, 0, 0);

  const date = readMonthDay(text);
  const weekday = WEEKDAY.exec(text);
  if (date) {
    d.setMonth(date.month, date.day);
    // "Jan 2" seen in late December means next year.
    if (d.getTime() < now - DAY) d.setFullYear(d.getFullYear() + 1);
  } else if (weekday) {
    const target = WEEKDAYS.indexOf(weekday[1].slice(0, 3).toLowerCase());
    d.setDate(d.getDate() + ((target - d.getDay() + 7) % 7));
    if (d.getTime() <= now) d.setDate(d.getDate() + 7);
  } else if (TOMORROW.test(text)) {
    d.setDate(d.getDate() + 1);
  } else if (d.getTime() <= now) {
    d.setDate(d.getDate() + 1);
  }
  return d.getTime();
}

function readClock(text) {
  const m12 = CLOCK_12.exec(text);
  if (m12) {
    const h = Number(m12[1]);
    const minutes = Number(m12[2] ?? 0);
    if (h < 1 || h > 12 || minutes > 59) return null;
    const pm = m12[3].toLowerCase() === "p";
    return { hours: (h % 12) + (pm ? 12 : 0), minutes };
  }
  const m24 = CLOCK_24.exec(text);
  return m24 ? { hours: Number(m24[1]), minutes: Number(m24[2]) } : null;
}

function readMonthDay(text) {
  const md = MONTH_DAY.exec(text);
  const dm = md ? null : DAY_MONTH.exec(text);
  if (!md && !dm) return null;
  const month = MONTHS.indexOf((md ? md[1] : dm[2]).slice(0, 3).toLowerCase());
  const day = Number(md ? md[2] : dm[1]);
  return day >= 1 && day <= 31 ? { month, day } : null;
}
