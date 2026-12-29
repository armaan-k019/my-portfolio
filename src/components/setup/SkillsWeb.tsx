"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SkillGraph, SkillNode } from "@/lib/skills-graph";
import { SKILLS_REPO_URL } from "@/lib/skills-graph";
import { SPIDER_FULL_NAME, SPIDER_NAME } from "@/lib/guide/quips";
import type { Focus, WebScene } from "./web-scene";

// The ark-skills graph as a spider's web in the morning: every skill, agent,
// and hook is a dewdrop, every colored thread a reference from one file to
// another. Pull a drop and the ones it is tied to move with it; pick one and
// Nansi the spider walks there along the references. The panel beside it reads out
// what the drop is. three.js and the scene load only when this mounts.

const KIND_LABEL: Record<SkillNode["kind"], string> = { skill: "Skill", agent: "Subagent", hook: "Hook" };

export default function SkillsWeb({ graph }: { graph: SkillGraph }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WebScene | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState<boolean | null>(null);
  const pausedRef = useRef(false);
  const focusRef = useRef<Focus>({ selected: null, hovered: null, family: null });

  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const familyLabel = useMemo(() => new Map(graph.families.map((f) => [f.id, f.label])), [graph]);

  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(q.matches);
    read();
    q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);

  useEffect(() => {
    focusRef.current = { selected, hovered, family };
    sceneRef.current?.setFocus(focusRef.current);
  }, [selected, hovered, family]);

  useEffect(() => {
    pausedRef.current = paused;
    sceneRef.current?.setPaused(paused);
  }, [paused]);
  // A new drop is read from the top.
  useEffect(() => { panelRef.current?.scrollTo(0, 0); }, [selected]);

  useEffect(() => {
    const host = hostRef.current, overlay = overlayRef.current;
    if (!host || !overlay || reduced === null) return;
    let dead = false;
    import("./web-scene")
      .then(({ mountWeb }) => {
        if (dead) return;
        const scene = mountWeb(host, overlay, graph, {
          reduced,
          onHover: setHovered,
          onPick: (id) => { setSelected(id); setFamily(null); },
          onLost: () => setFailed(true),
        });
        if (!scene) return setFailed(true);
        sceneRef.current = scene;
        scene.setFocus(focusRef.current);
        scene.setPaused(pausedRef.current);
      })
      .catch(() => { if (!dead) setFailed(true); });
    return () => {
      dead = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [graph, reduced]);

  const shown = byId.get(hovered ?? selected ?? "") ?? null;
  const count = (kind: SkillNode["kind"]) => graph.nodes.filter((n) => n.kind === kind).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] overflow-hidden rounded-2xl border border-terracotta/15 bg-paper shadow-[var(--shadow-float)]">
      <div className="relative h-[68vh] min-h-[420px] lg:h-[78vh] bg-[#A9BFA9]">
        <div
          ref={hostRef}
          role="img"
          aria-label={`A web of ${graph.nodes.length} skills, subagents, and hooks, grouped into ${graph.families.length} families, with ${graph.edges.length} references between them. Everything on it is listed below.`}
          className="absolute inset-0"
        >
          <div ref={overlayRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
        </div>
        {failed && (
          <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-ink">
            This browser can&apos;t draw the web. Everything on it is listed below.
          </p>
        )}
        {!failed && (
          <div className="absolute left-3 bottom-3 flex flex-wrap items-center gap-2 pr-3 font-mono text-[11px] text-ink">
            {reduced === false && (
              <button type="button" onClick={() => setPaused(!paused)} className="bg-paper/90 px-2.5 py-1.5 transition-colors hover:bg-paper">
                {paused ? "Resume motion" : "Pause motion"}
              </button>
            )}
            <p className="pointer-events-none bg-paper/75 px-2.5 py-1.5">
              <span className="sm:hidden">{reduced ? "Tap a drop" : "Tap a drop, or hold and pull"}</span>
              <span className="hidden sm:inline">
                {reduced ? "Click a drop · drag the air to look around" : "Pull a drop · click one to send Nansi · drag the air to look around"}
              </span>
            </p>
          </div>
        )}
      </div>

      <aside ref={panelRef} className="border-t lg:border-t-0 lg:border-l border-terracotta/15 p-5 lg:h-[78vh] lg:overflow-y-auto">
        {shown ? (
          <NodeDetail
            node={shown}
            graph={graph}
            familyLabel={familyLabel.get(shown.family) ?? shown.family}
            byId={byId}
            onPick={(id) => {
              setSelected(id);
              setHovered(null);
              setFamily(null);
            }}
            onClear={selected ? () => setSelected(null) : undefined}
          />
        ) : (
          <div>
            <p className="text-sm leading-relaxed text-brown">
              Each drop is a file: {count("skill")} skills, {count("agent")} subagents, and {count("hook")} hooks. The{" "}
              {graph.edges.length} colored threads are references between them. The pale silk just holds it up.
            </p>
            <p className="mt-5 mb-2 font-mono text-[11px] text-brown-light">Families</p>
            <ul className="grid grid-cols-2 gap-1 lg:block lg:space-y-0.5">
              {graph.families.map((f) => {
                const on = family === f.id;
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setSelected(null);
                        setFamily(on ? null : f.id);
                      }}
                      className={`flex min-h-10 lg:min-h-9 w-full items-center gap-3 rounded-lg border px-2.5 py-1.5 text-left text-sm text-ink transition-colors ${on ? "border-terracotta/40 bg-terracotta/10" : "border-transparent hover:bg-terracotta/5"}`}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.color }} />
                      {f.label}
                      <span className="ml-auto font-mono text-xs text-brown-light">{graph.nodes.filter((n) => n.family === f.id).length}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-5 text-sm leading-relaxed text-brown-light">
              The best connected hang nearest the middle, and a longer file makes a bigger drop. {SPIDER_FULL_NAME}, {SPIDER_NAME} for short, walks the references to whatever you pick.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}

function NodeDetail({
  node,
  graph,
  familyLabel,
  byId,
  onPick,
  onClear,
}: {
  node: SkillNode;
  graph: SkillGraph;
  familyLabel: string;
  byId: Map<string, SkillNode>;
  onPick: (id: string) => void;
  onClear?: () => void;
}) {
  const out = graph.edges.filter((e) => e.source === node.id).map((e) => byId.get(e.target)!);
  const inc = graph.edges.filter((e) => e.target === node.id).map((e) => byId.get(e.source)!);
  const list = (title: string, items: SkillNode[]) =>
    items.length > 0 && (
      <div className="mt-5">
        <p className="font-mono text-[11px] text-brown-light mb-2">
          {title} <span className="text-ink">{items.length}</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onPick(n.id)}
              className="rounded-full border border-terracotta/20 bg-white/60 px-2.5 py-1 text-xs text-ink hover:border-terracotta hover:text-terracotta transition-colors"
            >
              <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: n.color }} />
              {n.name}
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: node.color }} />
        <span className="font-mono text-[11px] text-brown-light">
          <span className="text-ink">{KIND_LABEL[node.kind]}</span> · {familyLabel}
        </span>
        {onClear && (
          <button type="button" onClick={onClear} className="ml-auto font-mono text-[11px] text-brown-light underline underline-offset-4 hover:text-terracotta">
            Clear
          </button>
        )}
      </div>
      <h3 className="font-display text-2xl font-semibold text-ink break-words">{node.name}</h3>
      <p className="mt-1 font-mono text-[11px] text-brown-light">
        {node.lines} lines{node.vendored ? " · vendored" : ""}
        {node.evalStatus && node.evalStatus !== "unmeasured" ? ` · ${node.evalStatus}` : ""}
      </p>
      {node.description && <p className="mt-4 text-sm leading-relaxed text-brown">{node.description}</p>}
      {list("References", out)}
      {list("Referenced by", inc)}
      {node.path && (
        <a
          href={`${SKILLS_REPO_URL}/blob/main/${node.path}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-block font-mono text-[11px] text-terracotta underline underline-offset-4 hover:text-terracotta-dark"
        >
          Read the source ↗
        </a>
      )}
    </div>
  );
}
