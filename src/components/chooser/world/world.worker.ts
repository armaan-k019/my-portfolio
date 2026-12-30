import { fill, generate, type Piece } from "./generate";

export interface Ask { quality: number; reach: number }
export interface AskSlab extends Ask { piece: Piece }

// Builds the world off the main thread and hands its buffers over: the view
// from the door, or one slab of the walk.
self.onmessage = (e: MessageEvent<Ask | AskSlab>) => {
  const a = e.data;
  const w = "piece" in a ? fill(a.quality, a.reach, a.piece) : generate(a.quality, a.reach);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(
    w, Object.values(w).filter((v) => ArrayBuffer.isView(v)).map((v) => v.buffer),
  );
};
