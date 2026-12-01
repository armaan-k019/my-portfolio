// Server-side password gate for the private company demos.
//
// Each demo opens with its own company's name as the code (case, spaces and
// punctuation ignored): "harmonic" opens Harmonic, "thinking machines" opens
// Thinking Machines. A correct code unlocks only that company's demo.
// DEMOS_PASSWORD, if set, is a master code that opens all of them.
//
// Company names are guessable by design. This keeps the demos off the public
// site and out of casual browsing; it is not strong access control.

export const GATED_DEMO_SLUGS = [
  "dlr",
  "harmonic",
  "thinking-machines",
  "edison",
  "physical-intelligence",
  "goodfire",
  "fireworks",
  "dream-labs",
] as const;

export type GatedSlug = (typeof GATED_DEMO_SLUGS)[number];

// Accepted codes per demo, already normalized (lowercase letters and digits).
const COMPANY_CODES: Record<GatedSlug, string[]> = {
  dlr: ["dlr"],
  harmonic: ["harmonic"],
  "thinking-machines": ["thinkingmachines"],
  edison: ["edison", "edisonscientific"],
  "physical-intelligence": ["physicalintelligence"],
  goodfire: ["goodfire"],
  fireworks: ["fireworks", "fireworksai"],
  "dream-labs": ["dreamlabs"],
};

export const MASTER_COOKIE = "demo_gate";
export const DEMO_GATE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export function slugCookie(slug: GatedSlug): string {
  return `demo_gate_${slug}`;
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function gatedSlugFor(pathname: string): GatedSlug | null {
  const match = pathname.match(/^\/(?:api\/)?demos\/([^/]+)/);
  if (!match) return null;
  const slug = match[1];
  return (GATED_DEMO_SLUGS as readonly string[]).includes(slug) ? (slug as GatedSlug) : null;
}

async function digest(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(`demo-gate:v2:${value}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function masterPassword(): string | null {
  const value = process.env.DEMOS_PASSWORD?.trim();
  return value ? value : null;
}

function slugToken(slug: GatedSlug): Promise<string> {
  return digest(`slug:${slug}`);
}

function masterToken(password: string): Promise<string> {
  return digest(`master:${password}`);
}

export type UnlockResult =
  | { kind: "master"; cookie: string; value: string }
  | { kind: "company"; slug: GatedSlug; cookie: string; value: string };

/** What a guessed code unlocks, with the cookie to set, or null if nothing. */
export async function unlockForGuess(guess: string): Promise<UnlockResult | null> {
  const master = masterPassword();
  if (master && sameString(await masterToken(master), await masterToken(guess.trim()))) {
    return { kind: "master", cookie: MASTER_COOKIE, value: await masterToken(master) };
  }
  const code = normalize(guess);
  if (!code) return null;
  for (const slug of GATED_DEMO_SLUGS) {
    if (COMPANY_CODES[slug].includes(code)) {
      return { kind: "company", slug, cookie: slugCookie(slug), value: await slugToken(slug) };
    }
  }
  return null;
}

type CookieReader = { get(name: string): { value: string } | undefined };

async function hasMaster(cookies: CookieReader): Promise<boolean> {
  const master = masterPassword();
  const value = cookies.get(MASTER_COOKIE)?.value;
  if (!master || !value) return false;
  return sameString(await masterToken(master), value);
}

/** Demos this visitor has unlocked, in GATED_DEMO_SLUGS order. */
export async function unlockedSlugs(cookies: CookieReader): Promise<GatedSlug[]> {
  if (await hasMaster(cookies)) return [...GATED_DEMO_SLUGS];
  const open: GatedSlug[] = [];
  for (const slug of GATED_DEMO_SLUGS) {
    const value = cookies.get(slugCookie(slug))?.value;
    if (value && sameString(await slugToken(slug), value)) open.push(slug);
  }
  return open;
}

export async function isUnlockedFor(slug: GatedSlug, cookies: CookieReader): Promise<boolean> {
  return (await unlockedSlugs(cookies)).includes(slug);
}
