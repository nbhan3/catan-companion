# Catan Companion

A live strategy co-pilot for a game of Catan: build the board, add players, and get a
live-updating, ranked list of best settlement spots plus turn-by-turn build, robber, and
trade advice. Feed it updates by clicking the board, using quick-entry controls, typing a
short free-text description, or uploading a photo of the physical board — Claude parses
the photo/text into structured state, but nothing is ever applied without your confirmation.

## Tech stack

- Next.js 16 (App Router), TypeScript (`strict`)
- Tailwind CSS v4, custom design tokens in [`tailwind.config.ts`](tailwind.config.ts)
- Zustand, persisted to `localStorage` (all game state lives on your device — no backend database)
- `@anthropic-ai/sdk` in two server routes for text and image parsing
- Vitest for the layout/optimizer math

## Local setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The hero page links to `/board`,
the main workspace.

Run the test suite (layout geometry + optimizer heuristics):

```bash
npm test
```

### Environment variable

Phase 3 features (free-text quick entry and photo-to-board parsing) call the Claude API
and require an API key:

```bash
# .env.local
ANTHROPIC_API_KEY=sk-ant-...
```

Without it, the rest of the app works fully — the board editor, recommendations, player
setup, turn log, and build/robber/trade advisors don't touch the network. The two API
routes (`/api/parse-event`, `/api/parse-board`) return a `501` with a clear message if the
key is missing, and the UI surfaces that message instead of failing silently.

## Deploying to Vercel

```bash
npm i -g vercel   # if you don't have it
vercel
```

Or connect the repo at [vercel.com/new](https://vercel.com/new). No project-specific
config is needed beyond setting `ANTHROPIC_API_KEY` in the project's Environment
Variables (Settings → Environment Variables) if you want Phase 3 parsing to work in
production.

## Project structure

```
app/
  page.tsx                 landing/hero
  board/page.tsx            main workspace (three-pane layout)
  api/parse-event/route.ts  free text -> TurnEvent via Claude
  api/parse-board/route.ts  image -> board state via Claude vision
components/                HexBoard, HexTile, RecommendationPanel, PlayerSetup,
                            TurnLog, QuickEntry, ImageUploadPanel, HeroHexField
lib/
  types.ts                  shared data model
  catanLayout.ts             axial-coordinate board generation, vertex/edge topology
  optimizer.ts               pip counting, spot scoring, build/robber/trade heuristics
  store.ts                   Zustand store (localStorage-persisted)
  claude.ts                  Anthropic SDK calls + structured-output schemas
```

## Decisions

A few product calls were ambiguous and I made a reasonable choice rather than stopping
to ask — noted here so they're easy to revisit:

- **Default board layout.** The 19-hex board's starting resource/number arrangement is a
  hand-picked layout (not the official Catan beginner's layout, which isn't specified
  anywhere in the brief) that matches the official counts (4 wood/wheat/sheep, 3
  brick/ore, 1 desert; tokens 2–12 minus 7 with the correct multiplicities) and has no two
  6/8 (or any two same-number) tiles adjacent. Since the whole board is user-editable,
  this only needs to be *a* good board, not an authentic replica — see
  `lib/catanLayout.ts`.
- **Port placement.** Ports are spaced evenly around the computed perimeter (4 generic
  3:1 + 5 resource-specific 2:1, correct counts) rather than matching the exact official
  port geometry, which isn't rigorously specified. See `generateStandardPorts` in
  `lib/catanLayout.ts`.
- **Spot-scoring weights.** `score = pips + resourceDiversity * 1.5 + portBonus` (generic
  port +1, specific port +2). These weights are tuned by feel, not simulation — see
  `lib/optimizer.ts`.
- **Trade advisor threshold.** Flags a resource as "surplus" at 4+ and a "deficit" at 0,
  and assumes a 4:1 bank trade unless the player has port access. Reasonable, not derived
  from an optimal-play model.
- **Free-text quick entry apply behavior.** On confirm, a parsed dice roll applies the
  real production (`applyDiceRoll`, which also credits players' resources); a parsed
  trade with all fields resolved adjusts the active player's resources; everything else
  (builds, robber notes, low-confidence parses) just logs the event — actually placing a
  building or road is done by clicking the board, which is unambiguous and immediately
  deducts the resource cost.
- **Board-click resource cost.** Clicking to place a settlement/road/city on the board
  deducts the standard resource cost from the active player's pool without blocking on
  affordability (resources floor at 0). This keeps the tool usable for reconstructing a
  real game's state after the fact, not just for forward play.
- **Model choice.** Both Claude calls use `claude-opus-4-8` for the best parsing/vision
  accuracy. If you're running this at high volume and want to cut cost, swap the `MODEL`
  constant in `lib/claude.ts` for `claude-haiku-4-5` — the structured-output schema and
  prompts don't need to change.

## Stretch goals (not built)

Noted in the brief as out of scope for now:

- Persistent storage beyond `localStorage` (Vercel KV / Postgres)
- Shareable session links
- PWA polish
- Real-time multiplayer sync
