// Lane A. Server-Sent Events helper for /api/analyze. Server code only.
import type { RunEvent } from "./types";

export type Emit = (e: RunEvent) => void;

/** Builds an SSE Response; `run` receives emit() and the stream closes when it resolves. Errors become a non-fatal error event. */
export function sseResponse(run: (emit: Emit) => Promise<void>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit: Emit = (e) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      try {
        await run(emit);
      } catch (err) {
        emit({ type: "error", message: err instanceof Error ? err.message : String(err), t: Date.now() });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
