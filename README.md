# Sapiens Square — homepage (Next.js)

The Sapiens. homepage rebuilt with Next.js (App Router), TypeScript (strict), Tailwind CSS, Three.js, Lenis + GSAP ScrollTrigger and Motion, plus a voice order agent built on the Claude API.

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Without an API key the agent runs in demo mode.

### Live agent

```bash
cp .env.local.example .env.local
```

Put your Claude API key in `.env.local` as `ANTHROPIC_API_KEY=...` (create one at platform.claude.com › Settings › API keys), then restart `npm run dev`. The badge under the mic switches from "Demo mode" to "Live agent".

### Builds

| Command | Output |
|---|---|
| `npm run build` then `npm start` | Full app with `/api/agent` (what you deploy to Vercel) |
| `npm run build:static` | Static export in `out/` with demo-mode agent, relative paths, works from any folder or sub-path |
| `npm run lint`, `npm run typecheck` | ESLint, `tsc --noEmit` |

`build:static` sets `STATIC_EXPORT=1`: Next.js uses `output: "export"` and skips the files named `route.api.ts` (static exports can't host POST handlers), and `scripts/relative-export.mjs` rewrites the `/_next/` asset URLs to relative ones.

## Deploy to Vercel (full version)

1. Push this folder to a GitHub repository.
2. On vercel.com: Add New › Project › import the repository. Framework preset: Next.js; keep the default build command (`npm run build`). Do not set `STATIC_EXPORT`.
3. Settings › Environment Variables: add `ANTHROPIC_API_KEY`, and `ORDER_WEBHOOK_URL` (Vercel's disk is read-only, so the local `data/orders.json` store does not work there).
4. Deploy. The microphone needs HTTPS, which Vercel provides.

Or from a terminal: `npx vercel`, then `npx vercel env add ANTHROPIC_API_KEY`, then `npx vercel --prod`.

## Page and scroll story

1. **Hero** (`src/components/story/`): the original tray story. `scene.ts` is a TypeScript port of the original `src/main.js`; the `T` timeline, `computeLayout()` stations and every chapter are unchanged. The story section covers progress 0 → 0.8 (open, emerge, work, retract).
2. **Stacked card** → **Talk to Maya** (`src/components/agent/`): the hero stays pinned for one more screen and recedes (scales down, lifts, darkens) while the agent section slides up over it. As it slides, its parts fly in on their own timing: the kicker, then "Talk to Maya." word by word out of a mask, the voice orb (scales up, unblurs, unrotates) with the mic at its foot, and the conversation and order cards from the left and right. Copy is cut to one bold line and six words; the voice/new-order controls are icon buttons.
3. **Hand-off** (`src/components/transitions/Handoff.tsx`): the tray is uncovered and its four glass slabs fly into a deck of four **service cards** (portrait, with photos). Hover: the card lifts and leans towards the pointer, the photo zooms, a light follows the pointer, a one-line blurb appears and the arrow turns neon. Click: the **service sheet** (`src/components/ServiceDetail.tsx`) opens, its photo growing out of the card (FLIP) — what the service is, what you get, three example builds (each jumps to that card in the spiral and opens it), the guardrail, "Talk to Maya" and "Next". Escape or close shrinks it back into the card. Links work as `#service-<slug>`. Then a dark iris opens from the deck into the "What we build" title screen.
4. **Stacked card** → **the card spiral** (`src/components/build/`): the title screen stays pinned and recedes while the ice-blue card section slides up over it. Behind the cards, giant faded "WHAT / WE / BUILD" lettering fills the sides: the three lines rise into place as the section arrives, drift against each other as you travel, the letters ride a slow wave, and a stronger fill sweeps across with your progress. The 12 cards (each with a photo) sit on a WebGL helix ported from the inspiration (same shaders, rig, timings, easing) around a dotted globe with orbit rings. Cards no longer fade out at the front: they keep travelling along the helix past the camera and leave the screen, and only wrap round to the far end once out of view. Hover: the card lifts, leans towards the pointer, its shadow deepens, a glint sweeps across, and the cursor becomes a neon disc with an arrow. Click (or Enter): the card presses in, then flies with a slight roll into a slot beside its details, over a large soft version of its photo; previous/next and the arrow keys move between cards. Without WebGL it shows a grid of the same card art.
5. **Start band and footer**: the paper rises into the white section as a wave, then "Launch a project", then the footer.

Stacking (`src/components/transitions/StackFx.tsx`): the overlap is plain CSS (the covering section has a `-100svh` top margin, the one below has a sticky pin with one extra screen); StackFx writes the progress as CSS variables (`--s-hero`, `--e-hero`, `--s-build`, `--r-agent`, `--r-build`, `--bd`) and CSS turns them into scale, lift, shade and corner radius.

Parallax in the card section, slowest to fastest: the giant lettering (DOM), ice-blue haze and a fine dot grid (background shader), drifting dust in two depths, the globe and its rings, then the cards. Each layer takes its own share of the scroll, the pointer and the section's slide-in. The WebGL canvas is transparent so the DOM layers behind it show through.

Cards: `src/lib/builds.ts` holds the 12 cards (from the original product list: four kinds, three each). `cardArt.ts` draws each card on a canvas (three layouts as in the inspiration; an illustrated panel per kind instead of the inspiration's photos).

Palette (`:root` in `globals.css`): **navy** `#0a1f44` for text, buttons and accents (deep navy `#06142e` for dark screens, mid blue `#1f4fbf` on one card kind), **ice** `#eaf2fb` for backgrounds (ice blue `#d6e6f8`, white for cards), and **neon yellow** `#e4ff3a` only for small highlights: CTA arrow chips, live dots, the hovered-card cursor, the mic ring while listening, the globe's satellites. The header turns dark over the title screen and hides while a detail view is open.

Motion:
- Parallax: a dot-grid backdrop and haze inside the 3D scene drift slower than the tray (and are refracted by the glass); in the agent section the outlined name drifts behind, the conversation and order card ride slightly ahead. Elements with `data-speed` are scrubbed by GSAP ScrollTrigger.
- Reveals: hero letters rise out of a mask on load; agent heading lines rise and the avatar opens like an iris from the mic; the footer rule draws across.
- Cursor: light follows the pointer over the tray in the hero; deck and spiral cards lean towards the pointer; the camera and every spiral layer lean by different amounts; CTA buttons are magnetic.
- `prefers-reduced-motion`: native scrolling, no parallax, no scaling of stacked layers (only the shade), the bottom edge drawn still, the iris switches instead of growing, the spiral jumps instead of easing.

Unused files left from v1 (safe to delete): `src/components/Products.tsx` and the `cards` entry in `src/lib/media.ts`.

## Order agent

- **Browser**: speech to text with the Web Speech API (Chrome, Edge, Safari; not Firefox), live transcript, text input fallback, language buttons (from `business.languages`). Speech out with `speechSynthesis`; set `NEXT_PUBLIC_TTS_PROVIDER=api` and fill in `src/app/api/tts/route.api.ts` to use a hosted voice instead.
- **Server**: `src/app/api/agent/route.api.ts` calls Claude (`claude-opus-5-5`, effort `low` for short spoken replies, server-side refusal fallback on) with one tool, `create_order` (strict schema). The model sends the whole draft each time; the server prices it from the menu (never from the model) and returns what's still missing. The order card updates from that.
- **Confirm order** re-prices on the server and saves to `ORDER_WEBHOOK_URL` (JSON POST) and/or `data/orders.json` (`src/server/orders-store.ts`).
- **Demo mode** (no key, or the static preview): "Play demo" runs a scripted conversation (`src/lib/demo.ts`); typed messages go through a small offline matcher so the card still fills in.

**Edit the business here:** `src/lib/business.ts` — business name, menu and prices, currency, delivery fee and minimum, hours, delivery area, pickup address, languages, agent name and voice preferences. The current values are SAMPLE DATA.

## Assets

| File | Source |
|---|---|
| `src/fonts/archivo-latin-var.woff2`, `src/fonts/jetbrains-mono-latin-var.woff2` | From the original site (Archivo and JetBrains Mono, SIL Open Font License) |
| Fallback SVG tray (`src/components/story/fallbackSvg.ts`) | From the original `index.html` |
| Glass tray, panels, chips, robots | Real-time Three.js (`scene.ts`) |
| `public/media/photos/*.webp` | Photos from Unsplash (Unsplash License: free to use, no attribution required). Downloaded at 1400 px wide as WebP; listed below. |
| `public/media/*` (other) | Higgsfield generations — none yet. `src/lib/media.ts` lists the slots; every slot falls back to the real-time / CSS version while empty. |

Planned Higgsfield files (pending approval of the plan and credits): `robot-typist.glb`, `robot-carrier.glb`, `robot-supervisor.glb`, `hero-tray.webp`, `tray-open/frame-001…072.webp`, `avatar-portrait.webp`, `avatar-idle.mp4`, `avatar-listening.mp4`, `avatar-speaking.mp4`. Each will be listed here with its tool, model and prompt once generated. (The four product-card loops from the first plan are dropped: the cards use photos now.)

Photo sources (`https://images.unsplash.com/photo-<id>`):

- `kind-agents.webp` — `1677442136019-21780ecad995`
- `kind-ops.webp` — `1558494949-ef010cbdcc31`
- `kind-multi.webp` — `1552664730-d307ca884978`
- `kind-systems.webp` — `1544197150-b99a580bb7a8`
- `ticket-triage.webp` — `1486312338219-ce68d2c6f44d`
- `eval-suites.webp` — `1555066931-4365d14bab8c`
- `planner-reviewer.webp` — `1556761175-5973dc0f32e7`
- `crm-erp.webp` — `1460925895917-afdab827c52f`
- `invoice-match.webp` — `1554224155-6726b3ff858f`
- `run-logs.webp` — `1551288049-bebda4e38f71`
- `handoffs.webp` — `1521791136064-7986c2920216`
- `warehouse.webp` — `1586528116311-ad8dd3c8310d`
- `lead-research.webp` — `1451187580459-43490279c0fa`
- `approvals.webp` — `1450101499163-c8848c66ca85`
- `escalation.webp` — `1600880292203-757bb62b4baf`
- `team-chat.webp` — `1522071820081-009f0129c71c`

Client strip photos (`public/media/clients/*.webp`, Unsplash, 720 px wide WebP; the client names, results and quotes in `src/lib/clients.ts` are sample content):

- `grill.webp` — `1517248135467-4c7edcad34c4`
- `brunch.webp` — `1504754524776-8f4f37790ca0`
- `coffee.webp` — `1509042239860-f550ce710b93`
- `clinic.webp` — `1519494026892-80bbd2d6fd0d`
- `salon.webp` — `1560066984-138dadb4c035`
- `warehouse.webp` — `1586528116311-ad8dd3c8310d`
- `boutique.webp` — `1441986300917-64674bd600d8`
- `counter.webp` — `1556740738-b6a63e27c4df`
