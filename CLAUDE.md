# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev      # next dev --webpack (not Turbopack)
npm run build    # next build
npm run start    # serve the production build
npm run lint     # eslint (flat config, eslint.config.mjs)
npx tsc --noEmit # typecheck. There is no npm script for this; run it directly.
npm run test:unit # Datum unit tests (Playwright, no browser or server)
npm run e2e      # Datum browser tests; see e2e/README.md first
```

"Verified" means `npx tsc --noEmit` is clean and `npm run build` succeeds, plus `npm run test:unit` when Datum code changed. If `tsc` reports errors only inside `.next/`, delete that directory and rerun before trusting the output; it is a generated cache and goes stale after routes are added or removed.

Local setup: `cp .env.example .env.local`, fill the keys, `npm run dev`.

## Architecture

Next.js 16 App Router, React 19, TypeScript, Tailwind v4, deployed on Vercel. See `AGENTS.md`: this Next.js version departs from older conventions, so read `node_modules/next/dist/docs/` before writing framework code.

Three content systems feed the site, and knowing which one owns a page saves a lot of searching:

1. **`content/*.ts`** holds hand written TypeScript data modules (`projects.ts`, `work.ts`, `photos.ts`, `sites.ts`, `storybook.ts`). `content/projects.ts` is the registry that drives the projects index and the `/projects/[slug]` fallback renderer. A project appears on the site only if it has an entry here. It currently lists five: Archipedia, TidePool, Datum, Options vs. Polymarket, and Acoustic Form.
2. **`content/blog/*.mdx` and `content/research/*.mdx`** are frontmatter driven MDX, read at build time through `src/lib/mdx.ts` (`gray-matter` plus `next-mdx-remote`). Adding a file is enough. There is no index to update.
3. **`src/app/projects/<slug>/page.tsx`** are bespoke project pages that override the generic `[slug]` renderer. `fine-print` and `yield` are examples: routable, but absent from `content/projects.ts`, so unlisted on the projects index.

### API routes

All AI calls go server side through `src/app/api/`. Routes use the `@anthropic-ai/sdk` directly and each exports `maxDuration` at the top of the file (15, 30, or 60) because these are long running Vercel functions. Every route currently on `claude-sonnet-4-6`; match that when adding one.

Prompts and their JSON response contracts are inline in the route files. Several routes parse model output as JSON, so changing a prompt means checking the parser directly below it.

### Styling

Tailwind v4 with an `@theme inline` block at the top of `src/app/globals.css`. Design tokens and shared primitives live there, not in a config file. The aesthetic is elevated architectural: Fraunces as the display serif (`.font-display`, `.display-xl/lg/md`), IBM Plex Mono as the metadata layer (`.eyebrow`, `.meta`, `.coord`, `.nav-label`), Inter for body. The Website section is Inter throughout: `PlainType.tsx` marks its pages and the "Plain type" block in `globals.css` sets the label sizes and spacing for a sans, so use those classes rather than one off sizes and tracking. Reuse the existing primitives (`.card`, `.eyebrow`, `.rule`, `.hairline`, `.tick-rule`, `.prose`) rather than inventing new one off classes.

`src/app/layout.tsx` wraps every page in `Navbar`, `Footer`, `PlainType`, and `BirdGuide`. Changes there affect every route.

### Motion

One system for the whole site, in the "Motion" block of `globals.css` plus `src/components/MotionLayer.tsx` (press, click mark, page transitions). Use its classes on new pages: `.reveal` (with `--i` to stagger neighbours), `.rule`/`.tick-rule`, `.shot` around a photo, `.row-title` in a hoverable row, `data-press` on a tile covered by a link. Never start content hidden from JavaScript.

### Heavy client dependencies

The repo carries Three.js, Leaflet, rhino3dm, and web-ifc for individual pages. `next.config.ts` enables async WebAssembly and disables `fs`/`path` fallbacks client side. Import these libraries dynamically inside the page that needs them. Do not hoist them into shared code.

## Environment variables

The full list, with what each one does, is in `.env.example`. The two most routes need:

| Variable | Used by |
|---|---|
| `ANTHROPIC_API_KEY` | Every AI backed route. |
| `RESEND_API_KEY` | Contact and feedback form. |

## Working preferences

**No em dashes anywhere.** Not in code, comments, prose, commit messages, PR descriptions, or generated content. Use periods, commas, colons, or parentheses.

**File path scoping is expected.** Restrict changes to the paths named in the request. No "while I am here" edits to files outside the stated scope.

**Per step commits with per step verification.** A multi part task produces multiple commits, not one. After each commit, confirm only the expected files changed:

```bash
git diff --name-only main
```

**Verify after each change.** `npx tsc --noEmit` clean and `npm run build` succeeding before any work is called done.

**Anti fabrication.** Never invent code, stack claims, screenshots, or feature descriptions that do not reflect what is actually in the repo. Descriptions of projects must match the code. If unsure, ask instead of guessing. This applies with extra force to data sets: every entry gets verified individually against a real source, never generated in bulk from memory.

**Stop and ask tripwires.** Stop and ask before proceeding if a change would touch more than 15 to 20 files outside its stated scope, delete tracked content, or alter `src/app/layout.tsx` or `src/app/globals.css` as a side effect of unrelated work.

**Local and remote drift.** Before trusting `git log main` or the working tree as "current state," run `git fetch origin` and compare `main` to `origin/main`. This repo has previously diverged: a local commit sat unpushed while two PRs merged upstream, so the working tree and `git log` both reflected a stale state for several days.

## Skill routing

| Task | Use |
|---|---|
| Delete orphan API routes, dead code, stale files | `/simplify` |
| Delete unused env vars, or determine whether they are used | `/simplify` with explicit scope |
| Audit env vars without deleting | Read only prompt, no skill needed |
| Add a new env var or change config | `/update-config` |
| Security audit of routes and secrets | `/security-review` |
| Review a PR before merging | `/code-review` |
| Regenerate this file | `/init` |
| Create a skill for a repeated workflow | `/skill-creator` |

## Known repo debris

- `src/lib/` contains modules whose consumers may no longer exist. Confirm usage with a grep before assuming a file is live.
- Several bespoke project pages under `src/app/projects/` (`fine-print`, `yield`) have no entry in `content/projects.ts`, so they are unlisted but still routable. This may be intentional; confirm before adding one to the index.
