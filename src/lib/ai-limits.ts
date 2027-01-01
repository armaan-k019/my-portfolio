// What a public route that calls Claude is allowed to spend: how many calls one
// visitor and the whole site get in a UTC day, and how much a request may send.
// The counts share Datum's rate_limits table and its atomic rate_limit_hit
// function (supabase/migrations/0001), so every server instance sees one total.

import { isIPv6 } from "node:net";
import { clientIpFrom, hashIp, withMemory } from "./datum/memory";

/** Calls a day: for one visitor, and for everyone together. */
export const AI_LIMITS = {
  guide: { visitor: 30, site: 150 },
  "acoustic-summary": { visitor: 15, site: 75 },
  "parse-shape": { visitor: 20, site: 100 },
  "generate-structure": { visitor: 10, site: 50 },
  yield: { visitor: 12, site: 60 },
  "fine-print": { visitor: 5, site: 20 },
} as const;
export type AIRoute = keyof typeof AI_LIMITS;

/**
 * While the shared table cannot be reached each instance counts for itself, so
 * it gets this share of the day's total: the site keeps working, on less.
 */
export const OFFLINE_SHARE = 0.25;

/** Vercel refuses a body over 4.5 MB itself. Under that, this answers politely. */
export const MAX_UPLOAD_CHARS = 4_400_000;

const VISITORS_KEPT = 5000;
const local = { day: "", visitors: new Map<string, number>(), site: new Map<string, number>() };

/** One more call on a key today, or undefined when the table cannot say. */
function countShared(key: string, day: string): Promise<number | undefined> {
  return withMemory(
    async (db) => {
      const { data, error } = await db.rpc("rate_limit_hit", { p_ip_hash: hashIp(key), p_day: day });
      // The first call of a day is 1. Anything lower is a failure, not a zero.
      if (error || typeof data !== "number" || data < 1) throw new Error("rate_limits increment failed");
      return data;
    },
    { retry: false }, // a repeated increment could charge twice
  );
}

function countLocal(counts: Map<string, number>, key: string): number {
  const n = (counts.get(key) ?? 0) + 1;
  counts.set(key, n);
  return n;
}

/**
 * Who is asking. One home or phone holds a whole IPv6 /64, so the address is
 * cut to that; an IPv4 address is used as it is.
 */
export function visitorFrom(header: string | null): string {
  const ip = clientIpFrom(header);
  if (!isIPv6(ip) || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [], right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}

/**
 * Counts this call, and answers with the refusal to send when it is over a
 * limit, or null to go ahead. Call it after checking the input and before
 * calling the model.
 */
export async function overLimit(route: AIRoute, request: Request, headers: Record<string, string> = {}): Promise<Response | null> {
  const now = new Date(), day = now.toISOString().slice(0, 10);
  if (local.day !== day) {
    local.day = day;
    local.visitors.clear();
    local.site.clear();
  }
  const limit = AI_LIMITS[route];
  const refuse = (error: string) => {
    const midnight = new Date(now).setUTCHours(24, 0, 0, 0);
    return Response.json({ error }, { status: 429, headers: { ...headers, "Retry-After": String(Math.ceil((midnight - now.getTime()) / 1000)) } });
  };

  // The visitor first, so that someone past their own limit stops using up the site's.
  const visitorKey = `ai:${route}:visitor:${visitorFrom(request.headers.get("x-forwarded-for"))}`;
  let visitor = await countShared(visitorKey, day);
  if (visitor === undefined) {
    if (local.visitors.size >= VISITORS_KEPT) local.visitors.clear();
    visitor = countLocal(local.visitors, hashIp(visitorKey));
  }
  if (visitor > limit.visitor) return refuse("You have reached today's limit for this. It starts over at midnight UTC.");

  const site = await countShared(`ai:${route}:site`, day);
  const over = site === undefined ? countLocal(local.site, route) > Math.ceil(limit.site * OFFLINE_SHARE) : site > limit.site;
  return over ? refuse("This has been used a lot today and is resting. It starts over at midnight UTC.") : null;
}

/** The request's JSON object, or the refusal to send when it is too big or not one. */
export async function readObject(request: Request, maxChars: number, headers: Record<string, string> = {}): Promise<Record<string, unknown> | Response> {
  const tooBig = () => Response.json({ error: "That is too large to send. Please try something smaller." }, { status: 413, headers });
  if (Number(request.headers.get("content-length")) > maxChars * 4) return tooBig(); // at most 4 bytes a character
  const text = await request.text();
  if (text.length > maxChars) return tooBig();
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === "object" && body !== null && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {}
  return Response.json({ error: "The request must be a JSON object." }, { status: 400, headers });
}
