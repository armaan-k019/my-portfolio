import { generate } from "./generate";

export interface Ask { quality: number; reach: number }

// Builds the world off the main thread and hands its buffers over.
self.onmessage = (e: MessageEvent<Ask>) => {
  const w = generate(e.data.quality, e.data.reach);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(w, [
    w.position.buffer, w.normal.buffer, w.color.buffer, w.radius.buffer,
  ]);
};
