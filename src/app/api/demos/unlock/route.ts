import { NextResponse, type NextRequest } from "next/server";
import { privateDemoCards } from "../../../../../content/private-demos";
import { DEMO_GATE_COOKIE, DEMO_GATE_MAX_AGE, isUnlocked, tokenForGuess } from "@/lib/demo-gate";

export const maxDuration = 15;

// GET: the private demo cards if this visitor already unlocked them, else 401.
export async function GET(request: NextRequest) {
  if (await isUnlocked(request.cookies.get(DEMO_GATE_COOKIE)?.value)) {
    return NextResponse.json({ cards: privateDemoCards });
  }
  return NextResponse.json({ cards: [] }, { status: 401 });
}

// POST { password }: sets the unlock cookie and returns the cards when the
// password matches DEMOS_PASSWORD.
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

  const token = guess ? await tokenForGuess(guess) : null;
  if (!token) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true, cards: privateDemoCards });
  response.cookies.set(DEMO_GATE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEMO_GATE_MAX_AGE,
  });
  return response;
}
