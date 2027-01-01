import { test, expect } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fake, fakeOn, fakeOff } from "./fake-model"; // first, before the routes
import { AI_LIMITS, OFFLINE_SHARE, visitorFrom, type AIRoute } from "../../src/lib/ai-limits";
import { setClientForTests } from "../../src/lib/datum/memory";
import { POST as acousticSummary } from "../../src/app/api/acoustic-summary/route";
import { POST as finePrint } from "../../src/app/api/fine-print/route";
import { POST as generateStructure } from "../../src/app/api/generate-structure/route";
import { POST as guide } from "../../src/app/api/guide/route";
import { POST as parseShape } from "../../src/app/api/parse-shape/route";
import { POST as yieldRoute } from "../../src/app/api/yield/route";

// The real route handlers, with fetch and the database replaced: no request
// leaves the process, and every call the model would have had is counted.

const routes: Record<AIRoute, (request: Request) => Promise<Response>> = {
  guide, "acoustic-summary": acousticSummary, "parse-shape": parseShape, "generate-structure": generateStructure, yield: yieldRoute, "fine-print": finePrint,
};

const metrics = { volume: 240, surfaceArea: 250, rt60: 1.2, earlyReflections: 4, octaveBandRT60: { hz125: 1, hz250: 1, hz500: 1, hz1000: 1, hz2000: 1, hz4000: 1 } };
const VALID: Record<AIRoute, { body: Record<string, unknown>; reply: string }> = {
  guide: { body: { question: "What is Datum?", path: "/home", history: [] }, reply: '{"lines":[{"who":"thought","text":"A site tool."}],"links":[],"go":null}' },
  "acoustic-summary": { body: { metrics, shapeDescription: "A room", surfaceGroups: [{ label: "Floor", faceIndices: [0, 1], material: "concrete" }] }, reply: "## Reverberation" },
  "parse-shape": { body: { description: "A 10 by 8 m room" }, reply: '{"archetype":"orthogonal","dimensions":{"length":10,"width":8,"height":3}}' },
  "generate-structure": { body: { name: "Castle" }, reply: '{"name":"Castle","components":[]}' },
  yield: { body: { base64: "iVBORw0KGgo=", mediaType: "image/png" }, reply: '{"holdings":[{"ticker":"AAPL","shares":1}]}' },
  "fine-print": { body: { content: "Rule one.", context: "I am a tenant" }, reply: '{"loopholes":[]}' },
};
const NAMES = Object.keys(VALID) as AIRoute[];

const send = (route: AIRoute, body: unknown, ip = "203.0.113.7") =>
  routes[route](new Request(`https://site.test/api/${route}`, { method: "POST", headers: { "x-forwarded-for": ip }, body: typeof body === "string" ? body : JSON.stringify(body) }));

/** A shared table like the real one, which outlives any one server. */
function table(rows = new Map<string, number>(), fail = false) {
  return {
    rpc: async (_name: string, { p_ip_hash, p_day }: { p_ip_hash: string; p_day: string }) => {
      if (fail) return { data: null, error: { message: "down" } };
      const key = `${p_ip_hash}|${p_day}`, n = (rows.get(key) ?? 0) + 1;
      rows.set(key, n);
      return { data: n, error: null };
    },
  } as unknown as SupabaseClient;
}

fakeOff();
test.beforeAll(fakeOn);
test.afterAll(() => { fakeOff(); setClientForTests(null); });
test.beforeEach(() => { fake.asked = fake.counted = 0; fake.tokens = 1000; setClientForTests(table()); });

for (const route of NAMES) {
  const { visitor, site } = AI_LIMITS[route];

  test(`${route}: a visitor gets ${visitor} a day, and the next is refused before the model`, async () => {
    fake.reply = VALID[route].reply;
    for (let i = 0; i < visitor; i++) expect((await send(route, VALID[route].body)).status).toBe(200);
    const over = await send(route, VALID[route].body);
    expect(over.status).toBe(429);
    expect(Number(over.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await over.json()).error).toContain("today's limit");
    expect(fake.asked).toBe(visitor);
    // Someone else is not affected.
    expect((await send(route, VALID[route].body, "198.51.100.1")).status).toBe(200);
  });

  test(`${route}: everyone together gets ${site} a day, across servers`, async () => {
    fake.reply = VALID[route].reply;
    const rows = new Map<string, number>();
    for (let i = 0; i <= site; i++) {
      if (i % 20 === 0) setClientForTests(table(rows)); // another server, or a restart
      expect((await send(route, VALID[route].body, `10.0.${i >> 8}.${i & 255}`)).status).toBe(i < site ? 200 : 429);
    }
    expect(fake.asked).toBe(site);
  });

  test(`${route}: input it does not accept costs nothing`, async () => {
    for (const bad of ["not json", "null", "[]", "{}"]) expect((await send(route, bad)).status).toBe(400);
    expect((await send(route, { ...VALID[route].body, extra: "x".repeat(4_400_001) })).status).toBe(413);
    expect(fake.asked + fake.counted).toBe(0);
  });
}

