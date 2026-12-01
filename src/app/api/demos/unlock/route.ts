import { NextResponse, type NextRequest } from "next/server";
import { privateDemoCards } from "../../../../../content/private-demos";
import { DEMO_GATE_MAX_AGE, unlockForGuess, unlockedSlugs, type GatedSlug } from "@/lib/demo-gate";

export const maxDuration = 15;

function cardsFor(slugs: GatedSlug[]) {
  return privateDemoCards.filter((c) => (slugs as string[]).includes(c.slug));
}

// GET: the private demo cards this visitor has already unlocked.
export async function GET(request: NextRequest) {
  const slugs = await unlockedSlugs(request.cookies);
  return NextResponse.json({ cards: cardsFor(slugs) }, { status: slugs.length ? 200 : 401 });
}

// POST { password }: a company's name unlocks that company's demo; the
// master DEMOS_PASSWORD unlocks all. Returns every card now unlocked and,
// for a company code, the slug it opened.
export async function POST(request: NextRequest) {
  let guess = "";
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && "password" in body && typeof body.password === "string") {
      guess = body.password.slice(0, 200);
    }
  } catch {
    // fall through with an empty guess
  }

  const result = guess ? await unlockForGuess(guess) : null;
  if (!result) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const already = await unlockedSlugs(request.cookies);
  const slugs = result.kind === "master" ? privateDemoCards.map((c) => c.slug as GatedSlug) : [...new Set([...already, result.slug])];
  const response = NextResponse.json({
    ok: true,
    opened: result.kind === "company" ? result.slug : null,
    cards: cardsFor(slugs),
  });
  response.cookies.set(result.cookie, result.value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEMO_GATE_MAX_AGE,
  });
  return response;
}
