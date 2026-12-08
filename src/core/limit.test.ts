import { describe, expect, it } from "vitest";
import { isLimitMessage, readResetTime } from "../../extension/limit.js";

// Monday 7 December 2026, 14:00 local time.
const now = new Date(2026, 11, 7, 14, 0).getTime();
const at = (month: number, day: number, h: number, m = 0) => new Date(2026, month, day, h, m).getTime();

describe("isLimitMessage", () => {
  it.each([
    "You've hit your limit · resets 3pm",
    "5-hour limit reached ∙ resets 7pm",
    "You’ve reached your usage limit. Your limit resets at 10:00 PM.",
    "You are out of free messages until 5 PM",
    "You've hit the Free plan limit for GPT-5. Responses will use another model until your limit resets after 3:42 PM.",
    "You've reached the current usage cap for GPT-4, please try again after 10:39 PM.",
    "You've reached your limit for 2.5 Pro until Dec 8, 3:15 AM",
  ])("spots %s", (text) => expect(isLimitMessage(text)).toBe(true));

  it.each([
    "Something went wrong. Please try again later.",
    "Set a speed limit for the robot",
    "What does a rate limit do?",
  ])("ignores %s", (text) => expect(isLimitMessage(text)).toBe(false));
});

describe("readResetTime", () => {
  it("reads a clock time later today", () => {
    expect(readResetTime("You've hit your limit · resets 3pm", now)).toBe(at(11, 7, 15));
    expect(readResetTime("Your limit resets at 10:00 PM.", now)).toBe(at(11, 7, 22));
    expect(readResetTime("try again after 16:30", now)).toBe(at(11, 7, 16, 30));
  });

  it("moves a time already past to tomorrow", () => {
    expect(readResetTime("resets 9am", now)).toBe(at(11, 8, 9));
    expect(readResetTime("resets tomorrow after 1:05 AM", now)).toBe(at(11, 8, 1, 5));
  });

  it("reads dates and weekdays", () => {
    expect(readResetTime("your limit for 2.5 Pro until Dec 8, 3:15 AM", now)).toBe(at(11, 8, 3, 15));
    expect(readResetTime("Weekly limit reached · resets Thu 9:00 AM", now)).toBe(at(11, 10, 9));
    expect(readResetTime("resets 11 Dec, 8 pm", now)).toBe(at(11, 11, 20));
    // Today's weekday with a time already past means next week.
    expect(readResetTime("resets Mon 9:00 AM", now)).toBe(at(11, 14, 9));
  });

  it("reads relative times", () => {
    expect(readResetTime("Try again in 45 minutes", now)).toBe(now + 45 * 60_000);
    expect(readResetTime("resets in 4 hr 30 min", now)).toBe(now + 270 * 60_000);
  });

  it("gives up without a usable time", () => {
    expect(readResetTime("You've hit your limit. Try again tomorrow.", now)).toBeNull();
    expect(readResetTime("You've reached your limit for 2.5 Pro", now)).toBeNull();
    expect(readResetTime("resets Jan 20, 9 AM", now)).toBeNull();
  });
});