test("text over its limit is refused, and text at it is not", async () => {
  const cases: [AIRoute, (n: number) => Record<string, unknown>, number][] = [
    ["guide", (n) => ({ question: "x".repeat(n) }), 500],
    ["parse-shape", (n) => ({ description: "x".repeat(n) }), 2000],
    ["generate-structure", (n) => ({ name: "x".repeat(n) }), 2000],
    ["acoustic-summary", (n) => ({ ...VALID["acoustic-summary"].body, shapeDescription: "x".repeat(n) }), 1000],
    ["fine-print", (n) => ({ content: "Rule.", context: "x".repeat(n) }), 2000],
  ];
  for (const [route, body, max] of cases) {
    fake.reply = VALID[route].reply;
    fake.asked = 0;
    expect((await send(route, body(max + 1))).status).toBe(400);
    expect(fake.asked).toBe(0);
    expect((await send(route, body(max))).status).toBe(200);
  }
});

test("lists and types are checked before anything is spent", async () => {
  const group = { label: "Floor", material: "concrete" }, holding = { ticker: "AAPL", shares: 1 };
  const sound = VALID["acoustic-summary"].body;
  for (const [route, body] of [
    ["acoustic-summary", { ...sound, surfaceGroups: Array(51).fill(group) }],
    ["acoustic-summary", { ...sound, surfaceGroups: [{ ...group, material: "x".repeat(9999) }] }],
    ["acoustic-summary", { ...sound, metrics: { ...metrics, earlyReflections: "x".repeat(9999) } }],
    ["yield", { holdings: Array(51).fill(holding) }],
    ["yield", { holdings: [{ ticker: 5, shares: 1 }] }],
    ["yield", { base64: "AAAA", mediaType: "application/pdf" }],
  ] as [AIRoute, unknown][]) expect((await send(route, body)).status).toBe(400);
  expect(fake.asked).toBe(0);
});

test("fine-print: a document that is too long to read is counted, not analyzed", async () => {
  fake.reply = VALID["fine-print"].reply;
  fake.tokens = 80_001;
  expect((await send("fine-print", { base64: "JVBERi0=" })).status).toBe(413);
  expect([fake.counted, fake.asked]).toEqual([1, 0]);
  fake.tokens = 80_000;
  expect((await send("fine-print", { base64: "JVBERi0=" })).status).toBe(200);
});

test("with the shared table down, a server answers a share of the day and then stops", async () => {
  fake.reply = VALID["fine-print"].reply;
  setClientForTests(table(new Map(), true));
  const share = Math.ceil(AI_LIMITS["fine-print"].site * OFFLINE_SHARE);
  for (let i = 0; i <= share; i++) expect((await send("fine-print", VALID["fine-print"].body, `192.0.2.${i}`)).status).toBe(i < share ? 200 : 429);
  expect(fake.asked).toBe(share);
});

test("guide: a refusal still reaches the other sites that carry it", async () => {
  fake.reply = VALID.guide.reply;
  const ask = () => routes.guide(new Request("https://site.test/api/guide", { method: "POST", headers: { origin: "https://lab.armaankazi.com", "x-forwarded-for": "203.0.113.99" }, body: JSON.stringify(VALID.guide.body) }));
  for (let i = 0; i < AI_LIMITS.guide.visitor; i++) await ask();
  const over = await ask();
  expect(over.status).toBe(429);
  expect(over.headers.get("access-control-allow-origin")).toBe("https://lab.armaankazi.com");
});

test("one IPv6 network is one visitor", () => {
  expect(visitorFrom("2001:db8:1:2:aaaa::1")).toBe(visitorFrom("2001:0DB8:0001:0002:ffff:1:2:3, 10.0.0.1"));
  expect(visitorFrom("2001:db8:1:3::1")).not.toBe(visitorFrom("2001:db8:1:2::1"));
  expect(visitorFrom("2001:db8::1")).toBe("2001:db8:0:0");
  expect(visitorFrom("::1")).toBe("0:0:0:0");
  expect(visitorFrom("203.0.113.7")).toBe("203.0.113.7");
  expect(visitorFrom(null)).toBe("unknown");
});
