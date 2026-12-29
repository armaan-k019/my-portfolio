import { loadSkillGraph, SKILLS_REPO_URL, type SkillKind, type SkillNode } from "@/lib/skills-graph";
import SkillsConstellation from "@/components/setup/SkillsConstellation";

export const metadata = { title: "Setup | Armaan Kazi" };

// Rebuilt daily so the page follows the ark-skills repo.
export const revalidate = 86400;

// The first sentence of a description, for the index below the graph.
function firstSentence(text: string | null) {
  if (!text) return null;
  const m = text.match(/^(.+?[.!?])(\s|$)/);
  return m ? m[1] : text;
}

export default async function SetupPage() {
  const graph = await loadSkillGraph(revalidate);
  const count = (kind: SkillKind) => graph?.nodes.filter((n) => n.kind === kind).length ?? 0;
  const stats: [string, number][] = graph
    ? [
        ["skills", count("skill")],
        ["subagents", count("agent")],
        ["hooks", count("hook")],
        ["references", graph.edges.length],
      ]
    : [];

  return (
    <div className="max-w-7xl mx-auto px-6 pt-12 pb-20">
      <header className="mb-10 grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <p className="eyebrow mb-3">ark-skills</p>
          <h1 className="font-display display-lg font-semibold text-ink mb-4">Setup</h1>
          <p className="text-ink/80 max-w-xl text-lg leading-relaxed">
            The skills, subagents, and hooks I run Claude Code with, and how they reference each other. Every node is a
            file in ark-skills, and the map is generated from those files.
          </p>
          <a
            href={SKILLS_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-terracotta px-5 text-sm font-medium text-paper transition-colors hover:bg-terracotta-dark"
          >
            View the repository <span aria-hidden="true">↗</span>
          </a>
        </div>
        {graph && (
          <dl className="grid grid-cols-2 gap-px border border-[var(--color-line)] bg-[var(--color-line)] sm:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="flex flex-col bg-paper px-5 py-4">
                <dt className="meta order-2 mt-1 uppercase">{label}</dt>
                <dd className="font-display tnum text-4xl font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      {graph ? (
        <>
          <SkillsConstellation graph={graph} />

          <section className="mt-20">
            <h2 className="font-display display-md font-semibold text-ink">Index</h2>
            <p className="mt-2 text-ink/70">Everything on the map, by family. Each entry opens its source.</p>
            <nav aria-label="Families" className="mt-6 flex flex-wrap gap-2">
              {graph.families.map((f) => (
                <a
                  key={f.id}
                  href={`#${f.id}`}
                  className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[var(--color-line)] bg-paper px-3 text-sm text-ink transition-colors hover:border-terracotta"
                >
                  <span className="h-2 w-2 rounded-full ring-1 ring-black/10" style={{ background: f.color }} />
                  {f.label}
                </a>
              ))}
            </nav>
            <div className="mt-8 gap-5 sm:columns-2 lg:columns-3">
              {graph.families.map((f) => {
                const members = graph.nodes.filter((n) => n.family === f.id);
                return (
                  <div
                    key={f.id}
                    id={f.id}
                    className="reveal card mb-5 scroll-mt-24 break-inside-avoid overflow-hidden !rounded-xl shadow-[var(--shadow-card)]"
                  >
                    <div className="h-1" style={{ background: f.color }} />
                    <h3 className="flex items-baseline justify-between gap-3 px-5 pt-4 pb-3">
                      <span className="font-display text-xl font-semibold text-ink">{f.label}</span>
                      <span className="meta">{members.length}</span>
                    </h3>
                    <ul className="border-t border-[var(--color-line)]">
                      {members.map((n: SkillNode) => (
                        <li key={n.id} className="border-b border-[var(--color-line)] last:border-b-0">
                          <a
                            href={`${SKILLS_REPO_URL}/blob/main/${n.path}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group block px-5 py-3 transition-colors hover:bg-cream-dark"
                          >
                            <span className="flex items-center justify-between gap-3 font-mono text-sm font-medium text-ink group-hover:text-terracotta">
                              {n.name}
                              <span aria-hidden="true" className="text-ink/30 group-hover:text-terracotta">↗</span>
                            </span>
                            {firstSentence(n.description) && (
                              <span className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink/65">{firstSentence(n.description)}</span>
                            )}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <p className="meta">
          The skills graph couldn&apos;t be loaded right now. It lives in{" "}
          <a href={SKILLS_REPO_URL} className="underline">ark-skills</a>.
        </p>
      )}
    </div>
  );
}
