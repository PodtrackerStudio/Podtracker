@AGENTS.md

# Podtracker

A Letterboxd-style site for podcasts. Two goals: build a community for podcast fans, and help people work out which episodes of a show are worth listening to and which to skip, based on audience reactions.

Stack: Next.js 16.4.3 (App Router) · React 19.2.4 · TypeScript · Prisma 7.10 · Postgres.

## Working agreement

**The design comes from Sasha's Figma files. Do not invent design.**

Colours, spacing, fonts, and layout are decided in Figma and handed over as PNG frame exports. Implement what the frames show. If a frame doesn't cover something, ask rather than filling the gap with your own judgement. Suggestions are welcome when asked for — unprompted redesigns are not.

When a frame and the code disagree, say so and ask. Don't silently pick one.

## Design system

Every value below is deliberate and came from Sasha directly. Don't "correct" any of it.

### Colours

Defined as CSS variables in `src/app/globals.css`.

| Purpose | Value | Variable |
|---|---|---|
| Page background | `#9E9E9E` at 25% → `rgba(158, 158, 158, 0.25)` | `--bg` |
| Opaque equivalent of the above | `#e7e7e7` | `--page-bg-alt` |
| Nav bar + content boxes | `#C3DBFF` | `--accent-blue` |
| Primary buttons (Create account, Login, Log podcast, Edit profile) | `#7BBAFF` | `--btn-primary-blue` |
| Highly recommend | `#FF40D9` | `--highly-recommend` |
| Recommend | `#28BA60` | `--recommend` |
| Ok | `#C7BF2D` | `--ok` |
| Don't recommend | `#FF0000` | `--dont` |
| Didn't finish | `#999999` | `--didnt-finish` |

`--bg` is translucent **on purpose** and is applied to `html` only. Applying it to both `html` and `body` composites it twice and comes out darker. `--page-bg-alt` exists because surfaces sitting on top of another colour — the nav search pill — must stay opaque.

### Fonts

**Self-hosted** (since 2026-12-06): the files are in `public/fonts/`, declared
in `src/app/fonts.css` (which also sets every `--font-*` variable), and
preloaded from `FONT_PRELOADS` in `src/app/layout.tsx`. Nothing is fetched from
Google, at build time or by visitors. Don't reintroduce `next/font/google`. To
add a font, download its `.woff2` files into `public/fonts/` with a content hash
in the name, because `/fonts/*` is cached as immutable.

- **PT Serif Caption** (`--font-display`) — the default for everything: nav bar, headlines, body copy, form labels, buttons.
- **Roboto** (`--font-body`) — **reviews**. This is the only standing Roboto rule.
- **Londrina Solid** (`--font-rating`) — rating tier labels, via `.rating-label`.

Mechanically: `body` inherits Roboto, and `h1`/`h2`/`.display-font`/`nav.site-nav` get the serif. Pages that should be entirely serif set `font-family: var(--font-display)` on their `.main` — currently **Explore**, **Following**, and the **auth pages** (`auth.module.css`).

**Known exception, not a precedent:** on Explore, `.trendingName` and `.trendingFollowers` are Roboto while the other ~86 text elements on that page are serif. Sasha asked for this specifically. Further exceptions will be flagged one at a time — don't generalise from it.

**Watch out:** if a review card is ever added to Explore or Following, that page-wide serif overrides the reviews-are-Roboto rule and needs an explicit Roboto override on the review text.

### Nav

`nav.site-nav` is **100px** tall with horizontal-only padding; `align-items: center` does the centring. The height is explicit because it was previously content-driven and came out at 64px, which didn't match the Figma.

Items: Podtracker · Home · Profile · Following · Explore · + Log podcast.

Signed in, **Profile is a dropdown** (`ProfileMenu.tsx`, since 2026-11-17):
Your profile · Settings · Donate · Logout. Logout and Donate used to sit in the
bar on their own and crowded it. Below the 1100px breakpoint there is no
dropdown; those links are ordinary rows at the end of the burger panel.

