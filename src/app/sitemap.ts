import type { MetadataRoute } from "next";
import { projects } from "../../content/projects";
import { getBlogPosts, getResearchEntries } from "@/lib/mdx";

const BASE = "https://armaankazi.com";

// Public pages only. Unlisted project pages are left out on purpose.
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/home", "/about", "/journal", "/photography", "/architecture", "/setup"];
  const urls = [
    ...pages,
    ...projects.map((p) => `/projects/${p.slug}`),
    ...getBlogPosts().map((p) => `/blog/${p.slug}`),
    // shape-machine is shown on its work entry, not in the research list.
    ...getResearchEntries().filter((e) => e.slug !== "shape-machine").map((e) => `/research/${e.slug}`),
  ];
  return [...new Set(urls)].map((path) => ({ url: `${BASE}${path}` }));
}
