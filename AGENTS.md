# AGENTS.md

This file is the human-readable equivalent of the conversation summary and is
a useful reference for future agents. It should be kept concise and current.

## Project intent

Sports prediction app focused on consistent profitability through value identification using a Poisson + Dixon-Coles model and Kelly-criterion staking. The original ask included a 99% winning rate, which was treated as infeasible; the practical goal is calibrated probabilities plus value-bet detection.

## What is here

- `src/model.ts`: Multi-sport statistical prediction models:
  - Soccer: Bivariate Poisson + Dixon-Coles (1997) with non-negative tau adjustments and multi-market calculations (1X2, DC, Totals, BTTS, DNB, Clean Sheets, HT, exact scores).
  - Basketball (NBA): Possession pace and offensive/defensive rating differential evaluated via normal CDF for Spreads and Totals.
  - Ice Hockey (NHL): 60-min regulation Poisson coupled with overtime tiebreaker progression + Puck line (+/- 1.5) + Totals.
  - Tennis (ATP): Barnett-Clarke hierarchical Markov chain hold/break model for match winner, set betting (2-0, 2-1), and game totals.
- `src/fixtures.ts`: Local-first shelf benchmark fixture repository & TypeScript type declarations (`MatchData`, `TeamLineupInfo`, `MatchStatsInfo`). Covers England, Spain, Italy (Serie A and Serie B), Germany (Bundesliga and 2. Bundesliga), the USA, Australia (A-League Men), Japan (J1 League), South Korea (K League 1), Saudi Arabia, Asia (AFC Champions League Elite), plus the NBA, NHL, and ATP.
- `src/liveIngestion.ts`: Live External Feeds & Ingestion Pipeline:
  - Connectors for Football-Data.org, API-Football / RapidAPI, TheSportsDB, and Simulated In-Play Stream Generator.
  - Endpoints: `GET /api/feed/status`, `POST /api/feed/sync`, `POST /api/feed/config`.
- `src/dynamicRatings.ts`: Dynamic Bayesian Rating Engine with Time-Decay & Stochastic Gradient Updating:
  - Dixon-Coles attack/defence ratings with Bayesian MAP stochastic gradient parameter updates on post-match result.
  - Tracks rating progression history and form trends (improving/declining/stable) for 39+ teams across sports.
  - Endpoints: `GET /ratings/teams`, `GET /ratings/teams/:team/history`.
- `src/adaptiveLearning.ts`: Adaptive Learning Engine:
  - Tracks per-market hits and misses from settled results: 1X2 (home/draw/away), Over 1.5/2.5/3.5, BTTS (Go-Go).
  - Turns a repeated gap between predicted average and actual hit rate into a damped logit shift, applied to future predictions for that market (min 5 results, last 60 per market, persisted).
  - Endpoints: `GET /learning/status`, `GET /learning/backtest`. `POST /matches/:fixtureId/result` feeds the learner with the raw pre-match prediction.
  - The settled-match history is persisted (last 400 matches) and replayed walk-forward by `/learning/backtest`: each match is scored with only earlier results learned, then teaches the learner. It returns raw vs corrected hit rate and Brier for Over 1.5, BTTS (Go-Go) and straight wins (1X2 pick, Brier averaged over the three outcomes), plus every learned market.
- `src/calibration.ts`: Model Calibration & Statistical Reliability Engine:
  - Calculates Brier Score, Brier Skill Score, Expected Calibration Error (ECE %), Max Calibration Error (MCE %), Log-Loss, and 10-decile Reliability Curve bins.
  - Endpoints: `GET /calibration/metrics`, `GET /calibration/records`, `POST /calibration/record`.
- `src/exportAndDigest.ts`: Daily Intelligence Digest, Statistical Ranking, CSV/JSON Exporters & Webhook Dispatcher:
  - Automated morning brief ranking Top High-Confidence Bankers, Value / Edge Anomalies, and Lineup Absentees.
  - Endpoints: `GET /digest/daily`, `GET /export/csv`, `GET /export/json`, `POST /export/webhook`.
- `src/valueBetting.ts`: Value betting & Kelly criterion staking:
  - `oddsToImpliedProb`, `calculateEV`, `calculateKellyFraction`, `evaluateSingleBet`, `identifyValueBets`
  - Half-Kelly (default risk-balanced), full-Kelly, and quarter-Kelly staking.
  - Confidence bands (High / Medium / Low) based on EV thresholds and edge percentage.
- `src/journal.ts`: Bankroll Journal & Bet Performance Tracking:
  - `BankrollJournal`: places bets, tracks pending stakes, settles outcomes (`won`, `lost`, `void`).
  - Metrics: Current Bankroll, Net Profit, ROI %, Win Rate %, Max Drawdown ($ and %), Brier calibration score ($BS = \frac{1}{N}\sum(p - y)^2$), and equity curve.