**Genres was deliberately cut from MVP.** It's gone from both the logged-in and logged-out branches of `SiteNav`. The `/genres` route still exists but is intentionally unlinked — do not add the nav item back.

Sasha's Figma nav frames still show Genres and a logo tile at the far left. Both are known divergences; the logo is on hold until he supplies a higher-quality original.

### Known divergences from Figma (not yet decided)

Raise these rather than fixing them unprompted:

- **"See more" buttons** are blue pills in the Figma frames, but `.btnSeeMore` (home) and the equivalents elsewhere are still transparent with a grey border. Never changed; never asked for.
- **The wordmark is 24px** in a 100px nav, so the bar reads taller and emptier than the Figma, where the contents fill it. Sasha's call was "all that matters is that everything fits" — the size question is open.
- **The nav logo tile** is in every recent Figma frame but not in the code.

## Build status

Podcast data is real and comes from Apple. What is still missing is *community* data — ratings, reviews, lists, follower counts — because that only exists once people use the site. See `HAS_COMMUNITY_DATA` below: the sections needing it are gated off rather than faked.

| Page | State |
|---|---|
| `/` landing | **Pre-launch version only.** Real. Lives at `src/app/(landing)/page.tsx` (a route group, same URL) so it can have its own empty `loading.tsx`. |
| `/home` | **Real** as of 2026-10-03. New episodes from the shows you follow, plus Trending reviews ranked by likes, each rendering only when it has something. Popular podcasts stays as the fallback for an account that follows nothing. Friends' activity, New lists and Popular lists are still unbuilt. |
| `/following` | **Real.** Lists the shows you follow; both empty and populated states work. |
| `/explore` | **Real.** Top podcasts and Popular episodes both come from Apple's charts, live, revalidated hourly. Trending users / Popular lists / Curated lists are still hardcoded but sit behind `HAS_COMMUNITY_DATA`, so nothing renders them today. |
| `/user/[username]` | Demo branch for `sasha`, real data otherwise. |
| `/login`, `/signup` | Real — **Supabase Auth** (since 2026-09-07; the old bcrypt + `Session` table is gone). No nav bar by design. |

**Designed but never built** — these exist as Figma frames only:

1. **Landing v1 (post-launch).** Adds Popular reviews, Popular Lists, and a footer. To be swapped in once there's a real user base, so nothing renders empty before then.

The Following empty state — "No Favorites… / Add Favorites ⊕" — used to be listed here as unbuildable. It renders now: the page reads `PodcastFollow`, so following nothing shows it.

`DEMO_USERNAME = "sasha"` in `src/app/home/page.tsx` and `src/app/user/[username]/page.tsx` forces the populated design so it stays viewable while the data is mock. `sasha` is not a real database user — don't try to make it one.

### `HAS_COMMUNITY_DATA` — the one switch for anything needing a user base

`src/lib/community.ts` exports a single boolean, currently `false`. It gates
the sections that rank or average something only real users can produce:
friends' activity, popular reviews and lists on show and episode pages,
follower counts, Explore's Trending users / Popular lists / Curated lists.
Those sections simply don't render while it's off — the site is short, not fake.

**It is being retired section by section, not flipped.** On 2026-10-03 Sasha
asked for ratings and the home page once real data existed, and explicitly *not*
for Explore's popular users. One global boolean cannot express that, so each
section that goes live stops consulting the flag and gates on **its own data**
instead — `ratings.total > 0`, `reviews.length > 0`. That is strictly better
anyway: a show with two ratings shows two ratings, rather than waiting for a
site-wide switch. Already converted: average ratings and distribution on show
and episode pages, and both home page feeds.

Three things to know before touching what is left:

- **It is Sasha's call when it flips**, as he and others start logging and
  reviewing. He'll ask page by page. Flipping it to preview something and
  pushing that is how placeholder names end up live.
- **Never gate rating or reviewing controls on it.** They are how the first real
  data gets made, so they have to work while it is `false`.
- **Some gated blocks still hold placeholder constants** — Explore's
  `trendingUsers` and `popularLists` are invented people and shows with `href`
  set to `#`. Flipping the switch without replacing them publishes those. They
  need real queries behind them first, which is the actual work each "turn this
  page on" request means.

