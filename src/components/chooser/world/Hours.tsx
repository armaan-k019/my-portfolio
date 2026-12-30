"use client";
/* eslint-disable @next/next/no-img-element -- already sized and compressed for a phone */

import { useEffect, useRef, useState } from "react";
import { LOOP } from "./generate";
import { moodAt } from "./journey";
import { tell } from "./page-mood";

// The walk's day on a phone: the same hall from the same spot at four hours,
// one picture fading into the next. Each is the desktop scene, rendered at that
// point of the walk, and is only fetched when its turn comes. The first is the
// still already on the page.
const HOURS = [
  { at: 0, src: "/landing/world-phone.webp" },
  { at: 19, src: "/landing/world-phone-dusk.webp" },
  { at: 42, src: "/landing/world-phone-night.webp" },
  { at: 70, src: "/landing/world-phone-mist.webp" },
];
const STAY = 9000, FADE = 6000;

export default function Hours({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // The hour showing, and the one fading in over it.
  const [now, setNow] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const faded = useRef(0); // milliseconds into the fade, kept while paused

  useEffect(() => {
    const page = ref.current?.closest<HTMLElement>("[data-stage]")?.parentElement;
    if (!page || paused) return;
    let dead = false, timer: ReturnType<typeof setTimeout>;
    if (next === null) {
      const to = (now + 1) % HOURS.length;
      timer = setTimeout(() => {
        const img = new Image();
        img.src = HOURS[to].src;
        // If it can't be fetched, stay at this hour.
        img.decode().then(() => { if (!dead) { faded.current = 0; setNext(to); } }, () => {});
      }, STAY);
    } else {
      // The page's ink turns with the picture, through the same light as the walk.
      const from = HOURS[now].at, to = next === 0 ? LOOP : HOURS[next].at;
      let last = performance.now();
      const turn = () => {
        const time = performance.now();
        faded.current += time - last;
        last = time;
        const t = Math.min(1, faded.current / FADE);
        tell(page, moodAt(from + (to - from) * t));
        if (t < 1) timer = setTimeout(turn, 120);
        else { setNow(next); setNext(null); }
      };
      turn();
    }
    return () => { dead = true; clearTimeout(timer); };
  }, [now, next, paused]);

  useEffect(() => {
    const page = ref.current?.closest<HTMLElement>("[data-stage]")?.parentElement;
    return () => { if (page) tell(page, null); };
  }, []);

  const cover = "absolute inset-0 h-full w-full object-cover";
  return (
    <div ref={ref} data-hour={next ?? now}>
      <img src={HOURS[now].src} alt="" className={cover} />
      {next !== null && (
        <img key={next} src={HOURS[next].src} alt="" className={cover} style={{ animation: `fade-in ${FADE}ms ease-in-out both`, animationPlayState: paused ? "paused" : "running" }} />
      )}
    </div>
  );
}
