export interface SseMessage {
  event: string;
  data: string;
}

/**
 * Splits a server-sent events stream into messages. EventSource cannot send
 * an Authorization header, so the stream is read with fetch instead.
 */
export function createSseParser(onMessage: (message: SseMessage) => void): (chunk: string) => void {
  let buffer = "";
  return (chunk) => {
    buffer += chunk.replace(/\r\n?/g, "\n");
    let end: number;
    while ((end = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      // Blocks without data are keep-alive comments.
      if (data.length) onMessage({ event, data: data.join("\n") });
    }
  };
}