- `src/backtest.ts`: Backtesting simulation engine:
  - Benchmark test suite of historical matches with closing market odds.
  - Supports `half-kelly`, `full-kelly`, `quarter-kelly`, and `flat-stake` strategies.
  - Computes final bankroll, peak, max drawdown %, ROI %, and equity curve.
- `src/index.ts`: Express + TypeScript API server exposing all endpoints.
- `src/test.ts`: Complete automated verification test suite.
- `client/`: React + **Vite** frontend (was Create React App; migrated because CRA could not
  build here). Views in `client/src/views/`: Slate (fixtures + detail + bet recording), Matrix
  (cross-sport comparison), Edges, Ratings, Calibration, Brief, Feeds. Shared primitives in
  `client/src/ui.tsx`, API types in `client/src/types.ts`.
  - Client dev/build: `npm run dev` / `npm run build` (Vite, outDir `client/build`).
  - PWA: `client/public/manifest.json` (standalone, dark theme, 192/512 any + maskable icons) and `client/src/pwaUpdate.ts` register `/sw.js`. A Vite plugin in `client/vite.config.mts` serves a pass-through worker in dev and emits a precached, versioned `sw.js` in the build; the version hashes the content of all built and public shell files, so every new build changes `sw.js`. Navigations are network-first with an `/index.html` offline fallback; hashed assets are cache-first; `/api*` always goes to the network. iOS meta tags live in `client/index.html`.
  - Offline reads and queued bets: `client/src/offline.ts` caches the last successful GET response per path in localStorage and `client/src/api.ts` falls back to it when the API cannot be reached. The app shows an offline banner with the saved time. Bets recorded from Slate or Edges while offline go into a localStorage queue (`client/src/pendingBets.ts`); they show as "pending sync" in the Journal and top bar, are sent in order on load, on Refresh and when the `online` event fires, and are rejected (with a dismissible notice) on a 4xx reply. Read-only data stays from the cache; nothing is written to the API while offline.
  - PWA updates: registration uses `updateViaCache: 'none'` and checks for a new worker on load, when the app becomes visible again, when it comes back online, and every 15 minutes. A new worker calls `skipWaiting()` on install; the app shows an "Update ready · Reload" button that posts `SKIP_WAITING` to a waiting worker and reloads on `controllerchange`.
  - `client/preview.sh` starts the API on 5000 then Vite on `$PORT`, proxying `/api-server` → 5000.
  - In dev the client calls `/api-server/...`; in production it calls same-origin paths served by
    Express, which serves `client/build`.
  - Journal/backtest views were intentionally deferred (see follow-up list); bet recording now
    happens from Slate and Edges.
- `dist/`: Compiled output from TypeScript.

## CI

- `.github/workflows/ci.yml` runs on every push and pull request: backend `npm ci`, `npm test`, `npm run build`; client `npm install`, `npm run typecheck`, `npm run build` (Node 22).

## Verified commands

- `npm install` (installs backend dependencies)
- `npm run build` -> `tsc -p tsconfig.json` (exits 0)
- `npm test` -> `tsc -p tsconfig.json && node dist/test.js` (runs all unit and live HTTP tests, exits 0)
- `npm start` -> `node dist/index.js` (starts the API on port 3000 or `PORT` env)
- `cd client && npm run build` -> builds client production bundle cleanly with zero warnings

## Main API surface

- `GET /health` - API status, version, and current bankroll
- `GET /matches/upcoming` - List upcoming and in-play fixtures with current market odds
- `GET /matches/:fixtureId/prediction` - Poisson + Dixon-Coles prediction, expected goals, outcome probabilities, top scorelines, and value bet analysis (supports query params `homeOdds`, `drawOdds`, `awayOdds`, `bankroll`)
- `POST /matches/:fixtureId/odds` - Ingest / update market odds for a match
- `GET /matches/value-bets` - Scan all matches and return all value betting opportunities ranked by EV
- `POST /matches/:fixtureId/live-stats` - Submit in-play match statistics (possession, shots, goals, minute) and receive updated live prediction
- `POST /matches/:fixtureId/result` - Record final match score, auto-settle any pending bets on this fixture, and update bankroll
- `GET /bets` - List all bets in the journal (filter by `status` or `fixtureId`)
- `POST /bets` - Record a placed bet (fixtureId, match, outcome, odds, stake, EV)
- `POST /bets/:id/settle` - Manually settle a bet (`won`, `lost`, `void`)
- `GET /journal/stats` - Bankroll summary, ROI, win rate, max drawdown, and Brier calibration score
- `POST /backtest` - Run backtesting simulation across historical matches with Kelly / flat stake strategies

## Notes for future agent sessions

