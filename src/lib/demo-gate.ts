// Server-side password gate for the private company demos. The password is
// the DEMOS_PASSWORD environment variable. Without it set, the gated demos
// stay locked for everyone (the gate fails closed).
//
// The unlock cookie holds a SHA-256 digest of the password, never the
// password itself. Changing DEMOS_PASSWORD signs every visitor out.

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

export const DEMO_GATE_COOKIE = "demo_gate";
export const DEMO_GATE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export function gatedSlugFor(pathname: string): string | null {
  const match = pathname.match(/^\/(?:api\/)?demos\/([^/]+)/);
  if (!match) return null;
  const slug = match[1];
  return (GATED_DEMO_SLUGS as readonly string[]).includes(slug) ? slug : null;
}

async function digest(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(`demo-gate:v1:${value}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function configuredPassword(): string | null {
  const value = process.env.DEMOS_PASSWORD?.trim();
  return value ? value : null;
}

/** Cookie value for a correct password, or null if the guess is wrong or no password is set. */
export async function tokenForGuess(guess: string): Promise<string | null> {
  const password = configuredPassword();
  if (!password) return null;
  const [expected, given] = await Promise.all([digest(password), digest(guess.trim())]);
  return sameString(expected, given) ? expected : null;
}

/** True when the cookie value matches the current password. */
export async function isUnlocked(cookieValue: string | undefined): Promise<boolean> {
  const password = configuredPassword();
  if (!password || !cookieValue) return false;
  return sameString(await digest(password), cookieValue);
}
