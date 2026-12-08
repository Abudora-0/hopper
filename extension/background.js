// Tells Hopper when this space's account hits its limit. config.json is
// written by Hopper each time it opens the space.
import { isLimitMessage, readResetTime } from "./limit.js";

const QUIET_MS = 60_000;
let lastReport = 0;

chrome.runtime.onMessage.addListener((message) => {
  const text = Array.isArray(message?.snippets) ? message.snippets.find(isLimitMessage) : undefined;
  if (text) void report(text);
});

async function report(text) {
  const now = Date.now();
  if (now - lastReport < QUIET_MS) return;
  lastReport = now;
  try {
    const config = await (await fetch(chrome.runtime.getURL("config.json"))).json();
    await fetch(`http://127.0.0.1:${config.port}/limit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ accountId: config.accountId, resetAt: readResetTime(text, now) }),
    });
  } catch {
    // Hopper is not running. The user can still press Limit hit.
  }
}
