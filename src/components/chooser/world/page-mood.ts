import type { Mood } from "./journey";

// Tells the page over the world how dark it is behind it: --night runs 0 to 1,
// --veil is the haze behind the signature, and data-night is there while light
// ink reads better than dark, which ends sooner than it begins.
export function tell(page: HTMLElement, m: Pick<Mood, "night" | "reverse" | "veil"> | null) {
  if (!m) {
    page.style.removeProperty("--night");
    page.style.removeProperty("--veil");
    page.removeAttribute("data-night");
    return;
  }
  page.style.setProperty("--night", m.night.toFixed(2));
  page.style.setProperty("--veil", m.veil.map((v) => Math.round(v * 255)).join(" "));
  page.toggleAttribute("data-night", m.reverse > (page.hasAttribute("data-night") ? 0.75 : 0.85));
}
