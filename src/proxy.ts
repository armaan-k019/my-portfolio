import { NextResponse, type NextRequest } from "next/server";
import { gatedSlugFor, isUnlockedFor } from "@/lib/demo-gate";

// Blocks the private company demos (pages and their API routes) unless the
// visitor has unlocked that demo on /demos with its company's name (or the
// master DEMOS_PASSWORD). See src/lib/demo-gate.ts.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const slug = gatedSlugFor(pathname);
  if (!slug) return NextResponse.next();

  if (await isUnlockedFor(slug, request.cookies)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "This demo is password protected." }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/demos";
  url.search = "";
  url.searchParams.set("locked", slug);
  return NextResponse.redirect(url);
}

// Matchers must be literal. Keep in step with GATED_DEMO_SLUGS.
export const config = {
  matcher: [
    "/demos/(dlr|harmonic|thinking-machines|edison|physical-intelligence|goodfire|fireworks|dream-labs)",
    "/demos/(dlr|harmonic|thinking-machines|edison|physical-intelligence|goodfire|fireworks|dream-labs)/:path*",
    "/api/demos/(dlr|harmonic|thinking-machines|edison|physical-intelligence|goodfire|fireworks|dream-labs)/:path*",
  ],
};
