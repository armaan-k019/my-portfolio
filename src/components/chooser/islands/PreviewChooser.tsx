"use client";

import { useSyncExternalStore } from "react";
import ChooserGrid, { type Tile } from "../ChooserGrid";
import Islands from "./Islands";

// The landing page as previews show it, never the live site (see app/page.tsx):
// the same four tiles, with a switch for three buildings on the Portfolio tile's
// island, and a view of all of them at once. ?tile= picks one, so a view can be
// linked to. Once one is chosen, this file and the other buildings go.
const TAKES = [
  { id: "dome", name: "Dome", visual: <Islands key="dome" building="dome" /> },
  { id: "earth", name: "Earth", visual: <Islands key="earth" building="earth" /> },
  { id: "shell", name: "Shell", visual: <Islands key="shell" building="shell" /> },
];
const CHOICES = [...TAKES, { id: "now", name: "Current" }, { id: "all", name: "All" }];

const EVENT = "tile-take";
const subscribe = (changed: () => void) => {
  addEventListener(EVENT, changed);
  addEventListener("popstate", changed);
  return () => { removeEventListener(EVENT, changed); removeEventListener("popstate", changed); };
};
const read = () => new URLSearchParams(location.search).get("tile");

export default function PreviewChooser({ tiles }: { tiles: Tile[] }) {
  // undefined on the server and for the first paint, so the scenes wait for the choice.
  const asked = useSyncExternalStore<string | null | undefined>(subscribe, read, () => undefined);
  const pick = asked === undefined ? null : CHOICES.find((c) => c.id === asked)?.id ?? "all";
  const choose = (id: string) => {
    history.replaceState(null, "", `?tile=${id}`);
    dispatchEvent(new Event(EVENT));
  };

  const at = tiles.findIndex((t) => t.site.name === "Portfolio"), portfolio = tiles[at];
  const take = TAKES.find((t) => t.id === pick);
  const shown = pick === "all"
    ? [...TAKES, { id: "now", name: "Current", visual: portfolio.visual }].map((t, i) => ({
        ...portfolio, visual: t.visual, site: { ...portfolio.site, index: i < 3 ? `Take ${i + 1}` : "Now", name: t.name, note: "Portfolio tile", blurb: "Three buildings for the Portfolio tile, and the one live today." },
      }))
    : tiles.map((t, i) => (i !== at ? t : { ...t, visual: take ? take.visual : pick ? t.visual : null }));

  return (
    <>
      <ChooserGrid key={pick === "all" ? "all" : "site"} tiles={shown} />
      <div role="group" aria-label="Portfolio tile, preview only" className="fixed inset-x-0 bottom-14 z-40 mx-auto flex w-max border border-ink/20 bg-paper font-mono text-[11px] text-ink sm:bottom-auto sm:left-auto sm:right-2 sm:top-2 sm:mx-0 sm:flex-col md:right-4 md:top-4 md:flex-row">
        {CHOICES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={pick === c.id}
            onClick={() => choose(c.id)}
            className="px-3 py-2.5 sm:py-1.5 md:py-2.5 transition-colors hover:bg-ink/10 aria-pressed:bg-ink aria-pressed:text-paper"
          >
            {c.name}
          </button>
        ))}
      </div>
    </>
  );
}
