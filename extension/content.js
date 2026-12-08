// Watches the page for a usage limit message. Only short pieces of text that
// mention a limit go to the background worker, which decides whether to tell
// Hopper. Nothing leaves this computer.

const HINT = /\b(?:limit|cap)\b|out of (?:free )?messages/i;
// Conversation text and fields: a chat about limits is not a limit.
const SKIP = [
  "[data-message-author-role]",
  "[data-testid='user-message']",
  ".font-user-message",
  ".font-claude-message",
  ".font-claude-response",
  "user-query",
  "message-content",
  "[contenteditable]",
  "textarea",
  "pre",
  "code",
].join(",");
const MAX_LENGTH = 300;

const sent = new Set();
const pending = new Set();
let timer = 0;

/** The largest short block around a text node, so "Limit reached" and "resets 3pm" in sibling spans read as one. */
function snippet(node) {
  let el = node.parentElement;
  if (!el || el.closest(SKIP)) return null;
  while (el.parentElement && el.parentElement !== document.body && el.parentElement.textContent.length <= MAX_LENGTH) {
    el = el.parentElement;
  }
  const text = el.textContent.replace(/\s+/g, " ").trim();
  return text.length <= MAX_LENGTH ? text : null;
}

function collect(root, into) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (HINT.test(root.data)) into.add(root);
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (HINT.test(n.data)) into.add(n);
  }
}

function flush() {
  timer = 0;
  const snippets = [];
  for (const node of pending) {
    const text = node.isConnected ? snippet(node) : null;
    if (text && !sent.has(text)) {
      sent.add(text);
      snippets.push(text);
    }
  }
  pending.clear();
  if (snippets.length) chrome.runtime.sendMessage({ snippets }).catch(() => {});
}

function schedule() {
  if (!timer) timer = setTimeout(flush, 800);
}

new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (m.type === "characterData") collect(m.target, pending);
    else m.addedNodes.forEach((n) => collect(n, pending));
  }
  if (pending.size) schedule();
}).observe(document.body, { childList: true, subtree: true, characterData: true });

collect(document.body, pending);
schedule();
