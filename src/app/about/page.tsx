import type { Metadata } from "next";
import fs from "fs";
import path from "path";
import SketchbookGrid, { type SketchbookEntry } from "@/components/SketchbookGrid";

export const metadata: Metadata = {
  title: "About | Armaan Kazi",
  description:
    "More about Armaan Kazi: sketchbook pages and favorite things.",
};

// Sketchbook pages are image files dropped into public/sketchbook/, shown in
// filename order (page-01.jpg, page-02.jpg, ...). An empty folder shows "Coming soon".
function getSketchbookEntries(): SketchbookEntry[] {
  const dir = path.join(process.cwd(), "public", "sketchbook");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((f) => ({ src: `/sketchbook/${f}` }));
}

const favColumns = [
  {
    label: "Watches",
    labelColor: "text-sage",
    dotColor: "bg-sage",
    items: ["Ted Lasso", "Demolition", "Chhichhore"],
  },
  {
    label: "Reads",
    labelColor: "text-darkblue",
    dotColor: "bg-darkblue",
    items: ["The Catcher in the Rye", "Crime and Punishment", "A Canticle for Leibowitz"],
  },
  {
    label: "Listens",
    labelColor: "text-terracotta",
    dotColor: "bg-terracotta",
    items: ["End of Summer by Tame Impala", "Runaway by Kanye West", "Eyes Without a Face by Billy Idol"],
  },
  {
    label: "Sports Teams",
    labelColor: "text-darkblue",
    dotColor: "bg-darkblue",
    items: ["Baltimore Ravens", "Washington Wizards", "Brighton & Hove Albion"],
  },
  {
    label: "Favorite Architects",
    labelColor: "text-sage",
    dotColor: "bg-sage",
    items: ["Louis Kahn", "Tadao Ando", "Peter Zumthor"],
  },
  {
    label: "Destinations",
    labelColor: "text-terracotta",
    dotColor: "bg-terracotta",
    items: ["Mumbai", "Iceland", "Amsterdam"],
  },
];

export default function AboutPage() {
  const sketchbook = getSketchbookEntries();

  return (
    <div className="min-h-screen">
      <div className="max-w-5xl mx-auto px-6 pt-16 md:pt-24 pb-20">

        <section className="mb-16">
          <h1 className="font-display display-lg font-semibold text-ink mb-6">More about me</h1>
        </section>

        <section className="mb-16">
          <p className="eyebrow mb-3">Favorites</p>
          <hr className="rule mb-6" />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3">
            {favColumns.map((col) => (
              <div key={col.label} className="flex items-start gap-2">
                <div className="min-w-0">
                  <p className={`text-xs font-semibold ${col.labelColor} mb-0.5`}>{col.label}</p>
                  <p className="text-xs text-brown-light leading-snug">{col.items.join(" · ")}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <p className="eyebrow mb-3">Pages from my sketchbook</p>
          <hr className="rule mb-6" />
          {sketchbook.length > 0 ? <SketchbookGrid entries={sketchbook} /> : <p className="meta">Coming soon</p>}
        </section>

      </div>
    </div>
  );
}
