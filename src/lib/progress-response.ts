import type { ProgressEvent, ReportImageProgress } from "./image-progress";

// Each event is flushed separately; no shared job state or polling is needed.
export function progressResponse<T>(work: (report: ReportImageProgress) => Promise<T>) {
  let cancelled = false;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ProgressEvent<T>) => {
        if (!cancelled) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const data = await work((progress) => send({ type: "progress", progress }));
        send({ type: "result", data });
      } catch (error) {
        send({ type: "error", error: error instanceof Error ? error.message : "图片处理失败" });
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() { cancelled = true; }
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no"
    }
  });
}