## Gotchas that cost real time — read before debugging

- **Run the dev server from the project directory.** Started from
  `C:\Users\sasha` it serves a *different* app: `/` returns 200 while
  `/explore` and `/login` 404, which reads as a broken router. Check
  `preview_list`'s `cwd` before diagnosing anything else.
- **Never run two dev servers at once.** They share `.next`, and Turbopack's
  build output is not safe to share — they wipe each other's route manifests.
  The symptom is **static routes serving 200 while every dynamic route
  (`/podcast/[id]`, `/user/[username]`, `/list/[id]`) 404s**, including pages
  with no `notFound()` in them. Count `.next/_events_*.json` — one file per
  running server — before debugging anything else. If port 3000 is busy, that
  server *is* this project's; reuse it or kill it. Don't work around it with a
  second instance or `autoPort`. Recovery: kill every `next` process, delete
  `.next`, start one server.
- **Restart the dev server after any Prisma migration.** A running server holds
  a stale client and throws `Unknown argument <newField>` even though the
  migration applied and the schema is correct.
- **The database is Supabase Postgres, reached on port 5432** (Neon, and its
  WebSocket transport on 443, were dropped 2026-09-11). Two consequences worth
  knowing before debugging: a network that blocks outbound 5432 — university and
  corporate wifi often do — breaks the site entirely, and this bit the project
  once already on 2026-08-31; and `DATABASE_URL` must be the **pooler** string
  on **port 5432**, not the direct one and not transaction mode on 6543, which
  breaks the `$transaction` calls in `/api/log` and `/api/favorites`.
  **`npm run check:db` diagnoses all of this** and names the fix — run it before
  investigating a database problem by hand.
- **Deleting a user in the Supabase dashboard now deletes their profile too**
  (trigger `on_auth_user_deleted`, migration `20261117000000`). Before that it
  removed only the login, leaving a profile nobody could log into whose email
  then blocked signing up again ("An account with that email already exists").
  Eight such profiles from before the fix remain — not ours to delete without
  asking; see the 2026-11-17 change-log entry.
- **Functions run in `cle1` (Cleveland), set in `vercel.json`,** to sit next to
  the Supabase database in `us-east-2` (Ohio). They used to run in `iad1`
  (Washington), so every database query and Supabase auth call crossed between
  the two, and pages make several in a row. If the database ever moves region,
  move this with it.
- **`fetchPodcastFeed`'s in-memory parsed cache is load-bearing — do not remove
  it.** Podcast feeds exceed Next's 2MB fetch-cache limit, so Next caches *none*
  of them, and the XML re-parses on every render. Feeds are huge (JRE's carries
  ~2,700 episodes, ~3.5s to parse, single-threaded so they queue). Without the
  cache the trending-episodes page took **175s**; with it, 0.3s warm.
- **Episode-link resolution does not scale.** `getTrendingEpisodes` resolves
  entries to episode pages by parsing each show's feed. Fine for the 8-item
  Explore row (7 of 8 resolve); at 100 items it spans ~40 shows and times out
  past 280s even cached. The full list passes `resolveEpisodeLinks: false` and
  links to shows. Don't "fix" it by raising `MAX_FEEDS`.

## Page caching for signed-out visitors (since 2026-11-18)

Signed-out visitors get **cached copies** of the public pages; signed-in people
get the normal per-request pages. Read this before touching `src/proxy.ts`, the
nav, or any page listed here.

- `src/proxy.ts`: a GET with **no Supabase auth cookie and no query string** for
  a path in `CACHEABLE` is rewritten to `/cached/…` (the browser URL does not
  change). Any `sb-…-auth-token` cookie, valid or not, means no rewrite.
- `src/app/cached/[...path]/page.tsx` renders the **real page components** under
  `force-static` with `revalidate = 300`. `force-static` makes `cookies()` empty,
  so `getCurrentUser()` is null and the page renders as signed-out. Pages are
  built on first visit, never at build time (empty `generateStaticParams`).
