import { describe, expect, it } from "vitest";
import { createSseParser, type SseMessage } from "./sse";

describe("createSseParser", () => {
  it("handles messages split across chunks and skips keep-alives", () => {
    const got: SseMessage[] = [];
    const parse = createSseParser((m) => got.push(m));
    parse("event: data-changed\nda");
    parse("ta: 7\n\n:\n\nevent: shortcut-errors\r\ndata: []\r\n\r\n");
    expect(got).toEqual([
      { event: "data-changed", data: "7" },
      { event: "shortcut-errors", data: "[]" },
    ]);
  });
});
