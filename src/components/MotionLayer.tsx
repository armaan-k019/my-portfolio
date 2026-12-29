"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

// The site's click feedback and page transitions, in one place so every page
// gets the same ones. Scroll motion is CSS only (globals.css, "Motion").
// Nothing here hides content: without JavaScript, or with reduced motion,
// links and buttons work exactly as they would without it.
//
// 1. Press: what you press goes in by the same few pixels whatever its size.
// 2. Mark: a click leaves the three axes the landing world draws at a point.
// 3. Travel: choosing a site on the landing page steps into its tile, going
//    back steps out, and other pages cross over.

const PRESS_PX = 5;
const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
// The browser holds the old page still until the new one is ready. Past this,
// let go and let the page arrive on its own.
const MAX_HOLD = 350;

const CLICKABLE = 'a, button, summary, [role="button"], [role="tab"]';

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function pressTarget(from: Element): HTMLElement | null {
  const link = from.closest(CLICKABLE);
  if (!link || link.matches(":disabled, [aria-disabled='true']")) return null;
  // A link that covers a whole tile presses the tile.
  const target = link.closest("[data-press]") ?? link;
  if (!(target instanceof HTMLElement)) return null;
  // Something positioned by an inline transform (the sketchbook pages) would
  // jump, and transforms do nothing to a link inside a line of text.
  if (target.style.transform || getComputedStyle(target).display === "inline") return null;
  return target;
}

// Red-brown x, green y, blue z: the colours of the landing world's probe.
function mark(x: number, y: number) {
  const el = document.createElement("div");
  el.className = "click-mark";
  el.setAttribute("aria-hidden", "true");
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.append(...["x", "y", "z"].map((axis) => {
    const line = document.createElement("i");
    line.dataset.axis = axis;
    return line;
  }));
  document.body.append(el);
  el.lastElementChild!.addEventListener("animationend", () => el.remove());
  // In case the animation never runs, such as in a background tab.
  setTimeout(() => el.remove(), 1000);
}

// The page a plain click on this link opens in this tab, if it is one of ours.
function destination(e: MouseEvent, link: HTMLAnchorElement): URL | null {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || url.pathname === location.pathname) return null;
  // Files, API routes, and /lab (which redirects to its own site) are not pages here.
  if (/\.[a-z0-9]+$/i.test(url.pathname) || /^\/(api|lab)(\/|$)/.test(url.pathname)) return null;
  return url;
}

export default function MotionLayer() {
  const router = useRouter();
  const pathname = usePathname();
  const arrived = useRef<(() => void) | null>(null);

  // The new page is in the document: let the browser take its picture.
  useLayoutEffect(() => {
    arrived.current?.();
    arrived.current = null;
  }, [pathname]);

  useEffect(() => {
    let pressed: { el: HTMLElement; anim: Animation } | null = null;

    const release = () => {
      if (!pressed) return;
      const { el, anim } = pressed;
      pressed = null;
      const now = getComputedStyle(el).scale;
      anim.cancel();
      el.animate([{ scale: now === "none" ? "1" : now }, {}], { duration: 320, easing: EASE_OUT });
    };

    const onDown = (e: PointerEvent) => {
      release();
      if (e.button !== 0 || !(e.target instanceof Element) || calm()) return;
      const el = pressTarget(e.target);
      if (!el) return;
      const depth = Math.max(0.92, 1 - PRESS_PX / Math.max(el.offsetWidth, el.offsetHeight, 1));
      pressed = { el, anim: el.animate({ scale: String(depth) }, { duration: 110, easing: "ease-out", fill: "forwards" }) };
    };

    const travel = (e: MouseEvent, link: HTMLAnchorElement) => {
      const url = destination(e, link);
      if (!url || !document.startViewTransition) return;
      // Next's Link leaves a prevented click alone, so this is the only navigation.
      e.preventDefault();
      const root = document.documentElement;
      const kind = location.pathname === "/" ? "in" : url.pathname === "/" ? "out" : "across";
      root.dataset.travel = kind;
      // Tells Next to start the new page at its top at once, not scroll up to it.
      root.dataset.scrollBehavior = "smooth";
      if (kind === "in") {
        const r = link.getBoundingClientRect();
        root.style.setProperty("--travel-x", `${r.left + r.width / 2}px`);
        root.style.setProperty("--travel-y", `${r.top + r.height / 2}px`);
      }
      let late: ReturnType<typeof setTimeout>;
      const transition = document.startViewTransition(() => {
        router.push(url.pathname + url.search + url.hash);
        return new Promise<void>((done) => {
          arrived.current = () => {
            // Next leaves a short page scrolled under the header if you came from
            // further down a long one. The picture should be of its top.
            if (!url.hash) window.scrollTo({ top: 0, behavior: "instant" });
            done();
          };
          late = setTimeout(() => { transition.skipTransition(); done(); }, MAX_HOLD);
        });
      });
      // Skipping rejects `ready`; the page still arrives, so there is nothing to report.
      transition.ready.catch(() => {});
      transition.updateCallbackDone.finally(() => clearTimeout(late)).catch(() => {});
      transition.finished.finally(() => {
        // Unless another trip has already started.
        if (root.dataset.travel !== kind) return;
        delete root.dataset.travel;
        delete root.dataset.scrollBehavior;
      }).catch(() => {});
    };

    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || calm()) return;
      const hit = e.target.closest(CLICKABLE);
      if (!hit) return;
      // detail is 0 for a click made with the keyboard, which has no point to mark.
      if (e.detail > 0 && !hit.closest("[data-birds]")) mark(e.clientX, e.clientY);
      if (hit instanceof HTMLAnchorElement && !e.defaultPrevented) travel(e, hit);
    };

    const opts = { capture: true, passive: true };
    document.addEventListener("pointerdown", onDown, opts);
    document.addEventListener("pointerup", release, opts);
    document.addEventListener("pointercancel", release, opts);
    window.addEventListener("blur", release);
    // Before React's handlers, which would otherwise start the navigation.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, opts);
      document.removeEventListener("pointerup", release, opts);
      document.removeEventListener("pointercancel", release, opts);
      window.removeEventListener("blur", release);
      document.removeEventListener("click", onClick, true);
      release();
    };
  }, [router]);

  return null;
}