- Covered: `/`, `/explore`, `/explore/top-podcasts`, `/explore/trending-episodes`,
  `/podcast/[id]`, `/podcast/[id]/episodes`, `/podcast/[id]/top-rated`,
  `/podcast/[id]/episode/[epId]`.
- **To add a page**, add it in both places (`CACHEABLE` and `resolve`). It must
  look the same to every signed-out visitor and must not read `searchParams`.
- **Consequences to keep in mind:** signed-out visitors can see ratings, reviews
  and charts up to 5 minutes old. A page that renders a degraded state (a feed
  that failed to load) keeps it for up to 5 minutes for them. If a covered page
  starts showing something per-visitor without a cookie (a header, an IP-based
  guess), it will be cached and shown to everyone — don't.
- Test with `next build && next start`, not `next dev`: dev never caches. A
  cached response has `x-nextjs-cache: HIT` and `cache-control: s-maxage=300`;
  a signed-in one has `cache-control: private, no-store`.

## Visit analytics (since 2026-11-21)

Bounce rate, time on site and the signup funnel are measured **by the site
itself**, because Vercel's analytics API has neither bounce nor visit length.
`VisitTracker.tsx` keeps a random visit id in **sessionStorage** (deleted when
the tab closes — no cookie, nothing links visits) and posts page views and
"tab left" to `/api/visit`, which writes the `Visit` table. Signup records keyed
hashes of IP and IP+browser in `SignupSource` for the duplicate-account check.
The Discord bot's `/funnel` reads both (`src/lib/funnel.ts`).

- **The privacy page describes exactly this** (Visit Data, Signup Data, the
  cookie inventory, six-month retention). Change what is recorded and the page
  changes in the same commit.
- `/api/visit` ignores everything except production (`VERCEL_ENV`), because
  local servers share the production database. `TRACK_VISITS_LOCALLY=1` to test.
- The hash key is `ANALYTICS_HASH_SECRET`, falling back to the service-role
  key. Changing it makes old and new hashes incomparable, nothing worse.

## Security rules that are easy to break

- **Every migration that creates a table must end with
  `ALTER TABLE "X" ENABLE ROW LEVEL SECURITY;`.** Supabase serves every table
  in `public` over REST to anyone with the anon key, which is in every browser.
  The app never uses that API (Prisma connects as the owner), so RLS with no
  policies costs nothing and is the only lock. `20261118000000_lock_public_tables`
  also revoked the anon key's default grants, but do both.
- **Every migration that creates a function in `public` must revoke EXECUTE**
  from `PUBLIC`, `anon` and `authenticated`, or it becomes callable at
  `/rest/v1/rpc/<name>`. That revoke does not cover functions, and the default
  grant to `PUBLIC` cannot be removed per schema. Trigger functions keep working
  without the grant. See `20261118010000_revoke_trigger_function_execute`.
- **Never spend an emailed `token_hash` on a GET.** `/auth/confirm` shows a
  button and `POST /api/auth/confirm` spends it. `/auth/callback` only forwards.
- **`/api/auth/reset-password` must keep its `amr` check** — it is what stops a
  signed-in session changing the password without the current one.
- **Server-side downloads of third-party URLs go through `downloadFeed`** in
  `podcastApi.ts` (deadline, size cap, private-address check per redirect hop).
- **Rate limits:** `guardAuth` / `rateLimitDurable` (Postgres) on anything that
  takes a password or sends email; `guardWrite` (in memory) on signed-in writes.
  A new write route needs one.
- **`public/<key>.txt` and `INDEXNOW_KEY` are the one "key" here that is meant
  to be public.** IndexNow proves control of a host by having you publish the
  key at that path, so the file has to stay readable and committed — it is not
  a leaked secret, and deleting it silently stops every submission. The
  constant in `src/lib/indexNow.ts` and the filename must match;
  `npm run check:indexnow` is what tells you, since submission failures are
  swallowed on purpose.

## Known gaps — do NOT "fix" these