- Prefer targeted edits over rewriting whole files.
- Before claiming the API works, start the server and hit real endpoints; `npm test` validates all endpoints end-to-end.
- The backend and frontend are synchronized: predictions provide both nested properties (`outcomeProbabilities`) and flat properties (`homeWinProbability`, `drawProbability`, `awayWinProbability`, `predictedWinner`) for seamless client compatibility.
- The client has nine views: Slate, Matrix, Edges, Journal, Backtest, Ratings, Calibration, Brief, Feeds. Journal and Backtest read `GET /journal/stats`, `GET /bets`, `POST /backtest`.
- Mutable state (journal, dynamic ratings, calibration, adaptive learning) persists via `src/persistence.ts`. When `DATABASE_URL` (or `POSTGRES_URL` / `NEON_DATABASE_URL`) is set, state lives in shared Postgres (`arbiter_state` table, one JSONB row) using `@neondatabase/serverless` over HTTPS. The table is created on first use. On an empty shared store, an existing local `data/state.json` is imported once (turn off with `ARBITER_IMPORT_LOCAL=off`). Without a database URL the app falls back to the local file and logs a warning; set `ARBITER_STATE_FILE=<path>` to move that file. `npm start` loads `.env.local` when it exists (`node --env-file-if-exists=.env.local`), so a Neon CLI setup works locally with no extra export. Neon CLI linking: run `neon init` in this folder (linked to project `solitary-hill-71011970`, org `org-crimson-feather-95734045`). It writes ignored `.neon` and `.env.local`, plus `neon.ts` for branch policy; `neon config plan` should show no changes. Never print or commit `.env.local`. Production hosts still need `DATABASE_URL` in their own environment settings. Persistence is enabled when `src/index.ts` runs as the main module or on Vercel (`VERCEL=1`), and off when tests import the app. Set `ARBITER_PERSIST=off` to disable it.
- Serverless state freshness: middleware reloads the latest document before every stateful request, and every write is awaited before the response. Writes are last-write-wins for the whole document; two truly simultaneous writes on different instances can still lose one update.
- Odds entering via `POST /matches/:fixtureId/odds` or a feed sync pass `validateThreeWayOdds`; impossible books return 422 with `issues` instead of fabricating value.
- Edge is computed against the de-vigged fair price, not raw `1/odds`. `ValueBet` exposes both `impliedProbability` and `fairProbability`.
- Shelf fixtures roll with the clock. Each template in `src/fixtures.ts` has a weekly UTC `slot`; `nextKickoff`, `buildShelfFixtures`, and `reanchorShelfFixtures` produce always-upcoming kickoffs and an advancing "Matchday N". `GET /matches/predictions`, `/matches/upcoming`, `/matches/value-bets` re-anchor on read (with `Cache-Control: no-store` and a `generatedAt` field), the long-running server re-anchors on a 60s unref'd timer, `GET /matches/refresh` rolls + syncs the feed, and `vercel.json` runs a daily cron at `/api/matches/refresh` so the slate updates without a visitor. Vercel Hobby cron is once/day only — don't make it hourly.
- The shelf has 25 simulated fixtures (ids 1-25) including Premier League matches, kept as the offline fallback and for deterministic tests. The Slate has sport and league filters.
- **Live fixtures**: `src/realFixtures.ts` replaces the shelf with real upcoming games + prices from ESPN's public scoreboard API (`site.api.espn.com/.../scoreboard?dates=YYYYMM&limit=400`), using the DraftKings moneyline (1X2) and 2.5-goal totals carried in `competitions[0].odds[0]`. Leagues: EPL, La Liga, Serie A, Bundesliga, Ligue 1, UCL, Championship, Serie B, 2. Bundesliga, NBA, NHL. Events outside `[now-3h, now+8d]` are dropped; finished games are excluded; odds pass `validateThreeWayOdds` or are dropped. `ARBITER_HORIZON_DAYS` (max 30), `ARBITER_LIVE_TTL_SEC` (default 300, min 30), `ARBITER_LIVE_FIXTURES=on|off` control it; on by default when running `node dist/index.js` or on Vercel, off when imported by tests. If the fetch fails the rolling shelf is served. `GET /health` reports `dataSource` (`espn`|`shelf`), `fixtures`, `fixturesFetchedAt`, `liveError`; `/matches/predictions` returns `source`, `fixturesFetchedAt`, and per-match `odds`. `GET /matches/refresh` force-refetches live fixtures (used by the daily Vercel cron). Long-running server refetches every 60s timer tick (TTL-gated on reads).
- Live club names resolve through `canonicalTeamName` (aliases + prefix/suffix stripping such as `AFC`, `US`, `CF`) to `DEFAULT_TEAM_RATINGS`, which includes EPL clubs (forest, brighton, palace, bournemouth, brentford, fulham, everton, leeds, sunderland, ipswich, coventry, hull). `/matches/value-bets` skips soccer fixtures where either side has no rating (`matchesAnalyzed === 0`) so the shared baseline doesn't manufacture fake edges; unrated leagues (Championship, some Serie B) get predictions but no flagged value.
- `client/src/ErrorBoundary.tsx` wraps every view, resetting when the tab changes, so a bad payload shows a message instead of a blank page.
