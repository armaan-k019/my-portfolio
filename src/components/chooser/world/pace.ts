// Keeps the world smooth on a slower computer. Every 90 frames, if they ran
// late, it gives up some pixels, then some splats, and it goes on watching for
// as long as the walk lasts, since some stretches cost more than others. If a
// step did not help, the limit is elsewhere (another program, or a computer
// saving power): it takes that step back and leaves things be for a while.
const FRAMES = 90;
const LATE = 19.5;  // milliseconds a frame, on average
const LEAVE = 14;   // stretches of FRAMES to wait after a step that did not help

export interface Detail { quality: number; keep: number } // most pixels per CSS pixel, and share of splats drawn

export function pacer(quality: number) {
  const now: Detail = { quality, keep: 1 };
  let was: Detail = { ...now };
  // `slow` starts at 1 so a slow start is dealt with at once. Later it takes two
  // stretches in a row, each with over a quarter of its frames late, so a hitch
  // of up to 45 frames costs no detail wherever it falls.
  let frames = 0, spent = 0, late = 0, before = 0, slow = 1, leave = 0;
  return {
    now,
    // Takes how long a frame took and the pixels per CSS pixel it was drawn at.
    // True when `now` has changed.
    frame(ms: number, ratio: number): boolean {
      spent += ms;
      if (ms > LATE) late++;
      if (++frames < FRAMES) return false;
      const mean = spent / frames, strained = mean > LATE && late > FRAMES / 4;
      frames = spent = late = 0;
      if (leave > 0) { leave--; return false; }
      if (before && mean > before * 0.93) {
        Object.assign(now, was);
        before = slow = 0;
        leave = LEAVE;
        return true;
      }
      if (!strained) { before = slow = 0; return false; }
      if (!before && ++slow < 2) return false;
      was = { ...now };
      // Pixels first, if there are any to spare: not on a 1x screen.
      if (ratio > 1) now.quality = Math.max(1, ratio - 0.5);
      else if (now.keep > 0.4) now.keep *= 0.7;
      else { before = slow = 0; leave = LEAVE; return false; }
      before = mean;
      return true;
    },
  };
}