All of these are deliberate or already known. Fixing them unasked wastes a turn and can destroy working code.

- ~~Four pre-existing TypeScript errors in `EpisodeListClient.tsx` / `TopRatedClient.tsx`~~ — **fixed** in commit `8283d58` ("Type the added array so the production build passes"). `npx tsc --noEmit` is clean as of 2026-08-13.
- **`AddFavoriteButton.tsx` and `FavoriteCard.tsx` in `src/components/` are unused.** They are **not** dead code. They hold search-and-add and remove logic kept for a per-show favourite control. `/following` is wired now, but through the Add Favorites popup rather than these. Do not delete.
- ~~**`src/app/api/favorites/route.ts` is unused**~~ — **live as of 2026-08-26.** It takes an `externalId` (it used to take a database `podcastId` no client ever had), and favouriting **also follows**, because `/following` lists follows.
- **The old `/user/[username]/favorites` page was deleted on purpose.** Favorites in the profile sub-nav points at `/following` — they're the same feature. Adding is reachable again through the Add Favorites popup; there is still no per-show *remove* control.
- ~~**"Add to list" and "Add to next listening"** are buttons with no `onClick`~~ — both work as of 2026-08-26. Next listening is a direct toggle; "Add to list" opens a picker of your lists.
- ~~**“+ Log podcast” links to `/explore`**~~ — it goes to `/log` as of 2026-08-26: the nav search, then the same review popup “Add Log / Review” opens.
- **Review cards deliberately omit the podcast and episode name.** That information is reachable by hovering the artwork — the shared `media-thumb` popup pattern. Don't add the titles back.

## Next steps Sasha has named

- Popularity comes from **Apple's charts** (`rss.marketingtools.apple.com` — the old `rss.applemarketingtools.com` only 301s now — no API
  key) until Podtracker has its own signal — Sasha's marker is roughly 100 users,
  then it switches to popularity derived from follows, ratings and logs here.
  Spotify charts were the original plan and were dropped: credentials never
  arrived and Apple's charts needed none.
- Swap in landing v1 once there are roughly 5–10 users generating data.
- **Flip `HAS_COMMUNITY_DATA` when Sasha says so, not before.** His plan
  (2026-10-02) is to write reviews and get others doing the same, then ask for
  the gated sections page by page. Don't flip it to "see how it looks".

## Committing and pushing

**Sasha's standing instruction (2026-08-13): every change made in a session goes to the repo.** He does not want to ask for it each time, and he does not want work sitting only on his machine — a collaborator works in this repo and needs to see it.

So: after each self-contained unit of work, commit and push to `main` without being asked. Don't batch a whole session into one commit, and don't leave a session with unpushed work.

- `git fetch` at the **start** of a session. Others push here; local is not automatically the truth.
- One commit per coherent change, with a message saying what changed and why.
- Never commit `.env` — it's gitignored, keep it that way.
- Update `docs/change-log.md` in the same commit as the work it describes.
- If a push is rejected because the remote moved, pull and rebase — **never force-push**.

The one exception: if a change is left broken or half-finished, say so rather than pushing it silently. Broken work reaching a collaborator is worse than work that hasn't arrived yet.

## Session change log

This repo keeps a work log at [`docs/change-log.md`](docs/change-log.md) recording
what past sessions changed and why. Multiple people work here with Claude, so it
is the shared memory between sessions.

**Start of session:** read the most recent entries before making changes.
**End of session:** append one entry using the template in that file, newest at
the top. Record what actually happened, including anything abandoned,
incomplete, or left failing.

One entry per unit of work (roughly per branch or task), not one per commit.
Amend the entry you already started rather than stacking near-duplicates.

A `Stop` hook (`.claude/hooks/change-log-reminder.sh`, wired up in
`.claude/settings.json`) blocks the session from ending if work happened and the
log went untouched. It stays quiet when nothing changed or when only `.claude/`
config was touched. A `SessionStart` hook records the starting commit in
`.git/claude-session-base` so committed-and-pushed work still counts.

The hooks can tell that the log went untouched, but not whether what you wrote
in it is accurate.
