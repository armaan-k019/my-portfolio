"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { demos, type DemoConfig } from "@/lib/demos";
import NodeField from "@/components/NodeField";
import { demoCards, type DemoCard } from "../../../content/demos";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0 },
};

// ─── Password section ────────────────────────────────────────────────────────

// The private company demos are gated server side (src/proxy.ts). The card
// list comes from /api/demos/unlock only after a code is accepted. Each demo's
// code is its company's name; DEMOS_PASSWORD, if set, opens all of them.
async function unlockWith(password: string): Promise<{ cards: DemoCard[]; opened: string | null } | null> {
  try {
    const res = await fetch("/api/demos/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) return null;
    const data: { cards?: DemoCard[]; opened?: string | null } = await res.json();
    return { cards: data.cards ?? [], opened: data.opened ?? null };
  } catch {
    return null;
  }
}

function PrivateSection({
  lockedSlug,
  onUnlocked,
}: {
  lockedSlug: string | null;
  onUnlocked: (cards: DemoCard[]) => void;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const [shaking, setShake] = useState(false);
  const [checking, setChecking] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim();
    const normalized = trimmed.toLowerCase();

    if (normalized === "mayodental" || normalized === "mayodentalkeer") {
      sessionStorage.setItem("demo_access", "mayo dental keer");
      router.push("/demos/mayo-dental");
      return;
    }

    const config: DemoConfig | undefined = demos[trimmed] ?? demos[normalized];
    if (config?.url) {
      sessionStorage.setItem("demo_access", trimmed);
      router.push(config.url);
      return;
    }

    setChecking(true);
    const result = await unlockWith(trimmed);
    setChecking(false);
    if (result) {
      setCode("");
      onUnlocked(result.cards);
      const target = result.opened ?? (lockedSlug && result.cards.some((c) => c.slug === lockedSlug) ? lockedSlug : null);
      if (target) router.push(`/demos/${target}`);
      return;
    }

    setError(true);
    setShake(true);
    setTimeout(() => setShake(false), 500);
  }

  return (
    <div className="mt-16 pt-10 border-t border-tan/30">
      {lockedSlug && (
        <p className="text-xs text-brown-light mb-3">That demo is password protected. Enter its access code to open it.</p>
      )}
      <p className="text-xs font-medium text-brown-light mb-4">Have an access code?</p>
      <form onSubmit={handleSubmit} className={`flex gap-2 max-w-xs ${shaking ? "animate-[shake_0.4s_ease]" : ""}`}>
        <input
          type="password"
          value={code}
          onChange={(e) => { setCode(e.target.value); setError(false); }}
          placeholder="Enter access code"
          className={`flex-1 px-3 py-2 text-sm rounded-lg border bg-white text-brown placeholder:text-brown-light/40 transition-colors ${
            error ? "border-red-300 focus:border-red-400" : "border-tan/50 focus:border-terracotta"
          }`}
        />
        <button
          type="submit"
          disabled={code.trim().length === 0 || checking}
          className="px-4 py-2 rounded-lg bg-terracotta text-white text-sm font-medium hover:bg-terracotta-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Go
        </button>
      </form>
      {error && <p className="mt-1.5 text-xs text-red-500">Invalid access code.</p>}

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
      `}</style>
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

function DemoGrid({ cards }: { cards: DemoCard[] }) {
  return (
    <div className="grid md:grid-cols-3 gap-4">
      <AnimatePresence mode="popLayout">
        {cards.map((demo, i) => (
          <motion.div
            key={demo.slug}
            layout
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-80px" }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.6, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
          >
            <Link href={demo.url} className="group block h-full">
              <div
                className={`card card-hover p-5 h-full overflow-hidden ${
                  demo.slug === "rho" ? "ring-1 ring-terracotta/45" : ""
                }`}
              >
                <h3 className="font-display text-lg font-semibold text-ink mb-1">{demo.company}</h3>
                <p className="text-[13px] text-brown-light leading-relaxed">{demo.headline}</p>
                {demo.slug === "rho" && <p className="meta mt-3">This Demo Worked!</p>}
              </div>
            </Link>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export default function DemosPage() {
  const [privateCards, setPrivateCards] = useState<DemoCard[]>([]);
  const [lockedSlug, setLockedSlug] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/demos/unlock")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { cards?: DemoCard[] } | null) => {
        if (cancelled) return;
        if (data?.cards) setPrivateCards(data.cards);
        else setLockedSlug(new URLSearchParams(window.location.search).get("locked"));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative min-h-screen">
      <NodeField />
      <div className="relative max-w-4xl mx-auto px-6 py-16">
        <h1 className="font-display display-lg font-semibold text-ink mb-4">Demos</h1>
        <p className="text-sm text-brown-light leading-relaxed max-w-xl mb-2">
          Company-specific projects, each built around one problem I wanted to dig into.
        </p>
        <div className="tick-rule mb-10 mt-6" />

        <DemoGrid cards={demoCards} />

        {privateCards.length > 0 && (
          <div className="mt-14">
            <p className="eyebrow mb-4">Private demos</p>
            <DemoGrid cards={privateCards} />
          </div>
        )}

        <PrivateSection lockedSlug={lockedSlug} onUnlocked={setPrivateCards} />

        <p className="mt-8 text-xs text-brown-light/50">
          Additional demos available on{" "}
          <a
            href="https://github.com/armaan-k019"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-brown-light transition-colors"
          >
            GitHub &rarr;
          </a>
        </p>
      </div>
    </div>
  );
}
