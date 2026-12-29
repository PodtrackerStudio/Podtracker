# Change Log

A running record of every change made to this repository by Claude, kept so that
any future session — with any user — can pick up the thread without re-deriving
what was already done and why.

This is **not** a release changelog for end users. It is a work log: what was
touched, why it was touched, and what was deliberately left alone. If you are
looking for user-facing release notes, that belongs in a separate `CHANGELOG.md`
at the repo root.

---

## How to use this file

**Before starting work:** read the most recent few entries. They tell you the
current state of the project, decisions that are already settled (don't
re-litigate them), and anything explicitly left as follow-up.

**After finishing work:** add one entry describing what you changed. One entry
per unit of work — roughly one entry per branch or per task, not one per commit
and not one per file.

**Ordering:** newest entry first, directly under the `## Entries` heading.
Reverse-chronological means the freshest context is the first thing read.

**Honesty rules** — the log is only worth reading if it can be trusted:

- Record what was *actually* done, not what was intended or planned.
- If something was attempted and abandoned, say so and say why. A dead end
  documented once saves the next session from walking into it.
- If work was left incomplete or a test was failing at hand-off, record it in
  **Follow-ups**. Never quietly omit it.
- Don't record speculative future work as if it were done.

---

## Entry template

Copy this block for each new entry.

```markdown
### YYYY-MM-DD — Short title of the change

- **Branch:** `branch-name`
- **Requested by:** who asked, and in one line, what they asked for
- **Status:** Complete | Partial | Reverted

**What changed**

- Bullet per meaningful change, written so it makes sense in six months.

**Files touched**

| File | Change |
| --- | --- |
| `path/to/file` | Added / Modified / Deleted — one-line description |

**Why**

Reasoning behind the approach, and any alternative that was considered and
rejected. This is the part that saves the most time later.

**Follow-ups**

- Anything left undone, known-broken, or deferred. Write "None." if there are
  none — an empty section is ambiguous, an explicit "None." is not.
```

---

## Entries

### 2026-12-29 — Next.js 16.4.6 → 16.5.3 (security fixes)

- **Branch:** `upgrade-next-16.5.3`
- **Requested by:** Phillip — upgrade to the latest patched 16.x (16.5.2 or
  later) on a branch, build and test; later the same day, deploy if they pass.
- **Status:** Complete on the branch, and Vercel's preview build passes. It goes
  live when the branch is merged to `main`; check there for whether it has been.

**What changed**

- `next` and `eslint-config-next` to `^16.5.3`. 16.5.2 is the release with the
  security fixes (five high, three moderate advisories); 16.5.3 is bug fixes on
  top of it.
- The lockfile also moves what those two pull in: `sharp` 0.35.6,
  `@swc/helpers` 0.5.24, the new `@next/safe-image-optimization`, and `fastq`
  1.20.5 (dev only, under the lint config). React stays at 19.2.4.
- No application code or config changed. The one option 16.5 removed,
  `experimental.lockDistDir`, was never used here.

**Files touched**

| File | Change |
| --- | --- |
| `package.json` | Modified — the two version ranges. |
| `package-lock.json` | Modified — as above. |
| `CLAUDE.md` | Modified — the version in the Stack line, which still said 16.4.3. |

**Why**

Checked by running the same things on 16.4.6 and 16.5.3: `tsc --noEmit`, lint
(same two existing `SiteNav.tsx` warnings) and `next build` pass on both with the
same route table. `next start` gave the same status, cache and frame headers for
19 signed-out requests, including MISS then HIT on the cached pages and no cached
copy for a request carrying an `sb-…-auth-token` cookie. Before merging,
typecheck, lint and build were repeated from a clean `npm ci`, and 33 signed-out requests to `next start`
(an episode page included) returned the same status codes as the live site.
Unauthenticated POSTs to log, rate, favorites and lists still get 401. There is no
automated test suite. Signed-in pages, logging, uploads and donations were not exercised.

The first build failed before the upgrade, on 16.4.6: the generated Prisma
client on this machine was out of date, giving type errors in
`src/lib/notifications.ts`. `npx prisma generate` fixes it; `npm install` runs it.

**Follow-ups**

- `npm audit --omit=dev` reports the same five findings before and after, none in
  Next: `cross-spawn` (fixable with `npm audit fix`), and `effect` and `mysql2`
  under the Prisma CLI, whose suggested fix is Prisma 8. Left alone.
- 16.5's `next dev` re-syncs its managed blocks in `AGENTS.md` on every start, so
  that file may show up as changed.

### 2026-12-21 — `npm run check:episodes`: which stored episodes have left their feeds

- **Branch:** `main`
- **Requested by:** Sasha — follow-up to the episode-404 fix below. He asked why
  it happened and "what other episodes could potentially be hidden", then asked
  for the script.
- **Status:** Complete, with one caveat: the feed-fetching half has never been
  run against a real feed, because `itunes.apple.com` and podcast hosts are
  unreachable from the container this was written in.

**What changed**

- New read-only diagnostic, `scripts/check-episodes.mts`, in the same family as
  `check:db` / `check:env` / `check:indexnow` / `check:visits`. It reads every
  `Episode` row with its show's `externalId`, groups by show, then for each show
  resolves the feed through `lookupPodcast` and `fetchPodcastFeed` and reports
  which stored episodes the feed can no longer produce a page for.
- It separates two outcomes, which is the point of it:
  - **No longer in their feed** — ordinary truncation, or a paywalled back
    catalogue. These render from the stored row (see the entry below).
  - **Still published, under a different guid** — the key is gone but the title
    is still in the feed, so the show changed its episode ids. Those episodes
    now exist twice as far as this site is concerned: the stored copy holding
    the existing ratings, and the feed's copy at a new URL collecting its own.
    Nothing is broken and nothing merges them.
- A show whose feed cannot be read is reported under **Could not check** and
  counted neither way. iTunes failing and the feed host failing are reported
  separately, because only the first is worth an immediate retry.
- First `.mts` script in the repo, so it can import the real
  `episodeKeyFromGuid` rather than reimplementing the hash — drift there would
  make the whole report silently wrong. `tsx` was already a devDependency and
  `**/*.mts` was already in `tsconfig.json`'s `include`.

**Files touched**

| File | Change |
| --- | --- |
| `scripts/check-episodes.mts` | Added — the diagnostic. |
| `package.json` | Modified — added `"check:episodes": "tsx scripts/check-episodes.mts"`. |

**Why**

The 404 below was fixed blind: the fallback renders those pages again, but
nobody knew whether it was rescuing one episode or fifty, or which shows cause
it. This answers that, and keeps answering it as the catalogue grows.

The comparison deliberately matches on the **route key**, not the raw guid: a
stored `externalId` may be show-scoped (`pt-show:<id>::<guid>`) while the feed
carries the bare guid, and `episodeKeyFromGuid` reconciles the two. A "present"
verdict therefore means exactly "the episode page's feed path will find this" —
it is the same comparison `episodeDetail.ts:379` makes.

Shows are processed one at a time on purpose. Feeds are huge (JRE's carries
~2,700 episodes, ~3.5s to parse, single-threaded so they queue), so concurrency
buys nothing and hammers feed hosts.

**Verification**

`compareWithFeed` and `normaliseTitle` are exported and covered by a throwaway
test of 15 assertions, all passing: a show-scoped stored id matching the feed's
bare guid; present / gone / renamed each reached; renamed surviving punctuation
and case drift in a title; duplicate feed titles not masking a real key match;
empty feed and empty input; verdict order and per-episode identity preserved.

That test caught a real bug before commit: titles that normalise to nothing
("!!!", "—", an empty title) all collapsed to `""` and matched each other, so
two unrelated episodes would have been reported as one episode renamed. Empty
normalised titles are now excluded from the match.

Run end to end against a scratch Postgres with migrations applied: the empty
database, and seeded shows whose feeds were unreachable — which confirmed the
important safety property, that an unreadable feed does **not** count its
episodes as missing.

**Follow-ups**

- The feed-fetching half is unproven against a real feed. The first real run is
  Sasha's, and the output should be sanity-checked against a show he knows —
  `/podcast/1537788786` in particular, the one that 404'd, which this should
  explain.
- Nothing in it is remedial. If the **renamed** section ever has entries, the
  question of what to do about a split episode is open and undecided.

---

### 2026-12-21 — An episode that left its feed no longer 404s

- **Branch:** `main`
- **Reported by:** Sasha — an episode he had added to **Next listening** showed
  "We couldn't find that" when he clicked its own tile.
  `/podcast/1537788786/episode/b8150fa815e1`.
- **Status:** Fixed. The database fallback is tested against a real Postgres;
  the live case is not reproducible from this container.

**What was happening.** Episode pages are built entirely from the show's live
RSS feed. An episode that leaves the feed therefore left the site with it —
including one somebody here had rated, reviewed or queued. Shows that publish
only their recent episodes do this constantly, and a subscriber-only show is
paywalled outright.

The diagnosis was unambiguous because `episodeDetail.ts` already separates its
three outcomes carefully: Apple failing and the feed host failing both return
`unavailable` after two retries, and only a feed that **loaded and did not
contain the episode** returns `not-found`. Sasha got the `not-found` page, so
nothing was down — the episode was genuinely gone from the feed.

Meanwhile its title, description, artwork, duration and publish date were
sitting in the `Episode` table the whole time, because `ensureEpisode` had
stored them when he queued it.

**Two gaps, not one**

- `recoverFromHint` already existed for this, but it rebuilds the episode from
  Apple's search using a `?t=` title hint — and **only Podtracker's own search
  produces links carrying that hint.** A link from a list, the diary or Next
  listening has none, so it had no recovery at all.
- `episodeDetail.ts` **never touched the database.** Not once. So the site
  could not use what it had already stored.

**The fix.** `loadEpisodeDetail` now tries the feed and, on `not-found` alone,
falls back to the stored row. `episodeFromFeed` is the old function, unchanged.

**`unavailable` deliberately does not fall through.** That is an outage, and
the right answer to an outage is the retry the error page invites — not a page
quietly assembled from older data with nothing on it saying so.

**No visible notice**, because nothing visibly differs: every field the page
renders is in the table. Previous/Next come back null, which the page already
handles (the first and last episodes of any feed have null neighbours). Adding
a banner would have been inventing design for a page that looks correct.

**Also added:** `unscopedGuid` in `episodeKey.ts`. Stored `externalId`s may
carry the `pt-show:<id>::` prefix, and `EpisodeDetail.guid` should be the
feed's own guid. It shares `SHOW_SCOPE` with the hashing, so the two cannot
disagree about what a prefix is.

**Verified** against a scratch Postgres with migrations applied and a seeded
show and episode:

- a show-scoped `externalId` hashes to the same route key as the raw guid
- the nested `podcast: { externalId }` filter returns the row
- every mapped field is present, `publishedAt` is a `Date` and `toISOString()`
  works
- an invented key matches nothing rather than falling onto another row
- an unknown show returns nothing

`npx tsc --noEmit` and `npm run lint` clean; `next build` compiles.

**Not reproduced end to end.** Apple's API is unreachable from this container,
so the feed leg returns `unavailable` here and the fallback cannot be exercised
through the real page. Worth clicking that Next listening tile once it deploys.

**Open question for Sasha:** the row is only there because someone interacted
with the episode. An episode that left the feed and that nobody here ever
touched still 404s, correctly — there is nothing to show.


### 2026-12-21 — An empty state for the reviews section

- **Branch:** `main`
- **Requested by:** Sasha, asking how to make the site feel inhabited before it
  has users, and picking the warmer of three copy options I drafted.
- **Status:** Shipped. **Not rendered in a browser** — see Verified below.

Show and episode pages hid the reviews section entirely when a show had none.
For someone arriving from a search — which is nearly everyone, since Google
sends people to a leaf page and not the homepage — "nobody has reviewed this
yet" and "this site has no reviews" looked identical, and the one visitor who
might write the first one was never asked.

The section now always renders. Empty, it reads:

- **Show:** No reviews yet — **tell people which episodes are worth their time.**
- **Episode:** No reviews yet — **say whether this one's worth the listen.**

The heading becomes "Reviews" when empty; "Popular reviews" over nothing
claims a ranking that is not happening, the same objection already recorded
against "Popular Lists" further down the show page.

**A correction to what I first told Sasha.** I said ten sections render nothing
when empty, having grepped for the `length > 0 &&` branches without checking
for the matching `=== 0` ones. Most of them already have empty states —
ratings on both pages, the episode list, top-rated, and five of the profile
tabs. **Reviews was the real gap**, and the only one worth closing. The scope
went from ten sections to two on that finding.

**Deliberately left hidden**

- **Friends' activity**, on both pages. It is per-viewer, and both pages are
  served to signed-out visitors from `/cached/[...path]`. A line saying
  "nobody you follow has rated this" would be **baked into the cached copy and
  shown to everyone**, which is precisely the hazard CLAUDE.md warns about for
  covered pages. Hidden is correct here.
- **"Lists featuring this show"**, both places. The show page would then carry
  three empty notices in a row — ratings, reviews, lists — and a page that
  says "nothing here" three times reads worse than one that says it once. Say
  the word and it is two more lines.
- **Home's Trending reviews.** Home already has a designed fallback (Popular
  podcasts) so it is never empty, and it is signed-in only, so it is not what a
  search visitor sees.

**Styling** reuses `.noRatingsYet`'s values exactly — same muted 14px, same
centred alignment every empty state on this site uses — rather than inventing
a treatment. The two can appear on one page, and an empty state that shouts is
worse than the silence it replaced.

**Verified:** `npx tsc --noEmit` and `npm run lint` clean (the two pre-existing
`<img>` warnings in `SiteNav.tsx`), and `next build` compiles. **Not seen
rendered.** A show page needs Apple's API for its feed and that host is
unreachable from this container, so the empty branch has not been looked at in
a browser. Worth a glance at any show nobody has reviewed.

**Container note:** this session was given a new container that checked out
`claude/change-log-documentation-mr4x5v` at `e9e5482`, 50 commits behind
`origin/main`, which meant the stale August CLAUDE.md was loaded. Moved back
onto `main`; nothing was lost, everything had been pushed.


### 2026-12-18 — SEO audit of three suggestions; one real bug fixed

- **Branch:** `main`
- **Requested by:** Sasha, pasting three more SEO suggestions and asking "how
  about these".
- **Status:** Audited all three against the code. Two were already done. One
  contained a genuine bug, now fixed, plus one thin page title.

**1. `PodcastSeries` / `PodcastEpisode` with `aggregateRating` — already
done.** Show pages emit `PodcastSeries`, episode pages `PodcastEpisode`, and
both carry `aggregateRating` from `aggregateRatingSchema()` in
`lib/ratingScale.ts`, which returns `undefined` until something scoreable has
been rated — Google rejects an aggregate with nothing behind it, and the page
shows no average then either. `ratingCount` is `scored`, not `total`, because
Didn't finish is in the bars but not the average. Nothing to add. Testing two
live URLs in the Rich Results Test is Sasha's, in his browser.

**2. Per-page titles and descriptions — already done but for one page.** Every
`page.tsx` has its own `generateMetadata` except the landing page, which
correctly takes the root default. Shows read "&lt;Show> — ratings and episode
reviews", episodes "&lt;Episode> — &lt;Show>", reviews "&lt;author>'s review of
&lt;subject>", all suffixed "· Podtracker" by the root template.

The exception was `/user/[username]`, whose title was the bare display name —
a result reading "Sasha · Podtracker" says neither what the page holds nor why
to click it. Now "&lt;name> — podcast ratings and reviews", phrased like the
show pages.

**Not done, deliberately:** the suggestion's example format
`"&lt;Episode> — &lt;Show> Reviews | Podtracker"` adds a word this site cannot
afford. A real episode title already runs to 58 characters
("#2342 - Jim Norton — The Joe Rogan Experience · Podtracker") against
Google's ~60 truncation; adding "Reviews" makes it 66, and what gets cut is
the brand name at the end. Generic advice that does not survive contact with
real podcast titles.

**3. robots.txt and sitemap.xml — one real contradiction, fixed.**

`/login` set `robots: { index: false }` **and** was listed in the sitemap. A
sitemap is a list of pages you are asking to have indexed, so that pair is a
contradiction Search Console reports as "Submitted URL marked 'noindex'" —
Sasha would have seen it as a red item on his first real look at the Pages
report. The noindex is the right call for a page that is a form and nothing
else, so the sitemap entry was the mistake and it is gone. `/signup` stays: it
is indexable and a genuine entry point.

Everything else in that suggestion was already correct, and two parts are
worth not "fixing" later:

- **`/search` is `noindex` at the page level, not disallowed in robots.txt,
  and that is deliberate.** A disallowed page cannot be crawled, so Google
  never sees the noindex and can still index it from links. Crawlable +
  noindex is the combination that actually keeps it out.
- **`/settings` is disallowed**, and the auth-only pages with it. Public show,
  episode, list, review, top-rated and profile pages are all in the sitemap.

Cross-checked every static sitemap path against its own robots directive;
`/login` was the only mismatch.

**Verified:** `npx tsc --noEmit` and `npm run lint` clean (the two
pre-existing `<img>` warnings in `SiteNav.tsx`, untouched).


### 2026-12-17 — IndexNow: pushing new pages to Bing instead of waiting

- **Branch:** `main`
- **Requested by:** Sasha, from a list of three SEO suggestions — "sure you can
  do the indexnow". The other two were scoped and not built; see below.
- **Status:** Shipped and verified locally. **The Bing Webmaster Tools account
  is still Sasha's to set up** — that half cannot be done from code.

A sitemap is a standing offer that an engine gets to when it gets to it.
IndexNow is a push: one POST naming the URLs that just changed. Bing, Yandex,
Seznam and Naver read the same endpoint, so one call reaches all of them.
**Google does not take part**, so this is in addition to `sitemap.ts`, never
instead of it.

**What was added**

- `src/lib/indexNow.ts` — `INDEXNOW_KEY`, `indexNowPayload()` (pure, so the URL
  building is testable without a network call) and `submitToIndexNow()`.
- `public/e73db9a47798bdba05347e8badb9f35b.txt` — the key file the engine
  fetches to confirm we control the host.
- `scripts/check-indexnow.mjs`, wired up as `npm run check:indexnow`.
- Submissions from four places: list created, list renamed or re-described,
  an item added to a list, and a **review** published (show or episode).

**The decisions worth knowing**

- **The key is not a secret**, and a future session must not "fix" it by
  deleting it. The protocol works by publishing it. Noted in CLAUDE.md under
  the security rules for exactly that reason, since that section otherwise
  reads as "no keys in the repo".
- **Ratings do not submit, reviews do.** A tier moves an average; a review adds
  text, which is what a crawler came for. Submitting a bare log entry would
  hand an engine a page with nothing on it.
- **Repeat submissions are collapsed for ten minutes**, in memory. Building the
  Joe Rogan list fired twenty-one `POST /api/lists/items` calls, every one of
  them changing the same page — without this it would send that URL twenty-one
  times in two minutes, which is the behaviour IndexNow's own documentation
  asks submitters not to have. Per instance, so a second one can repeat a URL;
  a handful of duplicates is well inside tolerance and beats a database round
  trip for a crawl hint.
- **Watchlists are never submitted.** `/list/<slug>` is `noindex` when
  `isWatchlist`, and submitting a noindex URL counts against the host.
- **`after()` from `next/server`**, not a dangling promise. Without it the work
  is abandoned when the response is sent and the request is killed mid-flight.
- **Failures are swallowed.** A crawl hint is not worth failing a write over —
  without this, creating a list would 502 because Bing was having a bad
  afternoon. The cost is that a broken setup is invisible, which is the entire
  reason `check:indexnow` exists.

**One bug caught before it shipped.** The first version built the episode URL
with `episodeHref(externalId, episodeKey)`. That helper takes the **raw RSS
guid** and hashes it, but `episodeKey` arrives already hashed, straight off the
URL — so it would have hashed twice and submitted a 404 to every search engine
that takes part. The path is built directly instead, with a comment saying why.

**Verified**

- 11 assertions on `indexNowPayload`: absolute URLs, the right host, the repeat
  window, duplicates within one call, and refusals — `https://evil.test/x`,
  `//evil.test/x`, `/podcast/../../etc`, a bare relative path, a localhost
  origin, plain http, an unparseable origin.
- `check:indexnow` proven to fail, with the stray filename named, when the key
  file is renamed; exit code 1 on drift and 0 when correct.
- The key file served from a real `next build && next start`: 200,
  `text/plain`, exact contents, and not blocked by `robots.txt`.
- `npx tsc --noEmit` and `npm run lint` clean (two pre-existing `<img>`
  warnings in `SiteNav.tsx`, untouched).

**Follow-ups**

- **Sasha:** Bing Webmaster Tools has an "Import from Google Search Console"
  button that carries the sitemap across. Then
  `npm run check:indexnow https://www.podtracker.studio` to confirm the live
  key file and get a real status code back from the endpoint.
- **Not built, deliberately.** The same list asked for genre hub pages titled
  "Best true crime podcasts, **rated by listeners**". Two problems: genres were
  cut from the MVP and `/genres` is `noindex` on purpose, and there are no
  listener ratings to rank by — a page claiming them would be exactly the
  "placeholder names end up live" failure this repo already warns about. An
  honest version ranked on Apple's charts is buildable (`popularPodcasts.ts`
  already notes the charts take a genre), and it needs Sasha's go-ahead plus a
  frame.
- **Also not built.** The same list asked for alt text on all artwork and fixed
  width/height. Audited: only two images on the site have placeholder alt text
  (`alt="Podcast cover"`, `alt="Episode thumbnail"`, both on Explore) and the
  grids already reserve space with `aspect-ratio`, which is the correct fix for
  fluid images. Blanket alt text would make screen readers announce each title
  twice. Small job, not done yet.


### 2026-12-17 — Open Graph share cards for the homepage and lists

- **Branch:** `main`
- **Requested by:** Sasha — "build the og images… start with the list and
  homepage", after asking what an OG image even is.
- **Status:** Shipped. Both cards render and were fetched as PNGs from a real
  `next build && next start`. **Not from a Figma frame** — see below.

When a link is pasted into X, Discord, iMessage or a YouTube description, that
platform fetches the page and looks for `og:image`. Show, episode and person
pages already supplied one (their artwork). The homepage and list pages did
not — and those are precisely the two links Sasha is about to put in a video
description and a social post.

**What was added**

- `src/lib/og/card.ts` — shared constants for both cards: `CARD`
  (1200x630), `COLORS` (hex literals, because Satori has no CSS variables),
  `serif()` which reads the brand font off disk, and `covers()` which
  pre-fetches artwork into data URIs.
- `src/app/opengraph-image.tsx` — the site-wide default. The wordmark, the
  tagline, and the five rating-tier colours as pills. Because it sits on the
  root it is inherited by every page that doesn't set its own.
- `src/app/list/[id]/opengraph-image.tsx` — the list's title (shrinking at 46
  and 28 characters), `a list by <owner> · N picks`, and up to four covers.

**Three things that are not obvious and cost time**

1. **Satori cannot read WOFF2.** The site's fonts are all `.woff2` (self-hosted
   since 2026-12-06), so the serif was converted to TTF with `fontTools` and
   committed as `src/lib/og/pt-serif-caption-400.ttf`. It must **not** go in
   `public/` — nothing should serve it — and `next.config.ts` needs an
   `outputFileTracingIncludes` entry per route or the deployed function has no
   font and falls back to a default sans. The Discord card already had the same
   entry for the same reason.
2. **The list page names its card explicitly** rather than relying on the file
   convention. A signed-out visitor — which every crawler and link previewer
   is — gets the page through `/cached/[...path]` (see `src/proxy.ts`), where a
   segment-scoped `opengraph-image.tsx` never applies. `generateMetadata` points
   at the same generated route, which works down both paths. The homepage needed
   no such entry only because it inherits the **root** card.
3. **`layout.tsx` was pinning `icon.png` to every page.** That was a deliberate
   stopgap when the only image available was a 561px square, but being on the
   root layout it was inherited everywhere and would have **overridden** the new
   cards. Removed. `twitter.card` went `summary` → `summary_large_image` to
   match, and `/person/[slug]` gained an explicit `summary` of its own so its
   square avatar isn't stretched into a wide frame — show and episode pages
   already had one.

**Verified, not assumed.** Precedence was tested against a seeded scratch
database on a production build: the homepage resolves to `/opengraph-image`,
the list to `/list/<slug>/opengraph-image`, `/person/joe-rogan` still keeps its
avatar, and `twitter:card` reads `summary_large_image`. Both PNGs downloaded at
1200x630.

**No Figma frame exists for these.** Sasha's frames cover the site, not its
link previews, so this layout is the one thing on the site that was not handed
over. Flagged here rather than slipped in: it reuses the page background, the
brand serif and the five tier colours, and nothing else was invented. If he
wants them designed properly, the two files are small and self-contained.

**Follow-ups**

- Review, episode and top-rated pages still have no purpose-made card. Show
  and episode pages fall back to square artwork, which reads fine in a small
  card; `/review/<id>` and `/podcast/<id>/top-rated` now inherit the site-wide
  default rather than nothing, which is an improvement but not a real card.
- The covers on the list card could not be exercised in this container —
  Apple's CDN is unreachable from here — so only the fallback path (the tier
  bar, when no cover loads) was seen rendered. The fetch helper drops failures
  rather than throwing, which is what that fallback proves.


### 2026-12-16 — Google Search Console verification file

- **Branch:** `main`
- **Requested by:** Sasha, mid-flow in Search Console's verify-ownership
  dialog.
- **Status:** File committed and proven to serve. **Verification itself is
  Sasha's click**, and the property may be on the wrong host — see below.

`public/google3513383c8a2c0b4e.html`, holding the one line Google's file
carries: `google-site-verification: <filename>`. Anything in `public/` is
served from the site root, so Google fetches it at
`/google3513383c8a2c0b4e.html`.

**Checked rather than assumed**, because the proxy rewrites GETs: the path is
not in `CACHEABLE`, so it passes straight through. Served a real build and
fetched it — 200, correct body, no rewrite in the log.

**Do not delete it.** Google re-checks periodically and the property is lost if
the file goes.

**The property may be on the wrong host.** Sasha is verifying
`https://www.podtracker.studio/`, while the address bar in his other
screenshots shows `podtracker.studio` without the `www`. Canonical URLs come
from `NEXT_PUBLIC_SITE_URL`, which is set in Vercel and cannot be read from
here, so which host the pages call canonical is unknown. If they are the
apex and the property is `www`, Search Console will verify happily and then
report almost nothing, because Google attributes to the canonical. Raised with
him; the same file verifies both, so adding the second property costs nothing.

---

### 2026-12-16 — The blurry thumbnails were `MediaThumbCard`, not Explore

- **Branch:** `main`
- **Reported by:** Sasha, with two screenshots side by side: an episode page's
  hero cover sharp, the same artwork on `/explore/trending-episodes` soft.
- **Status:** Complete. Sizes verified by arithmetic against each grid's CSS
  and by unit test; the pages are unrendered here (Apple's charts are
  unreachable from this container).

**The earlier fix was aimed at the wrong page.** `/explore` and
`/explore/trending-episodes` are different files, and only the first was
touched. The second renders through `MediaThumbCard`, which hardcoded
`artworkAt(cover, 100)` — a **200px** file — while `.card` on that page is
**200px wide**. At any pixel ratio above 1 that is visibly soft, and the
comparison screenshot made it obvious: the episode hero asks for 300 and gets
600, so it stayed crisp.

**`.media-thumb-cover` is `width: 100%`**, so the image cannot know how wide it
renders — the caller's grid decides. One hardcoded number served every caller,
and it was right for one of them.

`MediaThumbCard` now takes a `size`, defaulting to the old 100, and feeds it to
`artworkSrcSet`. The number matters twice: it picks the file, and it becomes
`sizes`, which the browser **trusts rather than measures** — so a wrong value
there is a wrong choice by the browser.

**Every caller measured against its own CSS**, rather than guessed:

| caller | grid | thumb | was | now |
|---|---|---|---|---|
| `/explore/trending-episodes` | `.card` max 200px | 200px | 200 | **600** |
| `/user/<name>/ratings` | 4 cols, 1120px, 32px gaps | ~244px | 200 | **600** |
| `/user/<name>/next-listening` | 4 cols, 1120px, 40px gaps | ~238px | 200 | **600** |
| `/list/<slug>` | 4 cols, 1120px, 24px gaps | ~250px | 200 | **600** |
| `/home` review thumbs | fixed `80px` | 80px | 200 | **200** |

The home feed was the one genuinely small caller and is unchanged — which is
why the single hardcoded 100 survived this long.

**Verified** by unit test on the helper: `size=100` yields a 200px `src` with a
`200w, 300w, 600w` srcset; `size=150` yields 300 with `300w, 600w`; `size=200`
yields a flat 600 and no srcset, since one candidate is no choice.

---

### 2026-12-16 — Explore's cover thumbnails were soft on dense screens

- **Branch:** `main`
- **Reported by:** Sasha — "the thumbnails are a bit blurry on the top podcasts
  of today page".
- **Status:** Complete. The helper is unit-tested; the page itself is
  unrendered here (Apple's charts are unreachable from this container).

**The pipeline was not broken**, which is worth recording so nobody goes
looking again. Traced the whole path and tested it against seven real Apple URL
shapes: `getPopularPodcasts` rewrites the chart's `artworkUrl100` to 600, and
`artworkAt(url, 150)` brings it to **300**. Every standard shape lands there
correctly.

**300 is simply marginal.** `artworkAt` assumes a pixel ratio of 2, and the
grid is fluid:

| columns | breakpoint | card width | needs at 2x | served |
|---|---|---|---|---|
| 8 | default | ~123px | 246 | 300 |
| 6 | ≤1000px | ~149px | 297 | 300 |
| 4 | ≤?    | ~155px | 310 | **300** |

So it is already short in one band at 2×, and short everywhere past it — which
is the common case on Windows, where 150% display scaling pushes the effective
ratio well above 2. A 300px file in a box that wants 370 reads exactly as
"a bit blurry".

**Fixed with `srcset` rather than a bigger fixed size.** Guessing higher costs
every visitor the bytes so the densest screen is happy, and the 2026-11-18 work
exists precisely because images were 75–80% of every page. `srcset` is the
mechanism for this: the browser knows its own pixel ratio and the box's real
width, and picks. A 1× laptop still downloads the 300.

`artworkSrcSet` offers only sizes from the existing `STEPS` ladder, so no CDN
is asked for a size the site has not been requesting all along — **a 400 step
was considered and rejected**, because Apple's acceptance of an arbitrary size
cannot be checked from this container and a wrong guess breaks every cover.

A host neither resizer understands returns one URL and no srcset, because
offering the same file at two widths tells the browser a lie.

**Verified** by unit test: Explore's grid offers 300w and 600w with 300 still
the default `src`; a cover already at the top step gets no srcset, since one
candidate is no choice; an unresizable host gets one URL; null, undefined and
empty are safe; imgix covers get a srcset too.

**Untouched:** `/explore/top-podcasts` already asks for 250, which lands on 600
for a 200px card — sharp at any ratio, and the helper correctly declines to add
a pointless srcset there.

---

### 2026-12-16 — A show page lists reviews of the show and of its episodes together

- **Branch:** `main`
- **Requested by:** Sasha — "for now put reviews of the show and reviews of
  individual episodes in the same category", after finding show pages empty
  while every episode review sat one click away.
- **Status:** Complete. Verified against a real database; the page itself is
  unrendered here (Apple's API is unreachable from this container).

**The old rule, and why it was there.** A show's reviews were strictly
`podcastId` set and `episodeId` null — a review of one episode is not a review
of the series, and merging them puts "episode 412 dragged" under a verdict on
the whole show. That reasoning is sound, and it is exactly why **each card now
says which episode it was**: with the label the merge is honest, without it it
is the thing the old rule guarded against.

Sasha was told the options and chose the merge. The label is the condition that
makes it safe, not a second opinion.

**A deliberate exception to CLAUDE.md.** Review cards omit the podcast and
episode name on purpose, because the artwork carries it on hover. These cards
show the *author's avatar*, so there is nothing to hover — and on a show page
"which episode" is the one piece of context a reader cannot do without. Raised
before implementing; recorded here so it is not read later as drift.

**The subtle part: two ratings tables.** The tier badge shows the author's
*current* verdict, not what they logged. A review of the show is scored in
`PodcastRating`; a review of an episode in `EpisodeRating`, per episode. The
old loader read only the first, which for a mixed set would have left every
episode review either unbadged or wearing the author's verdict on the entire
series. It now reads both and matches per `(user, episode)`, because one person
can rate two episodes differently.

**Episode pages are untouched.** `subject` is set only for a show target: on an
episode's own page every review is of that episode, so naming it on each card
would be noise.

**Verified** against a scratch Postgres, with the show rated Highly Recommend
and its two reviewed episodes rated Recommend and Don't recommend:

- a show page lists its own review and both episode reviews, and not an episode
  of a different show
- the show's own review carries no label and the show's badge
- an episode review names the episode and links to it by hashed guid
- the two episode reviews keep their own different badges — the bug this
  would have had
- the episode page returns one review, unlabelled, badged from its own rating

**Open:** Sasha mentioned designing a "recent reviews" section. This heading is
still the code's existing "Review" / "Popular reviews", and the order is still
likes-then-recency. If the frame says otherwise, it needs the frame.

---

### 2026-12-16 — Reviews were never rendering on show pages, and lists now link from them

- **Branch:** `main`
- **Prompted by:** Sasha pointing out that his hand-written Joe Rogan list is
  itself an SEO asset and had no route in from the show it is about.
- **Status:** Complete. Verified against a real database; the pages themselves
  are unrendered here (Apple's API is unreachable from this container).

**The bug, and it is mine.** The reviews section on the show page carried a
comment since 2026-11-23 saying it was "gated on there being any rather than on
`HAS_COMMUNITY_DATA`". The *condition* was. **The section was still physically
nested inside `{HAS_COMMUNITY_DATA && (…)}`**, so it has never rendered for
anybody. On 2026-11-23 Sasha asked specifically — "you do push every written
review into the popular review section correct? because right now thats very
important" — and the answer given was yes. It was true of the episode page and
false of the show page.

The wrapper is gone. Both sections it held gate on their own data, and
**this page no longer consults `HAS_COMMUNITY_DATA` at all** — the retirement
CLAUDE.md describes, finished for `/podcast/[id]`.

**"Popular Lists" was the fourth fabrication on these pages**, after the
friends' strip, the popular reviews and the top-rated episodes: Ronnie, JackM
and Bullsfan1991, each linking to `#`. `getListsFeaturingPodcast` replaces it
— lists holding the show *or any of its episodes*, which matters because a list
of "best JRE episodes" holds episodes and never the show itself.

**Why it is worth more than tidying.** A hand-written list is some of the only
content on this site that exists nowhere else, and the only route to one was
its author's profile — a weak path for a reader and weaker for a crawler. A
show page is where somebody already is when they want it, and is a page search
engines already fetch.

**Two headings changed, and one is a divergence from the frame.** The frame
says "Popular Lists"; the section now says "Lists featuring this show", because
with one or two lists on the site "popular" claims a ranking that is not
happening. **Flagged, not silently picked** — one word reverts it. "See all
lists" went with the mock: there is no page listing every list for a show, and
the button never had an `onClick`.

**The top-rated page links back.** `/podcast/<id>/top-rated` and a hand-written
list about the same show answer one query between them, so each now points at
the other — this one ranked by what listeners scored, the list somebody's picks
with their reasons. Sasha pushed back on the framing and was right to: nothing
is penalised for having both, and the real mechanic is narrower (see the reply
in that session).

**Verified** against a scratch Postgres: a list of episodes is found for the
show, so is a list holding the show itself, an unrelated list is not, Next
listening never surfaces, the card carries the slug and the right "+N" when
some items are not shown, an unknown show returns nothing rather than throwing,
and the limit is honoured.

**Not verified: either page on screen.** Both need Apple's API.

---

### 2026-12-15 — "Best episodes of X" was invisible to Google

- **Branch:** `main`
- **Requested by:** Sasha — continue the Google SEO work.
- **Status:** Complete. The sitemap change is verified end to end; the page's
  structured data is not rendered here (Apple's API is unreachable from this
  container).

**The find.** `/podcast/<id>/top-rated` already carried the right title —
*"Best episodes of &lt;show&gt;"* — and a matching description. It was **not in
the sitemap**, and it emitted no structured data. The one page on the site
that answers the exact question Sasha wants to rank for was reachable only by
clicking through from the show page, and only when that page chose to offer
the link.

Everything else was already in better shape than expected: `Review` on review
pages (with `itemReviewed` as a `PodcastEpisode` or `PodcastSeries`),
`PodcastEpisode` and `PodcastSeries` with breadcrumbs, `ItemList` on lists.
Nothing needed redoing.

**Two changes.**

1. **`ItemList` on the top-rated page** — the ranking stated in the form a
   crawler reads: which episodes, in what order, at which URLs. Rendered only
   when there is something to describe, because a list announcing itself as a
   ranking of nothing is worse than no markup. Episodes with no resolvable page
   are skipped rather than listed without a `url`, and `position` comes from
   the rank they are actually shown at, so a skipped row leaves no hole.
2. **The page in the sitemap**, at priority **0.8** — higher than the show page
   itself, because "best episodes of &lt;show&gt;" is a question people type and
   this is the only page anywhere that answers it from listener ratings.

**The floor is two rated episodes, and it had to match exactly.** The show page
offers the link at `ratedEpisodeCount >= 2`; listing a page the site itself
will not link to would advertise a ranking of one. Done as a database
`groupBy … having count >= 2` rather than counting in memory, which would pull
every rated episode of every show back to tally it. Prisma rejects `take`
without `orderBy` on a `groupBy`, so there is one — the order is irrelevant
to a sitemap.

**Verified** against a scratch Postgres seeded with four shows — three rated
episodes, exactly two, only one, and none:

- only the first two are listed
- the sitemap's floor returns exactly the set `countRatedEpisodes(id) >= 2`
  does, so the sitemap and the link can't drift
- **two ratings on one episode is still one rated episode** and does not push a
  show over the floor
- and through a real build: the sitemap serves both URLs at priority 0.8, and
  the under-floor shows appear nowhere in it

**Still outstanding, and the first one is the big one:**

- **Search Console is not set up.** Sasha downloaded the verification HTML file
  and never sent its name. Until it exists, nothing here is measurable —
  indexed pages, queries, impressions and position are all invisible.
- **Lists are not linked from show pages.** A list about a show should be
  reachable from that show's page; right now the only path in is a profile.
- **No Open Graph image anywhere.** Shared links show no picture.

---

### 2026-12-15 — The bell now knows about likes and comments

- **Branch:** `main`
- **Requested by:** Sasha, after asking whether a like notifies anyone. It did
  not: `NotificationType` held `FOLLOW` and `FRIEND` and nothing else, and the
  follow route was the only file in the codebase that wrote a notification.
- **Status:** Complete. Verified against a real database, and the migration
  verified applying during a production build.

**Four events, two new kinds.** `LIKE` and `COMMENT`, each covering a review or
a list — one enum value rather than four, because the target has to be stored
anyway to build the link, so `logEntryId` / `listId` is what distinguishes
"liked your review" from "liked your list".

**Typed foreign keys, not an opaque `targetId`.** Both are real columns with
`ON DELETE CASCADE`, which is the point: **deleting a review takes its
notifications with it**, so the bell can never offer a link to a 404. Indexed,
or that cascade scans every notification to delete one review's.

**`notify()` in `notifications.ts`, and it cannot throw.** This is the lesson
from 2026-11-14 written down as code: the follow route once had its
notification insert inside the same transaction as the follow, the table did
not exist in production, and the *follow* silently rolled back. Every writer
now does its own work first and then calls `notify`, which swallows and logs.

It also refuses two things on its own:

- **Acting on your own work.** Liking your own review is allowed; being told
  about it is not.
- **Repeats within 24 hours**, the same window the follow route uses. Unliking
  and reliking in a loop cannot fill somebody's bell.

**Wording and destination are decided server-side**, in `getNotifications`.
The bell cannot know whether a `LIKE` was on a review or a list without
re-deriving it from which id is null, so it no longer tries: it renders
`n.text` and links `n.href`. A list link uses the **slug**, since `/list/<id>`
only redirects and a notification should not spend a hop.

**Unliking and deleting a comment stay silent.** "X liked your review" was true
when it was written; retracting it later would read strangely.

**Verified** against a scratch Postgres — 9 checks: a like notifies the author
with the right wording and link, a self-like does not, five repeat likes stay
one notification, a comment on the same review is its own entry, list events
say "list" and link to the slug, the unread badge counts only for the
recipient, deleting the review and deleting the list each cascade their
notifications away, and a `notify` with no target writes nothing.

**And the deploy path**: a database without this migration, built with
`VERCEL_ENV=production`, applied it during the build and compiled — the enum
went from two values to four and both columns appeared. `ALTER TYPE … ADD
VALUE` is safe inside Prisma's transaction on Postgres 12+ as long as the new
value is not used in the same transaction, and nothing in the migration writes
a row.

**Not verified: the popup on screen.** It needs a signed-in session with real
notifications, which this container cannot produce.
### 2026-12-06 — Self-host every web font; no more Google Fonts

- **Branch:** `main`
- **Requested by:** Phillip — host all fonts on our own domain and remove every
  link to fonts.googleapis.com / fonts.gstatic.com.
- **Status:** Complete; verified with `next build && next start`.

**What changed**

- The seven `next/font/google` calls in `layout.tsx` are gone. The fonts they
  loaded — PT Serif Caption, Roboto, Londrina Solid, and the theme fonts DM
  Sans, Nunito, Fraunces, Space Mono — are 31 `.woff2` files (652 KB) in
  `public/fonts/<font>/`, served at `/fonts/…`.
- `src/app/fonts.css` holds 56 `@font-face` rules and sets `--font-display`,
  `--font-body`, `--font-rating`, `--font-pt-serif`, `--font-dm-sans`,
  `--font-nunito`, `--font-fraunces`, `--font-space-mono` on `:root`. Those
  used to come from classes next/font put on `<html>`; the `className` there is
  gone. `theme.ts`'s `html:root` override still outranks them.
- Preloads (`FONT_PRELOADS` in `layout.tsx`, via React's `preload()`): the
  latin files of PT Serif Caption and Roboto — the same two next/font
  preloaded. Dynamic pages send them as a `Link:` header, cached pages as a
  `<link>` tag; once each.
- `next.config.ts`: `/fonts/*` is `public, max-age=31536000, immutable`.
- `proxy.ts`: matcher skips `/fonts/` and `.woff2`, otherwise every font
  request would have run a Supabase session check.

**Files touched**

| File | Change |
| --- | --- |
| `public/fonts/**` | Added — 31 font files, content hash in each name |
| `src/app/fonts.css` | Added — `@font-face` rules, fallbacks, font variables |
| `src/app/layout.tsx` | Modified — next/font/google removed; preloads added |
| `next.config.ts` | Modified — immutable cache header for `/fonts/*` |
| `src/proxy.ts` | Modified — matcher excludes fonts |
| `src/lib/theme.ts` | Modified — comment only |
| `CLAUDE.md` | Modified — Fonts section describes self-hosting |

**Why**

Worth knowing: visitors were already never talking to Google. `next/font/google`
downloads fonts at **build** time and serves them from `/_next/static/media`.
What depended on Google was every build, and the font files could change
under us between builds. Now neither is true.

The files and CSS were produced by running Next's own Google loader
(`node_modules/next/dist/compiled/@next/font/dist/google/loader.js`) once, so
they match what builds were producing: **every** subset (latin-ext, cyrillic,
greek, vietnamese…) with its `unicode-range`, not only latin — `subsets:
["latin"]` only ever controlled preloading. Dropping the others would render
accented and non-Latin podcast titles and reviews in a system font. The
"… Fallback" faces (Arial / Times New Roman with Next's size-adjust metrics)
are copied too, so text doesn't shift while fonts load.

Rejected: `next/font/local`. It cannot give individual files a
`unicode-range`, so it could only have kept every subset by making browsers
download all of them, or kept latin only.

**Follow-ups**

- None. Not done visually side-by-side in a browser; verified instead that the
  served CSS has all 56 rules pointing at `/fonts/`, the files return 200 as
  `font/woff2`, and the build output and pages contain no Google font URLs.

---

### 2026-11-30 — Telling search engines which "Podtracker" this is

- **Branch:** `main`
- **Prompted by:** Sasha — Hacker News outranks podtracker.studio for
  "podtracker".
- **Status:** Complete and verified in the served HTML.

**The name is contested, and that is the real finding.** A search for
"podtracker" returns a 2011 SourceForge project called PodTracker, a
"Podcasts Tracker" iPhone app, `pod-store`, and **Podtrac** — an established
podcast analytics company whose name is one letter away. podtracker.studio is
not in those results at all. This is not a tagging problem; it is a new domain
competing for a word several older things already own.

**What was missing: `sameAs`.** The site-wide `Organization` had a name, a URL,
a logo and a description — and nothing connecting the domain to Podtracker's
own accounts. `sameAs` is how a search engine is told that podtracker.studio,
the X account, the Instagram and the TikTok are **one entity** rather than four
pages that happen to share a word. With a contested name, having an entity to
attach the name to is most of the battle.

`src/lib/socialLinks.ts` now holds the four URLs and both the footer and the
schema read it. Shared on purpose: a `sameAs` pointing somewhere we do not
control is a false claim about identity, and worse than claiming nothing — so a
profile removed from the footer must stop being claimed in the schema in the
same edit. Only the icons stayed in the footer, since the schema has no use for
them.

**Verified** in the served HTML: the `Organization` carries all four URLs under
`sameAs`, and the footer still renders all four links.

**Not added: YouTube.** Sasha has a channel, but it is his personal one and the
URL is not in the repo. A `sameAs` has to be an account we actually control
under this name, so it waits for him to say which.

---

### 2026-11-30 — List slugs, re-landed

- **Branch:** `main`
- **Requested by:** Sasha, once migrations run on the production build.
- **Status:** Complete. **Verified by simulating the actual deploy** — see
  below. No command to run; the migration applies itself.

Restores `fbb6964`: `List.slug`, `/list/<slug>` as the advertised address, and
`/list/<id>` permanently redirecting to it. The reasoning is all in that
entry and unchanged.

**What is different this time is the deploy, not the code.** The first attempt
went out with the migration unapplied and took the list pages down. With
`migrate-on-deploy` in the build, the column exists before the code that reads
it is built, so there is nothing to remember and no window to be broken in.

**Three conflicts from the revert-of-the-revert**, all resolved toward the
slug version now that slugs exist again:

- The `PATCH` route's doc comment goes back to "the slug is deliberately not
  touched", which is the accurate reason a rename is safe.
- Its `revalidatePath` goes back to the **slug** path. The slug URL is the one
  that gets cached, so revalidating `/list/<id>` would clear a copy nobody is
  served.
- The edit form's header comment keeps both points: the description is the only
  prose on the page a crawler can read, *and* the title is safe to improve
  because the slug is permanent.

The `/list/create` exclusion in `CACHEABLE`, kept by hand during the revert,
survived intact.

**Verified by reproducing the deploy exactly** — a database holding every
migration *except* this one, seeded with the real list id Sasha had shared,
then `npm run build` with `VERCEL_ENV=production`:

- the build applied `20261129000000_add_list_slug` itself and then compiled
- the column went from absent to present, and the list backfilled to
  `the-best-joe-rogan-podcast-episodes`; the watchlist's slug stayed null
- `/list/cmx28xcw0000c08jx73y5d3t5` → **308** →
  `/list/the-best-joe-rogan-podcast-episodes`
- the slug URL 200s with the right title, canonical and `ItemList`
- `/list/create` 200s, a nonexistent slug 404s
- `/user/Sasha(Co-founder)/lists` — the page that broke — 200s
- no Prisma error anywhere in the server log

**Still unknown:** whether the missing column was ever the real cause of
yesterday's outage. Nothing was ever read out of Vercel's logs. It does not
block this, since the column now exists before the code ships either way, but
if the lists page misbehaves again the logs are still the place to look.

---

### 2026-11-30 — Migrations now run as part of the production build

- **Branch:** `main`
- **Requested by:** Sasha, asking where the build-command change goes, after
  today's outage.
- **Status:** Complete and verified in every branch, including a real
  `npm run build` that caught a database up and then built.

**What this closes.** The code and the database were two halves of one change
travelling separately: a push deploys itself within a minute, a migration
waited for somebody to run a command. Everything in between — code live,
column missing — is a broken site. That is what `List.slug` did on 2026-11-29.
The commit message said to migrate first; Vercel does not read commit
messages. Twice in two weeks, the only thing between working and broken was
somebody remembering.

`"build": "node scripts/migrate-on-deploy.mjs && next build"`. The schema is
updated before the code that needs it is built, in the same step, and **a
failed migration fails the build**, so code that would have errored never goes
live — the site keeps serving the previous version instead.

**Why a script and not `prisma migrate deploy && next build`.** Vercel builds
preview deployments too, from any branch, and they share this project's single
database. The plain one-liner would let a half-finished branch reshape
production. The script reads `VERCEL_ENV`:

- **No `VERCEL_ENV`** (a laptop): skip. `npm run build` behaves exactly as it
  did, and does not quietly reshape whatever database `.env` points at — which
  on at least one machine here is still Neon.
- **Preview or development:** skip. A preview whose branch adds a column will
  fail on the pages needing it, which is right: a branch must not migrate the
  live database.
- **Production:** apply, and stop the build if it fails.
- **Production with no `DATABASE_URL`:** refuse. Building against an unknown
  database is how the wrong one gets migrated.

Same rule as `/api/visit`, which also refuses to act outside production,
because local and preview runs share the real database.

**Verified**, each branch and then the whole thing:

- laptop / preview / development all skip, exit 0
- production with no `DATABASE_URL` exits 1
- production with an unreachable database exits 1 — fails closed
- production against a database one migration behind applied
  `20261121010000_add_visit_analytics`, and the `Visit` table existed
  afterwards where it had not before
- a real `npm run build` with `VERCEL_ENV=production` applied the migration and
  *then* compiled; the same command without `VERCEL_ENV` skipped and compiled

**What this does not do.** Migrations now run with no human looking at them.
That is the trade, accepted deliberately: the realistic risk here is another
outage, not a rogue migration, and the ones written in this repo are reviewed
when they are written rather than when they are applied.

**Consequence worth remembering:** the slug work can now be re-landed as an
ordinary push. The migration will apply itself on the production build.

---

### 2026-11-30 — Editing a list, re-landed without the slug dependency

- **Branch:** `main`
- **Requested by:** Sasha, once the revert brought the site back: "you gotta
  still add the edit list".
- **Status:** Complete. Verified against a database with **no `slug` column**,
  which is the state production is in. The form itself is still unseen on
  screen — it only renders for a signed-in owner.

**The edit form never needed slugs.** It was reverted on 2026-11-30 only
because it was built on top of the slug commit and borrowed `listPath` for one
`revalidatePath` call. That is the whole dependency, and it is gone: the
revalidate target is `/list/<id>` directly.

So this is the same feature — `PATCH /api/lists`, the owner-only "Edit details"
button under the byline, title and description — standing on its own.

**A rename still never moves the page**, and for a simpler reason than before:
the URL *is* the id. When the readable slugs land again that stays true, since
a slug is minted once and deliberately not re-derived on rename.

**Verified** against a scratch Postgres with the slug column absent:

- another user's edit updates nothing (the `userId` is in the `where` of the
  `updateMany`, so a forged `listId` cannot reach somebody else's list)
- Next listening is excluded
- the description saves, reads back, and can be cleared
- renaming changes the title and leaves the URL alone
- signed out, the list page is 200 with no "Edit details" anywhere, and
  `PATCH /api/lists` answers "Not logged in."
- no Prisma error in the server log

**Unchanged and still open:** the slug work itself is still reverted, waiting
on the real error from Vercel's logs to confirm whether the missing column was
ever the cause.

---

### 2026-11-30 — Reverted the list slugs to get the site back

- **Branch:** `main`
- **Why:** Sasha reported "Your lists" still failing after the migration
  advice, and said it is *specifically* that page. The site had been down long
  enough; service first, diagnosis after.
- **Status:** Reverted and verified. **The cause is not confirmed** — see
  below.

**What was reverted:** `fbb6964` (list slugs) and `522c80a` (the edit form,
which depends on them). Kept: `2756492` (ItemList structured data, the title
fix, list pages in the signed-out cache) and `4417a44` (the error page).

**Verified against a database with no `slug` column**, which is the state
production is in: the lists page renders the Joe Rogan list, `/list/<id>`
loads, `/list/create` is reachable, and the server log holds no Prisma error
at all.

**The `/list/create` exclusion was kept by hand.** Reverting `fbb6964` removed
the `(?!create$|new$|edit$|index$)` lookahead from `CACHEABLE`, but the caching
it guards arrived with the SEO commit, which stays. Without it that page is
rewritten into a lookup for a list called "create" and 404s.

**My diagnosis may have been wrong, and that is worth recording.** The missing
`List.slug` column reproduced the exact failure on the exact URL, and applying
the migration fixed it locally — but it should have broken `/list/<id>` and
list creation just as hard, and Sasha reports it was specifically the lists
page. Either the other pages were failing unnoticed, or something else is
going on. The revert makes the site work under both, which is why it was the
right move before knowing.

**Still needed to re-land this properly:**

1. The real error from Vercel's logs for that request. If it says
   `The column List.slug does not exist`, the diagnosis was right and this
   re-lands the moment the migration is confirmed applied **to Supabase** —
   `npm run check:env` first, since a stale `.env` pointed at Neon would report
   success while changing nothing.
2. If it says something else, that is the actual bug and the slug work was a
   bystander.

**The underlying problem is unchanged.** `"build": "next build"` with
hand-applied migrations means any schema-dependent deploy has a window where
the site is broken, held open only by someone remembering. Twice in two weeks
now.

---

### 2026-11-30 — The slug deploy took the site down, and the error page blamed Apple

- **Branch:** `main`
- **Reported by:** Sasha, with a screenshot of `/user/Sasha(Co-founder)/lists`
  showing "This page didn't load".
- **Status:** Cause confirmed by reproduction. **The fix is to run the
  migration** — see below. The misleading error copy is fixed in code.

**What happened, and it was avoidable**

Yesterday's slug work shipped code that selects `List.slug` together with the
migration that adds the column. Vercel deployed the code; the migration is
applied by hand and had not been run. Every query touching `List` then failed
with `The column List.slug does not exist in the current database` — the lists
page, `/list/<id>`, the sitemap, the add-to-list picker.

The change log entry and the commit message both said the migration had to go
first. **Saying so is not a safeguard.** With `"build": "next build"` and
migrations applied by hand, any schema-dependent deploy has a window where the
site is broken, and the only thing standing in it is someone remembering.

**Reproduced exactly** before changing anything: a scratch database with every
migration *except* `20261129000000_add_list_slug`, the real build, and the URL
from the screenshot — `ColumnNotFound`, same error page. Applying the migration
fixed it, backfilled `best-joe-rogan-episodes`, and `/list/l1` then 308'd to
the slug.

**The error page named the wrong cause**

`src/app/error.tsx` stated that Apple or a show's feed had not answered in
time. That is true on a podcast page and nowhere else — and the page that broke
makes no outside request at all. An error message naming the wrong cause is
worse than one naming none: it sends whoever reads it to look in the wrong
place, which is exactly what happened here.

It now names the possibility rather than asserting a cause, and still says the
useful part: press it again.

**Worth knowing before trying to scope this by segment.** The first attempt was
an `app/podcast/error.tsx` keeping the Apple wording where it is accurate. It
never fires: a signed-out visitor renders under `/cached/[...path]`, so the
nearest boundary to a failing podcast page is the root one. Scoping by segment
would have shown two different messages for one failure depending on whether
the reader was signed in. Deleted, and recorded in the file.

**Still open — the thing that would actually prevent this**

Nothing enforces migration-before-deploy. `prisma migrate deploy` in the build
command would, at the cost of running migrations automatically on every deploy,
which is a real trade and Sasha's call. Raised, not done.

---

### 2026-11-29 — Editing a list's title and description

- **Branch:** `main`
- **Requested by:** Sasha, straight after the slug work — the description is
  the only prose on a list page a search engine can read, and until now it
  could only be set at creation. Improving it meant rebuilding the list at a
  new URL.
- **Status:** Complete. Ownership and slug stability are tested against a real
  database; **the form has not been seen rendered** — it only appears for a
  signed-in owner, and this container has no Supabase session.

**`PATCH /api/lists`**, taking `listId` and either field. The `userId` sits in
the `where` of an `updateMany`, so a forged `listId` updates nothing rather
than somebody else's list, and `isWatchlist: false` keeps Next listening out of
it. Ordinary `guardWrite` bucket, not the small `lists-create` one: an edit is
a single UPDATE with none of the Apple lookups that make creation expensive —
which is what that bucket's own comment already said it was for.

**The slug does not move when the title changes.** This is the payoff of
minting it once: a title can be rewritten as often as it likes — in the
heading, the `<title>` tag and the structured data — without breaking a single
link. Deriving the URL from the title on every read would have made every
rename a broken link.

**`revalidatePath` on both the real and the `/cached` path.** The signed-out
copy is cached for five minutes, so without it an owner would be told their fix
was live while every visitor, and every crawler, still saw the old text — which
defeats the entire reason for editing the description.

**Verified** against a scratch Postgres: another user's PATCH updates nothing,
the watchlist is excluded, the description saves and reads back, a rename keeps
the slug *and* the old URL serves the new title, and a description can be
cleared again.

**Not from a Figma frame** — there is none. The fields are
`createList.module.css`'s, copied so the two read as one feature, and the
buttons use the documented tokens. Worth a look.

---

### 2026-11-29 — Readable URLs for lists

- **Branch:** `main`
- **Requested by:** Sasha, after the SEO audit: `/list/cmx28xcw0000c08jx73y5d3t5`
  carries none of the words anybody searches for, and nobody links to or trusts
  a URL made of random characters.
- **Status:** Complete and verified against a production build.
  **⚠ The migration must be applied BEFORE this deploys** — see below.

**The shape**

`List.slug`, unique and nullable, minted once from the title at creation.
`/list/<slug>` is the address advertised everywhere; `/list/<id>` still
resolves and **308s** to the slug, so every link shared before today keeps
working and hands its credit to the canonical URL. A 307 would ask search
engines to keep crediting the id, which is the thing the slug exists to stop.

**A slug never changes.** There is no way to rename a list in the app, so it
cannot go stale. If renaming is ever added, the slug must not follow the new
title: a changed URL is a broken link everywhere it was shared.

Null for a watchlist, which has no page of its own — its URL redirects to the
owner's profile. Postgres allows any number of NULLs under a unique index.

**Two slug generators that must agree**

The migration backfills existing lists in SQL; `listSlug.ts` slugs everything
created afterwards. They have to produce the same answer for the same title,
and getting there took two rounds of the tests catching real divergence:

- SQL gave `caf-cr-me-na-ve` where TypeScript folded accents to
  `cafe-creme-naive` → added a `translate()` of the Latin-1 accents to the
  migration.
- Then the reverse: NFKD does **not** decompose `æ`, `œ`, `ß`, `ø` or `đ`,
  because each is its own letter rather than an accented form of one. So
  TypeScript gave `bjork-uvre-stra-e` where SQL gave `bjork-oeuvre-strasse` →
  added an explicit `LIGATURES` table.

Both now agree on every awkward title tested. The two lists are cross-referenced
in comments; **changing one without the other means the same title gets two
different URLs depending on when it was created.**

**`create` is a reserved slug.** `/list/create` is a real page, and a list
slugged `create` would be unreachable behind it. `slugify` rewrites the
reserved names to `create-list` and so on. The proxy needed the same exclusion
— adding `/list/<segment>` to `CACHEABLE` had rewritten `/list/create` into the
cached list route; `(?!create$|new$|edit$|index$)` keeps it out. Spelled out
rather than imported, because `listSlug.ts` pulls in the database client, which
must not reach the proxy bundle.

**`listPath(list)` takes a required `slug`**, not an optional one. Optional let
a caller that forgot to select the column typecheck cleanly and quietly emit id
URLs — which is exactly the failure it exists to prevent. Making it required
immediately caught the create route, whose `select` returned only `id`.

**Verified against `next build && next start`**, which is the only way these
routes tell the truth — `next dev` reported 200 for a redirect *and* for a
missing list, both wrong:

- `/list/l1` → **308** → `/list/the-best-joe-rogan-podcast-episodes`
- The slug, a numbered duplicate, and an accented slug all 200
- A nonexistent slug 404s
- `x-nextjs-cache: HIT`, `s-maxage=300` on the slug URL
- Unit tests: slugify matches the SQL backfill on every awkward title, caps at
  60 without a trailing hyphen, reserves the route names; `uniqueListSlug`
  numbers past taken slugs; `listPath` falls back to the id.

**Ruled out, not a regression:** `/list/create` 404s in a production build in
this container — but it does so on an unmodified checkout too (confirmed by
stashing and rebuilding). It is an artifact of the fake Supabase credentials
here, since the page prerenders a `redirect("/login")`.

**Applying it**

`prisma migrate deploy`, or `docs/apply-list-slug-by-hand.sql` for the SQL
Editor, which carries the migration plus its `_prisma_migrations` row with the
real checksum.

**This must happen before the code deploys.** The app selects `List.slug`;
without the column, every list page, the sitemap and list creation fail.

---

### 2026-11-29 — SEO for list pages: structured data, a title that leads with the list, and the crawler's copy

- **Branch:** `main`
- **Requested by:** Sasha, about his "Best Joe Rogan Podcast Episodes" list —
  how to make a specific list findable.
- **Status:** Complete and verified end to end against a local render.

**The foundation was already sound**, which is worth recording so nobody
rebuilds it: lists are in `sitemap.ts` (priority 0.5, watchlists excluded),
`robots.ts` allows them and announces the sitemap, and `generateMetadata`
already set a title, description, canonical and Open Graph.

**The real problem is that the page has almost nothing for a crawler to read.**
Item titles appear only as `alt` text and inside the `media-thumb` hover popup
— a deliberate design decision (CLAUDE.md: review cards omit the names, the
artwork carries them on hover) and not one to undo for SEO. But it means a page
titled "Best Joe Rogan Podcast Episodes" contains no visible text saying which
episodes.

**`ItemList` structured data is the answer that changes nothing visually.** The
list page now emits schema.org `ItemList` — every item by name and resolved
URL, `numberOfItems`, the author as a `Person`, and `itemListOrder` *only* when
`isRanked`, since an unordered list claiming an order is worse than one that
says nothing. All items, never the filtered view: the filter is a query string
and the canonical URL is the whole list.

**The title now leads with the list's own name.** It was `<list> — a list by
<owner> · Podtracker`; that byline sat between the words somebody searched for
and the brand, pushing both toward Google's ~60-character cut. The author moved
to the description and the structured data, which is where a byline belongs.

`listDescription` is shared by the metadata and the structured data, so the two
cannot drift — a page whose `ItemList` describes it differently from its own
meta tag makes a crawler choose between them.

**`/list/<id>` joins the signed-out cache.** Googlebot is a signed-out visitor,
so every crawl was hitting the database. Added to `CACHEABLE` and to the
`resolve` in `cached/[...path]`, per the procedure in CLAUDE.md. Safe because
lists have no privacy flag — there is no `isPrivate` on the model, every list
is public, and watchlists redirect and are already `noindex`. The `media`
filter is a query string, and a request carrying one is never rewritten.

**Verified** on a local render with a seeded three-episode Joe Rogan list:

- `<title>The Best Joe Rogan Podcast Episodes · Podtracker</title>`
- The `ItemList` block carries all three episode names and their resolved
  episode URLs, with the ranked order declared.
- `/cached/list/<id>` renders, the proxy really does rewrite a signed-out
  request to it, and `?media=episodes` still bypasses it.

**Not done, deliberately**

- **The URL is a cuid.** `/list/cmx28xcw…` carries none of the words anybody
  searches for. A slug would be the single biggest structural improvement left,
  and it is a migration plus redirects for every existing link — its own piece
  of work, and Sasha's call.
- **No Open Graph image.** A shared list shows no picture. A generated card
  from the list's cover art is a real piece of work, not a line.

---

### 2026-11-29 — Why cover art loaded inconsistently: nothing told the browser where it came from

- **Branch:** `main`
- **Requested by:** Sasha — "can you improve loading time for the images, it's
  pretty inconsistent".
- **Status:** Complete. Typecheck, lint and `next build` pass; the hint
  mechanism is unit-tested. **No real-network measurement was possible** — see
  below.

**The sizing work was already done, so this is a different problem**

`artworkAt` (2026-11-18) already requests covers at the size they are shown, as
WebP, and the stylesheets fix the boxes so nothing shifts. The remaining
complaint was *inconsistency*, which is a different symptom from slowness and
has a different cause.

**Nothing on any page named the image hosts.** Covers come from whichever CDN
the publisher uses, and the first mention of that host was the first `<img>`
tag. So every visit paid DNS, TCP and TLS to a cold origin before a single
image byte moved — about 100–300ms cold, nothing at all warm. That gap *is* the
"sometimes fast, sometimes slow" shape. Within one browsing session the
connection stays warm and everything feels fine; come back later and it does
not.

- `artworkOrigin` in `artwork.ts` + `CoverHints` — a `preconnect` for the
  origin of the art actually about to be rendered. Taken from the data, not
  hardcoded, because Apple, imgix and the feed hosts are all in play. **Capped
  at two origins**: each preconnect holds a handshake open, so hinting at every
  host in a mixed grid costs more than the waiting it saves.
- Show and episode pages also `preload` the hero cover. It is the largest thing
  on the page and what the page is judged on, so it starts before the rest of
  the document is parsed.
- Uses `ReactDOM.preconnect`/`preload`, which is what this version of Next
  documents (generate-metadata.md, "Resource hints") — it deduplicates and
  emits into `<head>` during the server render rather than at hydration.

**Explore's top row was lazy, and it is the first thing on the page**

Every image in the codebase carried `loading="lazy"` — 46 of them, with no
exceptions. For anything below the fold that is right. For the Top podcasts
grid, which is the first content on `/explore`, it is the slowest possible
choice: a lazy image is deferred until layout instead of being found by the
preload scanner. The first 8 are now `eager`; everything past them is unchanged.

The show and episode heroes turned out **not** to have this problem despite
being marked lazy — `.coverGlow` renders the same URL eagerly behind the cover,
so the fetch was already starting. Left alone rather than "fixed".

**Verified**

The hint mechanism is unit-tested through `react-dom/server`: the hints really
do appear in the server-rendered HTML, the origins dedupe, the cap holds at
two, and local paths, nulls and junk produce nothing.

**Not measured.** This container cannot reach any image CDN, so there is no
before/after number. The reasoning is sound and the mechanism is proven, but
whether it is worth 100ms or 300ms on real connections is unknown. Lighthouse
on the deployed site, cold, is what would settle it.

**Left alone, worth knowing**

- `/api/avatar/<id>` **307s to the default picture** for anyone without one, so
  a profile showing twelve avatarless people costs twelve redirects on a cold
  cache before one image is served. Fixing it means knowing which users have a
  picture without selecting the column, which the route avoids on purpose.
- `artworkAt`'s size steps are `100/200/300/600`. A 180px cover asks for 600
  because there is no step between 300 and 600. A 400 step would cut that image
  to about 44% of its pixels — but Apple's acceptance of an arbitrary size
  cannot be checked from here, and a wrong guess breaks every cover on the
  site, so it was not changed.

---

### 2026-11-29 — Friends' activity and Your Friends, reading `Follow` instead of inventing people

- **Branch:** `main`
- **Requested by:** Sasha — "now that we have following setup, can you implement
  the feature we originally built where you can see what the people you follow
  said on the episode and the friends section on the profile right underneath
  the next listening and ratings distribution", with the show-page Figma frame
  and the Your Friends strip attached.
- **Status:** Complete. Typecheck, lint and `next build` pass; the queries are
  tested against a real Postgres. **Nothing has been seen rendered** — see
  below.

**What it replaces**

Another fabrication, the third found this month. `friendsActivity` on the show
page was four hardcoded objects with `/default-avatar.webp` faces, invented
tiers, and a "Read review" link pointing at `episode/1109` whatever show you
were on — all behind `HAS_COMMUNITY_DATA`, so nobody ever saw it. The profile's
"Your Friends" existed only in the `sasha` demo branch as eleven copies of the
default avatar.

**What is there now** — `src/lib/friendsActivity.ts`

- **Show page**: real strip, gated on `friendsActivity.length > 0` rather than
  the global flag, following the retire-section-by-section pattern. Faces link
  to profiles; "Read review" goes to the actual review.
- **Episode page**: the section it never had. This is where it matters most —
  "is this one worth it" is the question the site exists to answer — and it
  needed the CSS porting into `episode.module.css`.
- **Profile**: "Your Friends" on real accounts, under the distribution /
  Next listening / Calendar grid as asked. Deliberately **outside** the
  `hasActivity` gate: following people is not the same as having rated
  something, and a profile with friends and no ratings should still show them.

**A frame/code disagreement worth a decision**

The Figma frame titles the section **"Friends' activity"**, but Sasha asked for
"what the people you follow said". Those are different sets here — `Friends` in
this codebase means a **mutual** follow (`userFollow.ts`, Sasha 2026-11-14:
"friends is only when two people follow each other").

Implemented as **people you follow**, one-way included, because that is what was
asked for and because requiring mutual would show almost nobody at two users.
The heading still says Friends'. **Either the heading or the rule should change
— flagged, not silently picked.**

The profile's "Your Friends" *is* mutual, because it sits beside a Friends count
that already means mutual and the two must agree.

**Other decisions**

- **A rating is required to appear.** The frame draws a tier label under every
  face, so someone with a review and no rating has nothing to put there, and
  inventing a label-less variant would be inventing design. Reviewing goes
  through the rating popup anyway, so it costs almost nobody.
- `.friendRatingTag.didnt` added — the fifth tier was missing, because the four
  hardcoded faces happened never to use it. A real follow can rate anything.
- Avatars go through `avatarSrc`, never `User.avatarUrl`: that column holds a
  data URI of up to several MB. See avatar.ts.
- **No caching leak.** The strip is per-viewer, and the cached copies of these
  pages render with `cookies()` empty under `force-static`, so a signed-out
  visitor gets no strip and nobody's follows can end up in everyone's page.

**Verified**

Against a scratch Postgres with the real migrations, seeded with a viewer, two
one-way follows, one mutual, and a stranger. Seven checks, including the two
rules that a typecheck cannot catch:

- **An episode review does not surface as a review of the show** (the
  `episodeId: null` rule `subjectReviews` also follows).
- **Your Friends is the mutual overlap**, and a one-way follow in either
  direction is not a friendship.

`loadFriendsActivity` is exported for this: the public wrappers resolve the
viewer through `getCurrentUser`, so they return `[]` in a harness.

**Hovering a face names the person** (added the same day, on Sasha's ask). The
site's existing tooltip — the one the ratings bars and the diary calendar use —
copied from `profile.module.css` into the two podcast stylesheets rather than
drawn fresh, so a hover looks the same everywhere. The native `title` attribute
it replaces was a one-second delay and unstyled; `alt` still carries the name
for screen readers.

**Verified on screen, finally.** The profile page needs no Apple data, so a
scratch Postgres with three mutual friends and one `next dev` was enough to see
it: three avatars under "Your Friends", and hovering the second shows "Clark
Ma" in the dark pill at full opacity. Screenshot in the session.

**Known, not fixed:** the tooltip sits above the avatar, so on the profile it
overlaps the "Your Friends" heading while hovering — the row sits close under
it. That is how the site's tooltip already behaves elsewhere, and moving it is
a design call. Raised rather than changed.

**Still not verified: the show and episode strips.** Those pages need
`itunes.apple.com`, which this container cannot reach, so neither has been seen
on screen — though both use markup and CSS copied verbatim from what was
checked. And there is no data to render them with until two accounts follow
each other and rate something.

---

### 2026-11-27 — Rating while signed out no longer dead-ends at "Not logged in."

- **Branch:** `main`
- **Requested by:** Sasha, asking how to get visitors to make a profile. The
  answer turned out to be a funnel bug rather than a persuasion problem.
- **Status:** Complete. Typecheck, lint and `next build` pass; the stash logic
  has unit coverage. **The live flow is unverified** — see below.

**What was happening**

`RatingWidget` renders its Rate button unconditionally, with no signed-in
guard. So a signed-out visitor could open the popup, pick a tier, submit — and
`/api/rate` answered 401, which the widget displayed as the bare words **"Not
logged in."** before putting the old rating back. No link, no offer of an
account, choice discarded.

That is the worst place on the site to lose somebody: they had already decided
and already clicked. Some share of the 119 recorded visits may have hit it, and
nothing records that they did.

**What it does now**

A 401 is treated as somebody who wants an account rather than an error to
report. The popup offers *"Create an account to save your **Highly Recommend**
rating"* with Create account / Log in, and the account becomes the thing that
preserves their work instead of a toll gate in front of it.

- `src/lib/pendingRating.ts` (new) — the stash, in **`localStorage`, not
  `sessionStorage`**: signup normally needs an email confirmation, and a mail
  client opens the link in a *new tab*, which gets empty session storage.
  `VisitTracker` can use session storage because losing a visit id costs
  nothing; losing this would defeat the point.
- `src/components/PendingRatingApplier.tsx` (new) — mounted on `/home`, which
  every route into a session lands on (signup, login, and
  `/api/auth/confirm`, which redirects there). Saves the rating, then
  `router.replace`s to the page they picked it on, so they arrive back where
  they were with the rating showing.
- `RatingWidget` stashes **only when the offer is taken**, not when the 401
  arrives, so closing the popup leaves nothing behind for a later signup to
  apply to a tier somebody thought better of.

**Deliberate choices**

- **One hour expiry.** A rating appearing on a profile days later, with no
  memory of choosing it, is worse than losing it.
- **`returnPath` must be a single-slash path**, or it falls back to `/home` —
  it is handed to the router, and `//evil.example` is a URL, not a path.
- **On a server refusal the stash is dropped, on a network failure it is kept.**
  A 404 for an episode the feed dropped will never start working, and silently
  re-posting a write on every visit to `/home` is worse than losing one rating.
- Every storage access is wrapped; private windows and blocked site data throw.
- **The prompt is not from a Figma frame** — there is none for this. Built from
  the documented tokens and the shape of `.btnPrimary`, nothing invented. Worth
  a look and an adjustment if it is wrong.

`src/app/privacy/page.tsx` gains a fourth item in the §5 storage inventory and
the count changes from three to four, per the standing rule that the page
changes in the same commit as what it describes.

**Verified, and not**

Unit-tested through a fake storage: the round trip for show and episode
ratings, the hour boundary either side, four hostile `returnPath` values,
malformed JSON, a stash with no tier, and a storage that throws.

**Not verified: the live flow.** Show pages need `itunes.apple.com`, which this
container cannot reach, so the prompt has never been rendered and the
signup round trip has never been run. Check by hand: sign out, pick a tier on
any show, take the offer, and confirm the rating is there afterwards.

**Still dead-ending**

Only the rating path is fixed. `FollowButton`, `ReviewWidget`,
`NextListeningButton` and `LikeButton` still have no signed-out path at all —
only `AddToListButton` so much as mentions login. Follow is the obvious next
one, since follows are what fill `/home`.

---

### 2026-11-23 — `npm run check:visits`, for reading a 1-second median honestly

- **Branch:** `main`
- **Requested by:** Sasha — `/funnel` reported a **median visit of 1 second**
  and an **84% bounce rate**, and he asked how to check what share of that is
  bots.
- **Status:** Complete and verified.

**Bots are the wrong suspect, and the data cannot answer that question anyway**

`Visit` stores no user agent, by design — so bots cannot be filtered from it.
They also mostly never appear: `VisitTracker` is client-side JavaScript, so
crawlers and link previewers that do not execute it never create a row. The
recorded visits are already browsers.

**The likely explanation is background tabs.** The leave event fires on
`visibilitychange -> hidden`, which fires when somebody *switches tabs*, not
only when they close the page. Hacker News readers middle-click ten links at
once and read them later; each one records a visit about a second long. Given
30 HN referrals and a Nov 20 spike, that is the shape to expect.

**What the script reports, and the one table that matters**

Fast leavers **broken down by referrer**. One referrer at a far higher
sub-2-second share than the others means background tabs; evenly spread means
the page really is losing people. Everything else is context:

- Totals: visits, single-page share, sub-2-second share
- Entry pages, with average duration and how many went deeper
- **Signed-out visits lasting 10 seconds or more** — pages per visit, signup
  opens and accounts created. That is the honest conversion denominator;
  measuring signups against every visit counts people who never saw the page.

Read-only, raw SQL through `pg` like the other check scripts, and prints no
personal data — no ids, no paths beyond entry pages.

**Verified** against a seeded Postgres reproducing the suspected pattern: 40
HN visits of one second, 6 real ones, 10 direct. It reported HN at 87%
sub-2-second against direct at 0% — exactly the signature that distinguishes
the two explanations.

**Follow-ups**

- **The measurement itself is arguably wrong**, and this script only works
  around it. A tab switch is not a departure, so a visitor who reads for five
  minutes, switches away, and comes back has their visit cut at the switch.
  Fixing that means treating `visibilitychange` as a pause rather than an end —
  worth doing before anybody quotes a bounce rate to an outsider.
- Nothing distinguishes a visit that bounced from one still open in a tab
  somebody has not read yet. Both look identical in the table.

---

### 2026-11-23 — Reviews now appear on the page of the thing they are about

- **Branch:** `main`
- **Requested by:** Sasha — "you do push every written review into the popular
  review section correct? because right now thats very important." The answer
  was no, in a way worth recording.
- **Status:** Complete and verified.

**Where reviews actually appeared, before this**

Three places: the home feed's 8 newest, the author's own profile tab, and the
review's permalink. **Not** the page of the show or episode being reviewed —
which is where somebody deciding what to listen to would look, and the whole
argument of the site.

The "Popular reviews" section on both pages existed and was **hardcoded
fiction**: JohnJam, Phillip Neiman, Peter Prokhorov and Vito Corleone, with
review text nobody wrote, sitting behind `HAS_COMMUNITY_DATA`. The flag being
false is the only reason those four never shipped — flipping it to "see how it
looks" would have published them, exactly as CLAUDE.md warns.

**What it does now**

`src/lib/subjectReviews.ts` — `getPodcastReviews` and `getEpisodeReviews`, both
gated on their own data (`reviews.length > 0`), which is the documented way
`HAS_COMMUNITY_DATA` is being retired section by section rather than flipped.
Two reviews show two reviews, and the heading reads "Review" rather than
"Popular reviews" when there is only one.

| Decision | Why |
| --- | --- |
| A show's reviews exclude its episodes' | "Episode 412 dragged" is not a verdict on the series |
| Ordered by likes, then recency | Same as the home feed. With no likes a like-ranked list *is* a recency list, which is honest; inventing a score would not be |
| The badge is the author's **current** rating | Not `LogEntry.tier`, which is a snapshot of what they thought then. Matches `/review/[id]` and the profile tab |
| No badge when they have no rating | A review can exist without one |
| MORE links to the review | It was `href="#"` |
| The name links to the author | It was plain text |
| Never throws | A show page renders fine without its reviews, so a database blip costs the section, not the page |
| "See all reviews" button removed | It went nowhere, and with a 3-review cap there is nothing more to see yet |

`lists` on both pages is still placeholder and still gated — not touched here.

**Verified**

17 assertions against a real Postgres: bare logs excluded, another show's
reviews excluded, an episode's review not counted as the show's, like-ordering,
the current-rating badge, absent badge when unrated, hrefs pointing at the
review rather than `#`, episode lookup by hashed guid, and empty lists rather
than throws for unknown or empty ids. `tsc`, `eslint` and a production build
clean, and no invented reviewer names remain anywhere in `src/`.

Two test-harness bugs were fixed rather than the code: ESM imports are hoisted,
so setting `process.env.DATABASE_URL` inside the test file ran *after*
`src/lib/db.ts` had already loaded without it — the env has to be on the
command line. And `LogEntry.listenedDate` is required.

**Follow-ups**

- **Capped at 3 per page, with no "see all".** Fine at this size; a show with
  twenty reviews will need paging and a real link.
- **Not seen rendered**, for the usual reason — `itunes.apple.com` is
  unreachable from a cloud session, so the show and episode pages cannot be
  loaded here at all. The query is proven; the markup is not.
- The home feed still takes only the **8 newest**. Every review is visible
  today because there are fewer than eight; the ninth pushes the oldest off.

---

### 2026-11-23 — Episodes Apple has but the feed dropped could be viewed, never saved

- **Branch:** `main`
- **Requested by:** Sasha — adding a Rest Is History episode (the Great
  Northern War) to Next Listening answered *"That episode could not be found in
  the show's feed."* He noted it is on Apple Podcasts, which is the clue rather
  than a counter-argument.
- **Status:** Fixed as far as it can be verified here. **The real-world case is
  untested** — see below.

**The bug, and why the page lied about it**

`recoverEpisodeFromSearch` lets the *episode page* render an episode Apple
still lists but the show's own feed no longer carries. Plenty of shows publish
only a recent window, and a 500-episode back catalogue like The Rest Is
History's falls out of it. That recovery has existed for a while and its own
comment claims:

> Everything needed to rate, review and list the episode is there, which is the
> point of the page.

**That was not true.** `ensureEpisode` — which every write goes through —
only ever searched the feed. So the page rendered perfectly and then *every*
rate, log, list-add and next-listening answered a 404 about an episode the
visitor could plainly see. Five API routes, all broken the same way, for any
episode reached through the recovery path.

**The fix**

`ensureEpisode` now falls back to Apple's search when the feed misses, and
stores what it finds. The search term is the **show's** title, because no
caller has the episode's — five routes reach this function and none carries
one. Shaped as a `FeedEpisode` so the storing logic below is untouched, with
an empty description, because Apple's search has none and inventing one would
be worse (the page's recovery makes the same choice).

**Only the guid hash decides which candidate is accepted**, which is the whole
safety argument: a candidate is taken solely because
`episodeKeyFromGuid(guid)` equals the key already in the URL, so a wrong or
hand-edited key finds nothing rather than the wrong episode. The show id only
breaks a tie between candidates that already hash the same. That logic is
`pickEpisodeByKey`, exported and pure so it can be tested without a network.

**Verified**

10 assertions on `pickEpisodeByKey`, including the three that matter: a
same-show episode with a different guid is rejected, a hand-edited key finds
nothing, and the `pt-show:` scoped prefix still hashes to the same route key.
`tsc`, `eslint` and a production build clean.

**Not verified, and this is the important part**

`itunes.apple.com` is unreachable from a cloud session, so **the actual
recovery was never exercised against Apple**. What is proven is that the
fallback is wired in, is safe about what it accepts, and cannot throw. What is
*not* proven is whether Apple returns the Great Northern War episode among 200
results for "The Rest Is History". If it does not, the symptom is unchanged and
the next step is to pass the episode's own title down from the page.

**Second attempt: the show's title was not a good enough search term**

Sasha retried and got the same error. Apple returns at most 200 results, and
The Rest Is History's back catalogue is far larger, so searching the *show's*
name never reached the episode. Predicted as the likely failure in the first
attempt, and that is what happened.

So the episode's own title is now threaded from the page to `ensureEpisode`,
which was the fix deliberately skipped the first time. It touches ten files and
every change is one to three lines:

| Where | What |
| --- | --- |
| Episode page | `episodeTitle={episode.title}` on all four action buttons |
| `RatingWidget`, `ReviewWidget`, `AddToListButton`, `NextListeningButton`, `LogReviewPopup` | Optional prop, included in the request body |
| `/api/log`, `/api/rate`, `/api/next-listening`, `/api/lists/items`, `/api/lists` | Read it and pass it on |
| `CreateListClient`, `AddPodcastsBar` | Send the title they already hold for display |
| `ensureEpisode` | Optional third argument, preferred over the show's title |

**The title is a search term and nothing else.** It is never stored and never
trusted: what gets stored is whatever Apple returns, and a candidate is
accepted solely because its guid hashes to the key already in the route. A
wrong or hand-crafted title cannot attach the wrong episode to anything — at
worst it finds nothing and the caller 404s as before. Routes pass it through
only when it is genuinely a string, rather than `String()`-coercing an object
into `"[object Object]"` and searching for that.

**Verified**

The plumbing was audited end to end — every component carries it in its body,
every route reads and forwards it, the page supplies it to all four buttons —
plus `tsc`, `eslint` and a production build. The 10 `pickEpisodeByKey`
assertions still hold.

**Confirmed working on the live site**, 2026-11-23. Sasha added the Great
Northern War episode to Next Listening and it saved. That is the end-to-end
proof no cloud session could produce: `itunes.apple.com` is unreachable from
one, so the recovery itself could only ever be verified in production.

**Status: fixed.** Every write path — rate, log, review, add-to-list, next
listening and list creation — now reaches any episode Apple lists, not only the
ones still inside a feed's published window. The fix is general; The Rest Is
History was just the first show anybody tried it on.

**Follow-ups**

- **No test covers this and none can be written here.** The only verification
  available was a person clicking the button on production. If the recovery
  ever regresses, the symptom will be the original one — pages that render and
  buttons that 404 — and nothing automated will catch it.
- The claim in `recoverEpisodeFromSearch`'s comment was wrong for months and
  nobody noticed, because the page looked fine. Worth remembering that a page
  rendering is not evidence that its buttons work.

---

### 2026-11-23 — "No ratings yet — be the first" on unrated shows and episodes

- **Branch:** `main`
- **Requested by:** Sasha — the space where ratings go was blank on anything
  nobody had rated, which is what most visitors will meet on a site this young.
  "yeah add it for both".
- **Status:** Complete. **Not seen rendered** — see below.

**What changed**

One sentence where the average and distribution would otherwise be, on both
`podcast/[id]` and `podcast/[id]/episode/[epId]`, shown only when
`ratings.total === 0`. The exact complement of the existing
`ratings.total > 0` condition, so one or the other always renders and never
both.

| File | Change |
| --- | --- |
| `podcast/[id]/page.tsx` | The note |
| `podcast/[id]/episode/[epId]/page.tsx` | The same |
| `podcast.module.css`, `episode.module.css` | `.noRatingsYet` |

**Why, given "short, not fake"**

The blank space was deliberate — an empty distribution is a scaffold with
nothing in it. That reasoning still holds and nothing scaffold-like was added.
What changed is the judgement that **blank reads as an absence rather than an
opportunity**: the Rate control a few lines below already works on an unrated
show, and nothing told anybody so.

Kept deliberately quiet — muted text at 14px, no box, no colour, no button. It
is a note in an empty space, not a second call to action competing with the
control it points at. It must not grow into a section heading.

**Not verified visually, and worth being plain about it**

`itunes.apple.com` is not reachable from a cloud session, so `getPodcastDetail`
fails and the podcast page never reaches the ratings block. The page could not
be rendered here at all.

What *was* checked: `tsc` and `eslint` clean, a production build passing, and
the compiled CSS confirmed to contain

    noRatingsYet{text-align:center;color:var(--text-muted);margin:18px 0 0;font-size:14px;line-height:1.5}

in both modules. The condition is the exact complement of one already in the
file, so the logic is correct by construction — but **nobody has looked at it**,
and it should be glanced at on the deployed site before it matters.

**Follow-ups**

- **Look at it on a real unrated show** once deployed. It is one line of text
  and low risk, but the spacing under the cover is unseen.
- `itunes.apple.com` is allowed on the **Podtracker** environment but not the
  **Default** one this session runs on, and a running session cannot move
  between them. Worth adding to the Default, or starting repo sessions on the
  Podtracker environment — it would have made this verifiable.

---

### 2026-11-23 — Startup Fame badge under the Fazier one

- **Branch:** `main`
- **Requested by:** Sasha — "add this very small and underneath fazier", with
  Startup Fame's snippet.
- **Status:** Complete.

Second launch badge at the foot of the landing page, below Fazier's and
smaller. `.launchBadge`'s bottom margin shrank from 36px to 10px so the two
read as one group rather than two separate things, and the 36px gap to the
footer moved to the badge below it.

**One difference from the Fazier badge worth copying next time.** Startup
Fame's snippet gives both dimensions, so they are kept at their native
`224x36` as attributes while the CSS displays it at 140px with `height: auto`.
The browser derives the aspect ratio from the attributes and reserves the right
space before the image loads, so the footer does not jump. Fazier's snippet
gives only a width, so that one still shifts slightly as it arrives — worth
fixing if it ever bothers anyone.

Verified with both hosts stubbed, since neither is reachable from a session:
180x39 above 140x23, correct order, aspect ratio preserved, no horizontal
overflow at 1280 or 390. `tsc` and `eslint` clean.

---

### 2026-11-22 — Top rated episodes, built for real

- **Branch:** `main`
- **Requested by:** Sasha — "For every show that has at least 2 episodes rated,
  do a top episodes list, and build it next to the all episodes."
- **Status:** Complete and verified.

**What was actually there**

The page existed at `/podcast/[id]/top-rated` and had done for months. It was a
mock: `TopRatedClient` generated episodes from random topic, subject and guest
lists starting at a hardcoded counter of 476, dated them from a fixed cursor,
and **linked every single row to episode 1109 of a different show**. Nobody had
noticed, because the link to it on the podcast page was gated behind
`HAS_COMMUNITY_DATA` — so it had never rendered for anyone, ever.

Finding that took longer than it should have. The route showed up in the build
output and the folder held a client component, both of which read as "already
built".

**What it is now**

| File | Change |
| --- | --- |
| `src/lib/topRatedEpisodes.ts` | Added — `getTopRatedEpisodes`, `countRatedEpisodes` |
| `top-rated/page.tsx` | Rewritten as a server component |
| `top-rated/TopRatedClient.tsx` | **Deleted** — the mock, and nothing interactive remained |
| `episodeListing.module.css` | Added `.episodeTier` and its five colours |
| `podcast/[id]/page.tsx` | Link gated on this show's rated-episode count |

**The ranking, and why each tiebreak exists**

1. **Average score**, high to low.
2. **Number of scored ratings** — two episodes both averaging 4.0 are not
   equally established if one has nine ratings and the other has one.
3. **Newest first**, so the order is stable rather than arbitrary.

Episodes where everyone pressed **Didn't finish** have no average and sort
last. They are not failures, they are unrated — and the row shows its rating
count with no verdict beside it, rather than inventing one.

**Decisions worth knowing**

- **Gated on its own data, not `HAS_COMMUNITY_DATA`** — the policy CLAUDE.md
  already records. Two rated episodes is the floor: one is not a ranking, it is
  a list of length one calling itself the best.
- **`countRatedEpisodes` is a separate query** from the list. The podcast page
  needs the number to decide whether to offer the link, and loading every
  ranked episode on a page that may not show it would be absurd.
- **A row with no stored guid renders unlinked** rather than pointing somewhere
  wrong. That is exactly what the mock did on every row.
- **Nothing new was designed.** `.episodeRank` and `.listHeaderSimple` were
  already in `episodeListing.module.css`, waiting for this page. The only
  addition is the verdict, coloured from the documented tier variables with the
  `--tier` indirection copied from `.ratingTag`.

**Verified**

21 assertions against a real Postgres: ordering `B > A > C > D > E` across
every tiebreak, unrated episodes excluded, another show's episodes excluded,
all-didn't-finish sorting last with no verdict, averages correct, hrefs built
from guids rather than database ids, the gate counting 5 / 1 / 0 / 0, and empty
lists rather than throws for unknown ids.

Rendered and screenshotted: five rows, verdict colours measured as
`rgb(255,64,217)`, `rgb(40,186,96)` and `rgb(255,0,0)` — `--highly-recommend`,
`--recommend` and `--dont` exactly. No horizontal overflow at 1280 or 390.
`tsc` and `eslint` clean.

**Follow-ups**

- **No paging.** Capped at 100, which is far more than any show has rated
  today. The episode list beside it pages; this does not, and will need to if a
  show ever gets past a hundred rated episodes.
- **Ranking ignores how recently something was rated.** An episode rated highly
  twice in 2024 outranks one rated highly twice last week. Fine now; worth
  revisiting if ratings ever get numerous enough for freshness to matter.

---
### 2026-11-21 — Signup funnel, bounce rate and time on site, in Vercel and Discord

- **Branch:** `main`
- **Requested by:** Phillip — "a custom funnel either to vercel and then also so
  the discord bot has access … whether the users signing up are unique users and
  how many seconds into the site they leave and track their bounce rate". He
  chose, when asked: both meanings of "unique" (a funnel and a duplicate-account
  check), a tab-only visit id with the privacy page updated, and a new `/funnel`
  command.
- **Status:** Complete. The migration is **applied to production**. Tested
  against the production database with a local `next start`
  (`TRACK_VISITS_LOCALLY=1`): curl'd visits and a headless-Chrome page load were
  recorded correctly, bots and malformed ids were ignored, and the report
  rendered. All test rows were then deleted (table left empty).

**What changed**

- **Visits are measured by the site.** Vercel's analytics API has no bounce
  rate or visit length, so `VisitTracker` keeps a random id in sessionStorage
  and reports each page view and each time the tab is hidden or closed to
  `/api/visit`, which writes the new `Visit` table: entry path, page count,
  first/last activity, referring hostname, signed-in or not, and whether
  `/signup` was opened. 30 idle minutes start a new visit. The route answers
  204 always, ignores bots, is rate-limited in memory, only records on the
  production deployment, and sweeps rows older than 180 days.
- **Signups are checked for repeat people.** The signup route now stores HMACs
  of the IP and of IP+user agent (`SignupSource`) and ties the account to its
  visit. `/funnel` flags an account that shares a browser and network, a visit,
  an inbox (Gmail dots and `+tags` normalised at report time, nothing stored),
  or a network (labelled as possibly shared wifi) with another account.
- **`/funnel` in Discord**: visits (with Vercel's unique visitors beside them),
  bounce rate, median and average time before leaving with a spread, the
  funnel visited → opened signup → created account → confirmed email (from
  `auth.users`), and each new account marked unique or flagged with the reason.
- **Vercel custom events**: `Signup Completed` (signup route) and `Email
  Confirmed` (confirm route), sent server-side, for building a funnel in the
  Vercel dashboard. Vercel only records custom events on a Pro plan; the team's
  plan couldn't be read from here.
- **Privacy page** updated, `LAST_UPDATED` moved to 21 November 2026: a summary
  line, "Visit Data" and "Signup Data" in §1, a purpose in §2, the visit id in
  the §5 inventory ("one cookie … and one temporary visit ID"), and six-month
  retention in §7.

**Files touched**

| File | Change |
| --- | --- |
| `prisma/schema.prisma`, `prisma/migrations/20261121010000_add_visit_analytics/` | Added — `Visit`, `SignupSource`, RLS on both |
| `src/lib/visits.ts` | Added — bot filter, signup hashes, email canonicalising |
| `src/app/api/visit/route.ts` | Added — records views and leaves |
| `src/components/VisitTracker.tsx`, `SiteAnalytics.tsx` | Added / Modified — the browser side |
| `src/app/signup/SignupForm.tsx`, `src/app/api/auth/signup/route.ts` | Modified — send/record the visit and signup source; Vercel event |
| `src/app/api/auth/confirm/route.ts` | Modified — Vercel `Email Confirmed` event |
| `src/lib/funnel.ts`, `src/lib/discord/funnelReply.ts` | Added — the report and its Discord text |
| `src/lib/discord/replies.ts`, `commands.json`, `vercelAnalytics.ts` | Modified — `/funnel` command, Vercel visitor count |
| `src/app/privacy/page.tsx` | Modified — visit and signup data disclosed |
| `CLAUDE.md`, `docs/discord-bot.md` | Modified — how it works and what must stay true |

**Why**

Sasha and Phillip want to know whether signups are new people and how visits
end. Vercel answers neither, and a funnel only means something once each step
can be tied to the same visit.

**Follow-ups**

- **Sasha should read the privacy page changes** — legal copy, written without
  a frame or his review.
- Numbers start from this deploy; the duplicate check's network/browser signals
  only cover accounts created from now on (email aliases cover everyone).
- A visit whose "tab left" beacon never arrives (some mobile browsers when the
  app is killed) counts as ending at its last page view, so times are slightly
  conservative.
- Optional: set `ANALYTICS_HASH_SECRET` in Vercel to stop depending on the
  service-role key; changing it later only breaks comparison across the change.


### 2026-11-21 — Trim STRIPE_SECRET_KEY; a pasted newline broke donations

- **Branch:** `main`
- **Requested by:** Sasha — switching donations on for the first time, with a
  live key and the Chase account attached.
- **Status:** Code fix complete. **Needs a redeploy to take effect**, and the
  live path has not yet been exercised with a real card.

**The symptom, and why it was misleading**

With the key set, `/api/donate` answered *"Couldn't reach the payment provider.
Nothing has been charged."* The log said:

```
[donate] Stripe checkout session failed: Error: An error occurred with our
connection to Stripe. Request was retried 2 times.
```

That reads as a network problem, and it sends you looking at regions, firewalls
and Stripe's status page. It is none of those. The SDK puts the key into an
`Authorization` header, and **a header value containing a newline is invalid** —
Node refuses to construct the request, and the SDK surfaces that as a connection
failure.

Verified rather than assumed, against a local server so nothing left the machine:

| Key value | Result |
| --- | --- |
| `sk_live_abc123` | header accepted |
| `sk_live_abc123\n` | **throws `ERR_INVALID_CHAR`** |
| `sk_live_abc123 ` (trailing space) | header accepted |
| trimmed | header accepted |

Note the asymmetry, which is what makes the diagnosis: a trailing **space**
would have produced Stripe's own `Invalid API Key` 401. Only a **newline**
produces a connection error. Pasting a key into a dashboard's value box picks
one up very easily.

**The first fix was wrong, and the log said so**

`.trim()` was shipped first. It did not work, and expanding the Vercel log entry
gave the reason outright:

```
detail: TypeError: Invalid character in header content ["Authorization"]
code: "ERR_INVALID_CHAR"
```

Right mechanism, wrong location. **`trim()` only touches the ends**, and the
offending character was not at an end — a line break mid-key from a wrapped
paste, or a zero-width character, which `trim()` does not treat as whitespace
at all (`​` is not in its definition).

**The fix that works**

Strip everything that cannot legally appear in a key, *wherever it sits*:
whitespace of any kind, control characters, DEL, and the zero-width range.
Verified across every realistic paste corruption, each checked for whether Node
would send the header and whether the original key was recovered intact:

| Key | Raw | After stripping |
| --- | --- | --- |
| clean | sent | sent |
| trailing newline | `ERR_INVALID_CHAR` | sent, recovered |
| **newline mid-key** | `ERR_INVALID_CHAR` | sent, recovered |
| CRLF mid-key | `ERR_INVALID_CHAR` | sent, recovered |
| zero-width space | `ERR_INVALID_CHAR` | sent, recovered |
| non-breaking space | sent | sent, recovered |
| tab mid-key | sent | sent, recovered |

The last two are worth noting: Node sends them happily, so they never produce
this error — Stripe just rejects the key as invalid, which at least says what
is wrong. Only the characters Node refuses outright produce the misleading
"connection" error.

The warning logs the *count* of removed characters, never the characters
themselves — the surrounding material is the key.

The defence belongs in the code rather than in whoever pastes the key. A key
never contains any of these legitimately, and the failure they cause lands
nowhere near its cause.

**Worth checking elsewhere.** Every other secret read from the environment has
the same exposure. `DATABASE_URL`, the Supabase keys and
`DISCORD_FEEDBACK_WEBHOOK_URL` were deliberately not touched here — none is
currently failing, and changing them blind is how a working thing breaks. If one
of them ever produces an error that makes no sense, check this first.

**Follow-ups**

- ~~Not yet redeployed or tested.~~ **Working as of 2026-11-21.** `/donate`
  reaches Stripe Checkout. Confirmed by Sasha on the live site.

  **It took three tries, and the third was the one that mattered.** `.trim()`
  reached only the ends; a blacklist of header-breaking characters still missed
  anything above U+00FF. Only the whitelist could not miss. Then, with the
  request finally sendable, Stripe returned a plain `Invalid API Key` — and the
  masked key in that error was **119 characters against an expected 107**. The
  stored value had roughly twelve characters that were not part of the key,
  which is why stripping the line break alone was never going to be enough: it
  joined two halves, one of which was not the key. Re-pasting a freshly rolled
  key into a deleted-and-recreated variable fixed it.

  **The lesson for the next secret that misbehaves:** the connection error was
  a lie, and the useful error was hiding behind it. Expanding the full log
  entry gave `ERR_INVALID_CHAR` and later the key's length, and both were
  decisive. Two rounds were lost to reading a stale log entry that looked
  identical to the fresh one — check the timestamp.
- ~~Still untested: an actual charge.~~ **A real $1 card payment went through
  on 2026-11-21** and appears in Stripe → Payments. Net $0.67: Stripe's US
  pricing is 2.9% + $0.30, so 33c on a dollar. Not refunded, deliberately —
  Stripe keeps the fee on a refund too, so it costs the same 33c either way.
- **Presets now start at $3, not $1.** That flat 30c takes a third of a dollar
  (67% kept) against 87% of $3 and 96% of $25, and $1 sat first in the grid,
  where the eye lands — so the least efficient amount was the one being
  suggested hardest. `MIN_DONATION` stays at $1, so a custom amount can still
  be a dollar. This changes what is suggested, not what is allowed.
- **Receipts were not being sent.** Stripe's customer emails are off by
  default; "Successful payments" has to be switched on at
  `dashboard.stripe.com/settings/emails`. Raised with Sasha, along with
  enabling "Refunds" at the same time. Not a code change — and worth leaving
  Stripe's default wording alone, since a payment confirmation is not a
  charitable tax receipt and Podtracker is not a charity.
- **`managed_payments: { enabled: false }`** in the donate route was written
  against the Stripe account as it was earlier. The account has since been
  re-activated against a new bank. If a later failure names that parameter,
  that is why — and removing it is not trivial, because it governs whether
  Stripe acts as merchant of record and charges sales tax on what it would
  treat as a sale.

---
### 2026-11-21 — Fix the findings of a security audit

- **Branch:** `main`
- **Requested by:** Phillip — "run the security check agent", then "can you
  fix all of them" for the findings it reported.
- **Status:** Complete, except the items under Follow-ups. `tsc`, `eslint` and
  `next build` pass. A local `next start` served a real podcast page and the
  episodes API (both through the new feed download), the new `/login` note,
  and a 401 for the signed-out notifications POST.

**What changed**

- **Feed downloads can no longer be steered at internal addresses.**
  `isPrivateAddress` now parses IPv6 to its eight groups. The old string
  check stripped `::ffff:`, but `new URL` rewrites `[::ffff:127.0.0.1]` to
  `::ffff:7f00:1`, leaving `7f00:1`, which passed as public. Every IPv6 form
  that embeds an IPv4 address (mapped, compatible, SIIT, NAT64, 6to4) is
  unpacked and checked, and 198.18/15, Teredo, multicast and documentation
  ranges were added. `downloadFeed` now uses `node:http(s)` with a lookup
  function that refuses private addresses, so the address checked is the
  address connected to. Before, `dns.lookup` checked one answer and `fetch`
  resolved the name again, which a zero-TTL DNS record could exploit
  (rebinding). Checked locally: 21 address cases, refusals for
  `127.0.0.1`, `[::ffff:127.0.0.1]`, `localhost`, and `localtest.me` (a public
  name resolving to loopback), and two real feeds (2MB and 19MB) downloading.
- **A stranger can no longer lock someone out of login or password reset.**
  `guardAuth`'s per-account bucket counted every caller's attempts, so eight
  requests every 15 minutes kept the owner out, correct password included,
  and blocked their reset emails. It is now three buckets: per address
  (unchanged), per account *and* address (the old 8 per 15 minutes, so one
  source still cannot guess), and per account from anywhere (100 an hour for
  login, 20 an hour for routes that send email). A successful login clears
  its own account-and-address bucket.
- **A mailed confirmation link can no longer sign someone into a stranger's
  account.** Signup, resend-confirmation and email change now set an httpOnly
  cookie (`pt_confirming`, scoped to `/api/auth/confirm`) naming the address
  this browser asked about. For `signup`, `email` and `email_change` links,
  `POST /api/auth/confirm` still confirms the address, but if the account
  doesn't match the cookie it signs the browser out and sends it to
  `/login?confirm=done` ("Your email is confirmed. Log in to continue."). The
  `must_set_password` path is unchanged. `magiclink` links are no longer
  accepted anywhere (the site never sends them, and anyone can request one for
  their own address). Reset links still work on any device, so
  `/reset-password` now says which account it is for. Not tested end-to-end
  against Supabase, which would mean creating real accounts in production;
  typechecked and linted.
- **Rate limits tightened where the audit found them soft.** Feedback and
  Donate need no account and used the in-memory limiter, which on Vercel is
  one count per warm instance; both now use `rateLimitDurable` per address,
  with their existing numbers. Signup also counts per target email
  (`EMAIL_TARGET_LIMIT`, 20 an hour), so rotating addresses cannot keep
  mailing confirmations to one inbox. `/api/podcast/[id]/episodes`, which can
  trigger a 60MB feed download and parse per call, now has an in-memory
  per-address limit (`FEED_API_LIMIT`, 60 a minute). It's in memory on purpose,
  to avoid a database write on a public read.
- **Usernames: no look-alikes, no `sasha`, no case twins.** New
  `src/lib/username.ts`: usernames must be printable ASCII (checked first: 0
  of 53 existing names use anything else, while 13 use spaces or punctuation,
  which stay allowed). `sasha` (the demo profile's URL), `admin`, `podtracker`,
  `support`, `moderator` and `staff` are refused, worded as "already taken".
  Uniqueness is case-insensitive at signup and in Settings. Settings applies the
  rules only when the username changes, so older names can be kept.
- **Profile links must be web addresses.** `externalLink` accepts `youtube.com`
  or `http(s)://…` and refuses any other scheme (`javascript:`, `data:`…)
  when saved. No account had a link set, so nothing stored was affected.
- **New functions are no longer executable by anon/authenticated by
  default.** `pg_default_acl` showed `postgres` (which runs every migration
  and owns all 22 tables) already withholding tables and sequences, but still
  granting EXECUTE on new functions to anon and authenticated. Migration
  `20261121000000_revoke_default_function_execute` revokes that, with
  `FOR ROLE postgres` explicit. **Applied to production** with `prisma migrate
  deploy` and confirmed in `pg_default_acl`; the Supabase advisors afterwards
  show only the intended "RLS enabled, no policy" notices. PUBLIC's grant and
  `supabase_admin`'s defaults can't be changed from here (see the migration's
  comments), so the per-migration revoke rule in CLAUDE.md still applies.
- **Minor hardening.** Discord interactions older than 5 minutes are refused
  (the signature covers the timestamp, so a stale one is a replay).
  Opening the notification bell no longer marks everything read inside the GET:
  the bell now sends `POST /api/notifications` after the list loads, so a page
  that navigates someone to the GET can't change state. `siteOrigin` uses
  `VERCEL_PROJECT_PRODUCTION_URL` on the production deployment before
  falling back to forwarded headers. `NEXT_PUBLIC_SITE_URL` is set in
  production (checked by name in Vercel), so this is only a backstop.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/podcastApi.ts` | Modified — address parsing, connect-time check, `node:https` download |
| `src/lib/rateLimit.ts` | Modified — `guardAuth` per-source + per-account buckets, `AUTH_ACCOUNT_LIMIT`, `EMAIL_TARGET_LIMIT` |
| `src/app/api/auth/forgot-password/route.ts`, `resend-confirmation/route.ts` | Modified — pass `EMAIL_TARGET_LIMIT`; resend sets the pending-confirmation cookie |
| `src/lib/pendingConfirmation.ts` | Added — the `pt_confirming` cookie |
| `src/app/api/auth/confirm/route.ts` | Modified — sign in only for links this browser asked for; drop `magiclink` |
| `src/app/api/auth/signup/route.ts`, `src/app/api/account/route.ts` | Modified — set the pending-confirmation cookie |
| `src/app/auth/confirm/page.tsx`, `src/app/auth/callback/route.ts` | Modified — drop `magiclink` |
| `src/app/login/page.tsx`, `LoginForm.tsx` | Modified — "Your email is confirmed" note for `?confirm=done` |
| `src/app/reset-password/page.tsx`, `ResetPasswordForm.tsx` | Modified — name the account being reset |
| `src/app/api/feedback/route.ts`, `src/app/api/donate/route.ts` | Modified — durable per-address limit |
| `src/app/api/podcast/[id]/episodes/route.ts` | Modified — per-address limit |
| `src/lib/username.ts` | Added — username character and reserved-name rules |
| `prisma/migrations/20261121000000_revoke_default_function_execute/` | Added — revoke default function EXECUTE from anon/authenticated |
| `src/lib/discord/verify.ts` | Modified — 5-minute replay window |
| `src/app/api/notifications/route.ts`, `src/components/NotificationBell.tsx` | Modified — mark-read moved to POST |
| `src/lib/siteUrl.ts` | Modified — production origin never from headers |
| `src/app/api/account/route.ts` | Modified — username rules, case-insensitive uniqueness, web-only profile links |

**Why**

The audit found the feed download guard could be bypassed. A podcast listed on
Apple (anyone can list one) could redirect its feed to an internal address, and
any visit to that show's page would make the server request it.

**Follow-ups**

- **New copy that needs Sasha's eye:** "Your email is confirmed. Log in to
  continue." on `/login`; "For the account {email}." under "Set a new
  password"; and two error messages ("Usernames can only use English letters,
  numbers, spaces and standard punctuation." and "That link couldn't be used.
  Try a web address like youtube.com."). All use existing styles; no frame
  covers them.
- **Not done, needs the Supabase dashboard:** confirm Auth → Email →
  "Secure email change" is on. Changing email needs no password in Settings,
  which is only safe if the change must be confirmed from both addresses. It
  can't be read through the tools available here.
- **Deliberately not done: `npm audit`'s 3 "high"s.** All are `effect`
  (ReDoS) under the Prisma CLI, which no request reaches. The suggested fix
  downgrades Prisma to 6.12; wait for an upstream bump instead.
- **Not done: a Vercel Firewall rate rule** for `/podcast/*`. A signed-in
  visitor or a URL with a query string skips the page cache, and each such
  visit can parse a feed. The firewall is the right layer for page routes,
  but it's a dashboard and billing decision, so it was left to the owners.
- Feeds no longer use Next's fetch cache. It only ever held feeds under 2MB;
  the in-memory parsed cache covers repeat reads either way.

---

### 2026-11-21 — Tidy the review page's comments and byline

- **Branch:** `main`
- **Requested by:** Phillip — "clean this up", with a screenshot of
  `/review/[id]`.
- **Status:** Complete. Checked in a headless Chrome screenshot of the live
  review (signed out, so the comment box and Delete review weren't shown).

**What changed**

- **"Add comment" heading is now PT Serif Caption.** It's an `h3`, which the
  global `h1`/`h2` serif rule doesn't cover, so it rendered in Roboto directly
  under the serif "Comments".
- **Commenter names are serif too, and line up with the comment.** Names
  aren't user-written prose, so they take the site default. Their top padding
  now matches the bubble's (10px + 1px border), so the name sits on the same
  line as the comment's first line instead of above it.
- **"Review by phil" had a doubled space.** The `byWho` flex gap meant for the
  avatar also landed between "by" and the name. The text and link are now one
  span.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/comments.module.css` | Modified — serif `.addHeading` and `.author`, name aligned with the bubble |
| `src/app/review/[id]/page.tsx` | Modified — wrap "Review by" + name in one span |

**Why**

Each was an inconsistency with rules already in CLAUDE.md (serif everywhere
except reviews) or a spacing bug, so no new design values were introduced.
Comment text stays Roboto, the same as reviews.

**Follow-ups**

- None. The wide gap between a commenter's name and the comment comes from the
  three-column row (56px / 140px / rest), which mirrors the Figma, so it was
  left alone.

### 2026-11-18 — Revoke public EXECUTE on the profile-deletion trigger function

- **Branch:** `main`
- **Requested by:** Phillip — "fix it and push", after the Supabase security
  advisor flagged `delete_profile_for_auth_user()`.
- **Status:** Complete. Applied to production and verified.

**What changed**

- New migration revokes EXECUTE on `public.delete_profile_for_auth_user()`
  from `PUBLIC`, `anon` and `authenticated`. It had been exposed as
  `/rest/v1/rpc/delete_profile_for_auth_user` (advisor lints 0028 and 0029).
- CLAUDE.md security rules: new functions in `public` need the same revoke.

**Files touched**

| File | Change |
| --- | --- |
| `prisma/migrations/20261118010000_revoke_trigger_function_execute/migration.sql` | Added — the revoke, guarded for the shadow database |
| `CLAUDE.md` | Modified — rule for new functions |

**Why**

Not exploitable in practice, because Postgres refuses to run a function that
`RETURNS trigger` outside a trigger. But nothing except the
`on_auth_user_deleted` trigger should call it, and the advisor warning would
otherwise hide real ones. The `lock_public_tables` migration revoked table and
sequence grants only, so functions were never covered.

Applied with `npx prisma migrate deploy` from Phillip's `.env` (production).
Verified afterwards:

- Function ACL is now `postgres` and `service_role` only.
  `has_function_privilege` is false for both `anon` and `authenticated`.
- Security advisor: both WARN lints gone. Only the expected
  `rls_enabled_no_policy` INFO remains, which is intentional.
- Trigger still fires: in a transaction that was rolled back, inserting a test
  `auth.users` row and profile and then deleting the login removed the
  profile. No test rows remain. The delete ran as `postgres`; switching to
  `supabase_auth_admin` was not permitted. That doesn't affect the result,
  because EXECUTE on a trigger function is checked only when the trigger is
  created.

The Supabase MCP connector was signed in this session. It runs SQL read-only,
so the trigger test went through `pg` with `DATABASE_URL` instead.

**Follow-ups**

- None.

### 2026-11-18 — Page caching for signed-out visitors

- **Branch:** `main`
- **Requested by:** Phillip — "do the page caching" (audit item 13, left out
  of the first round of fixes).
- **Status:** Complete for eight public routes. Live verification is in **Why**.

**What changed**

- **Signed-out visitors get cached pages.** `src/proxy.ts` rewrites a GET with
  no Supabase auth cookie and no query string, for a listed public path, to
  `/cached/…`. The new `src/app/cached/[...path]/page.tsx` renders the real
  page component under `force-static` (`cookies()` comes back empty, so the
  page renders as signed-out) with `revalidate = 300`. Covered: `/`,
  `/explore`, the two full chart lists, and the show, all-episodes, top-rated
  and episode pages.
- **Signed-in visitors are unchanged**: any auth cookie skips the rewrite.
- **The proxy no longer calls Supabase at all for cookieless requests** — there
  is no session to refresh. That applies to every route, not only cached ones.
- `/cached/` is disallowed in `robots.txt`; canonical tags already point at the
  real URLs.
- CLAUDE.md has a new section describing the mechanism and its rules.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/cached/[...path]/page.tsx` | Added — dispatcher to the real pages, `force-static`, 5-minute revalidate |
| `src/proxy.ts` | Modified — `hasAuthCookie`, `cachedTwin`, `CACHEABLE`; early return for signed-out requests |
| `src/app/robots.ts` | Modified — disallow `/cached/` |
| `CLAUDE.md` | Modified — "Page caching for signed-out visitors" |

**Why**

Every page was dynamic because `SiteNav` reads the session cookie. The
framework's own answer is Cache Components, which changes rendering rules for
all ~40 routes at once and needs the nav redesigned around a loading hole — too
much to change on a live site with no tests. This gets the same result for the
visitors who benefit most (first-time visitors and crawlers, who are all signed
out) without modifying a single page: the proxy picks the copy, and
`force-static` makes the existing components render their signed-out form.

**A catch-all rather than one static file per route** so nothing is prerendered
during a build — `/explore` reaching Apple during a build has failed a deploy
before.

Verified on a local production build (`next build && next start`):

- Signed-out: first request `MISS` (0.4–1.0s), second `HIT` in ~3 ms, for `/`,
  `/explore`, a show, top-podcasts, top-rated and an episode.
- With an auth cookie: `cache-control: private, no-store`, rendered per request.
- With a query string: not rewritten.
- Unknown show: 404. `/cached/settings`: 404.
- Real browser, signed-out: landing → show → Explore → episode → back, all via
  client-side navigation, correct URLs and titles, no console errors.
- Cached HTML has the right title, canonical and JSON-LD, and no `/cached`
  links.

Verified on the live site after deploying: signed-out requests return
`x-vercel-cache: HIT`; requests carrying an auth cookie return `MISS` with
`cache-control: private, no-store`.

**The speed gain in normal conditions is small, and that should be said
plainly.** Server wait (excluding connection setup), six requests each:

| Page | Cached (signed-out) | Per-request (cookie) |
| --- | --- | --- |
| `/explore` | 70–133 ms | 101–133 ms |
| `/podcast/360084272` | 75–100 ms | 112–120 ms, one at 460 ms |
| `/podcast/…/episodes` | 80–205 ms | 97–170 ms |

Per-request rendering was already fast because the data underneath was cached,
and every request still passes through the proxy before the cache. What this
buys is elsewhere: signed-out visitors no longer hit the slow cases (a cold
server, an expired feed — the 460 ms above, and multi-second feed parses); and
their page views use **no database connection and no function render**, which
matters against the 15-connection pooler limit when traffic spikes.

**Follow-ups**

- **Not exercised:** logging in immediately after browsing cached pages. The
  login, signup and logout forms all call `router.refresh()`, which discards
  the client's cached copies, but it was read in code rather than clicked.
- Profiles, reviews and lists are not cached: they change with what their
  owner does, and five-minute-old versions would look like lost edits.
- Signed-out visitors see ratings and charts up to five minutes old.

### 2026-11-18 — Deeper latency audit (Lighthouse) and image weight cut

- **Branch:** `main`
- **Requested by:** Phillip — "increase the audit check for latency and increase
  responsiveness".
- **Status:** Complete. After-numbers on the live site are in **Why**.

**What the deeper audit measured**

The first audit timed the server (0.15–0.4s; fine). This one ran Lighthouse
(mobile, throttled) against the live site, which measures what a phone sees.

| Page | Score | Largest content shown | Page weight |
| --- | --- | --- | --- |
| Landing | 75 | 7.3s | 1,891 KB |
| Explore | 97 | 2.6s | 1,690 KB |
| Show | 91 | 3.3s | 593 KB |
| Profile | 77 | 5.9s | 1,726 KB |

**Images were 75–80% of every page** (1.3–1.5 MB). Covers were requested at
600px in whatever format the publisher uploaded — one landing-page cover was a
399 KB PNG. And yesterday's blanket `loading="lazy"` had been applied to the
landing page's first row, which is its largest element, delaying it.

**What changed**

- **`artworkAt` now asks for WebP** from Apple (`…/300x300bb.webp`): the 399 KB
  PNG is 22 KB at 600px and 9 KB at 300px. It also resizes **imgix** URLs
  (Megaphone's episode art; 124 KB → 42 KB at 400px), skipping signed ones.
- **Applied to every cover on the site** (22 files), each with its on-screen
  size: landing, home, profile, show and episode pages, lists, diary, reviews,
  search, following, the add/favourite pickers and `MediaThumbCard`.
- **Landing page's first row loads eagerly with `fetchPriority="high"`**.
- **Nav logo:** `public/logo-176.png` (13 KB) instead of the 561px original
  (60 KB), on every page. The original is untouched.
- **Londrina Solid is no longer preloaded** (`preload: false`). Only rating
  labels use it; its two files were competing with each page's main image.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/artwork.ts` | Rewritten — WebP, imgix, size steps |
| 22 page/component files | Modified — `artworkAt(url, size)` on cover `<img>`s |
| `src/app/(landing)/page.tsx` | Modified — first row eager + high priority |
| `src/components/SiteNav.tsx`, `public/logo-176.png` | Modified / Added — small logo |
| `src/app/layout.tsx` | Modified — rating font not preloaded |

**Why**

Re-run on the live site after deploying (same tool, same settings):

| Page | Score | Largest content shown | Page weight | Images |
| --- | --- | --- | --- | --- |
| Landing | 89–94 (was 75) | 3.1–3.7s (was 7.3s) | 524 KB (was 1,891) | 177 KB (was 1,523) |
| Explore | 92–98 (was 97) | 2.3–3.0s (was 2.6s) | 522 KB (was 1,690) | 179 KB (was 1,305) |
| Show | 96 (was 91) | 2.7s (was 3.3s) | 488 KB (was 593) | 79 KB (was 166) |
| Profile | 89–98 (was 77) | 2.3–3.8s (was 5.9s) | 665 KB (was 1,726) | 319 KB (was 1,339) |

Lighthouse varies run to run — ranges are from repeated runs. One profile run
reported an 820 ms main-thread stall; three re-runs each showed 10 ms, so it
was noise rather than a regression.

**Follow-ups**

- Episode art on hosts other than Apple and imgix is still full size.
- `/explore/top-podcasts` shows 100 covers at ~28 KB each; lazy loading means
  only the visible ones download.
- `/home` and other signed-in pages cannot be run through Lighthouse without a
  login; Speed Insights (enabled separately) is what will show those.

### 2026-11-18 — Vercel Speed Insights connected

- **Branch:** `main`
- **Requested by:** Phillip — "can you connect the Vercel Speed Insights?"
  (after asking how the site was doing for latency).
- **Status:** Code complete. **Needs Speed Insights enabled in the Vercel
  dashboard before any data appears.**

**What changed**

- Added `@vercel/speed-insights` and render `<SpeedInsights />` beside
  `<Analytics />` in `SiteAnalytics.tsx`, so it is on every page via the layout.
- It uses the same `beforeSend` that strips the query string from `/auth/*`
  URLs, so one-time login tokens are not recorded. `stripSecrets` became
  generic over `{ url: string }` to serve both packages.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/SiteAnalytics.tsx` | Modified — `<SpeedInsights />`, shared `stripSecrets` |
| `package.json`, `package-lock.json` | Modified — `@vercel/speed-insights` 2.1.0 |

**Why**

Server timings measured with curl (0.25–0.4s for most pages) say nothing about
what a phone experiences loading images and running scripts. Speed Insights
reports that from real visitors. The privacy policy already names Vercel for
hosting and analytics.

**Follow-ups**

- Enable it: Vercel → the project → Speed Insights → Enable. It may be a paid
  add-on beyond the plan's included data points.
- Not verified that data arrives; that can only be seen in the dashboard after
  it is enabled and the site has had visitors.

### 2026-11-18 — Security and performance audit, and the fixes

- **Branch:** `main`
- **Requested by:** Phillip — "do an entire system security audit of my website
  … focus on (1) what may cause a data breach or hack and (2) bugs that make the
  site not work as well or increase latency", then "fix all of them".
- **Status:** Complete, apart from the items under "Deliberately not changed".
  Phillip ran `prisma migrate deploy` afterwards; verified the same day:
  all 13 migrations applied, 22 tables, RLS on every one, and zero grants left
  to `anon` / `authenticated`.

**How the audit was done.** Three read-only reviewers (API authorization;
injection/XSS/SSRF; performance), plus live read-only checks of the database:
RLS state per table, grants, default privileges, event triggers, `npm audit`,
and a secrets scan of the full git history (the GitHub repo is public).

**Verified fine:** no secret was ever committed; no IDOR in any route; no XSS
through themes, JSON-LD, feeds, bios or reviews; no raw SQL on request input;
RLS is on (no policies) for the 19 tables that exist in production.

**Part 1 — security fixes**

- **New tables would have been world-readable.** RLS on the existing tables was
  switched on by hand in the dashboard; no migration does it, there is no event
  trigger, and the database's default privileges grant `anon` and
  `authenticated` everything on any new table. `Notification` and `Feedback`
  (both still unapplied in production) would have been readable and writable
  with the public anon key the moment they were created.
  `20261118000000_lock_public_tables` enables RLS on every public table,
  revokes anon/authenticated's table and sequence grants, and revokes the
  default privileges so future tables start locked. The app never uses the
  Data API, so nothing depends on those grants.
- **Password reset without a reset link.** `/api/auth/reset-password` only
  checked for a session, so any signed-in session could set a new password
  without the current one. It now requires the session's `amr` claim to show an
  emailed-link method within the last hour. It is rate-limited.
- **Login CSRF through `/auth/callback`.** It spent `token_hash` on a GET. It now
  forwards to `/auth/confirm` (button + cross-site-protected POST), so old
  emails still work.
- **Pre-hijack on signup.** A second signup for an unconfirmed address now flags
  the auth user `app_metadata.must_set_password`; `/api/auth/confirm` sends
  whoever clicks the link to `/reset-password` first; the flag clears once a
  password is set. Signup also caps username (40) and email (254) length.
- **Rate limiting.** New `rateLimitDurable` (Postgres `RateLimit` table, one
  atomic upsert, falls back to memory if the table is missing) for login,
  signup, forgot, resend, reset, change-password and delete-account. `guardAuth`
  counts per address **and** per account as separate buckets; the old single
  `ip:account` key gave no per-account limit. `guardWrite` (in memory, 60/min
  per account) on rate, log, likes, follow, favorites, user-follow, lists,
  list items, next-listening, account and theme; list creation is 6/min.
  `/api/search` is 90/min per address.
- **Feed downloads** (`podcastApi.ts`): 20s deadline, 60MB cap read in chunks,
  http(s) only, private/loopback/link-local destinations refused at every
  redirect hop (DNS-resolved). The three iTunes calls get a 6s timeout.
- **Smaller:** one follow notification per pair per day; `/api/health/db`
  returns only `{ok}` unless `?token=` matches `HEALTH_CHECK_TOKEN`; non-string
  JSON fields no longer 500 the auth routes; search `limit` clamped to 1–25 and
  `q` to 100 chars; feedback text escaped before posting to Discord; four
  profile links now go through `usernameToPath`; notifications mark-read runs
  in `after()`; Next.js 16.4.3 → 16.4.6 (GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8).

**Part 2 — speed and reliability fixes**

- **Loading states.** `app/loading.tsx` (nav-shaped bar plus three dots) gives a
  click instant feedback; there was none anywhere. Pages with no nav (landing,
  login, signup, forgot/reset password, `/auth/confirm`) have their own empty
  one. **The landing page moved to `app/(landing)/page.tsx`** — a route group,
  same URL — purely so it can have that.
- **`/home` streams.** The followed-shows feed (up to a 10s budget on a cold
  server) left the batch that blocks the page and renders in `<Suspense>` with a
  skeleton. Measured locally, cold: first byte 0.96s, complete 5.7s — the whole
  5.7s used to be blank.
- **Feed cache** (`podcastApi.ts`): least-recently-*used* eviction (a hit
  re-inserts); an expired entry is served while a refresh runs behind it, and
  kept if the refresh fails. The cache itself stays — see CLAUDE.md.
- **`withDbRetry` now matches pool exhaustion** (`EMAXCONNSESSION`, "max
  clients"), the failure `db.ts` documents and the list had missed.
- **Profile page:** follow counts via `getFollowCounts` in the main batch (was a
  count, every followed id, then a second round trip); recent logs and ratings
  select only the columns read.
- **Trending reviews** cached 5 minutes (`unstable_cache`); failures not cached.
- **`findStoredEpisodeId`** wrapped in React `cache` — one query per episode
  page instead of two.
- **Images:** `loading="lazy" decoding="async"` on 53 `<img>` tags (not the nav
  logo, profile/hero avatars or a page's main cover). New `lib/artwork.ts`
  `artworkAt(url, cssPx)` requests Apple art at display size: Explore's grids
  300px (was 600), search dropdowns 100px, search results 200px.
- **Bugs:** every show's top-rated page was titled "Modern Wisdom"; the
  notification bell set state in an effect (the one eslint error in `src`).
- `next build` passes from a clean `.next`; `tsc` and `eslint src` are clean.

**Deliberately not changed**

- **Public pages are still rendered per request** (audit item 13). Caching them
  means adopting Cache Components and moving the nav's signed-in half behind
  Suspense on every page — a re-architecture, not a fix, and not something to
  push to production untested alongside twenty other changes.
- **Diary and reviews pages still load a user's full history.** Capping them
  hides old entries; doing it properly is pagination, which is a feature.
- **Episode art from feeds is still full size** (often 1400–3000px shown at
  56px). Those are arbitrary hosts with no resizing; the options are Vercel
  image optimisation (cost, allow-list) or swapping in the show's cover
  (changes what people see). Lazy loading takes the edge off meanwhile.
- **Pool size (3 per instance against 15 pooler slots)** and the three small
  read-then-write races (duplicate list position, two watchlists, simultaneous
  mutual follow recorded as FOLLOW not FRIEND) are unchanged.
- **Signup still says "an account with that email already exists".** That
  reveals registered addresses, but the wording was chosen on purpose after
  people got stuck (2026-11-17 entry); swapping it for a silent "check your
  inbox" sends real users to an inbox nothing was sent to. Left for a decision.

**Follow-ups**

- ~~Run `npx prisma migrate deploy` against production.~~ Done and verified
  (see Status). `Notification`, `Feedback` and `RateLimit` now exist.
- Set `HEALTH_CHECK_TOKEN` in Vercel if the detailed health report is wanted.
- Supabase dashboard, not code: turn on "Secure password change" and "Secure
  email change" (Auth settings). The session cookies are readable by page
  JavaScript, so a stolen token can call Supabase's API directly.
- Not exercised against live Supabase: the `amr` check on a real reset link,
  and the `must_set_password` path. **Test a password reset end to end after
  deploying**; if it is refused, the server log line `[reset-password] refused`
  prints the methods the session actually carried.

### 2026-11-18 — /log page: centred card, large search bar

- **Branch:** `main`
- **Requested by:** Phillip — screenshot of `/log`: "fix this page, it looks
  kinda ugly and the bar is too far up".
- **Status:** Complete.

**What changed**

- **Position:** `.main` now fills the height between the nav and footer
  (`100svh` minus both) and centres its content. The page is short, so the
  search used to sit near the top and the footer floated halfway up the screen.
  On phones the card sits at the top instead.
- **One card**, using the site's `--surface` with a faint `--accent-blue` glow at
  the top: a mic badge in `--btn-primary-blue`, "Log podcast", the lead line
  "Find a show or episode you listened to, then rate and review it." (replaces
  "Pick what you listened to."), the search, and a three-step strip:
  1 Find it · 2 Rate it · 3 Review it (optional).
- **`AddPodcastsBar` gained `size="large"` and `autoFocus`.** Large is full width,
  56px, pill-shaped, with a search icon, a focus glow, and a dropdown as wide as
  the bar with bigger rows. `/log` uses both, so you can type immediately. Next
  listening and list pages keep the default size, unchanged.
- In pick mode (only `/log`) each result shows `›` instead of `+`: choosing one
  takes you to rating it, it doesn't add it anywhere.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/log/page.tsx` | Modified — card, badge, lead, steps |
| `src/app/log/LogClient.tsx` | Modified — large, autofocused bar; old hint removed |
| `src/app/log/log.module.css` | Rewritten — full-height centring, card, steps, breakpoints |
| `src/components/AddPodcastsBar.tsx` | Modified — `size`, `autoFocus`, `›` in pick mode |
| `src/components/addPodcastsBar.module.css` | Modified — `.large` variant |

**Why**

Checked through a temporary route (deleted) at 1470×900 and 390×760: the card
is centred, the input is focused on load, a search for "huberman" opens a
full-width dropdown, and there's no horizontal overflow. `tsc` and eslint clean.
Logged-out `/log` still redirects to `/login`.

Note for whoever runs the dev server next: after pulling `ca62d7a` (feedback
form, new Prisma model), `npx prisma generate` and a dev server restart are
needed. Without them `tsc` fails on `db.feedback`, and the dev overlay showed
a red issue until the server was restarted.

**Follow-ups**

- None.

### 2026-11-17 — Feedback form at /contact

- **Branch:** `main`
- **Requested by:** Sasha — supplied a mock ("Give us Feedback!", Name / Email /
  Message, blue pill Submit) and asked whether it should live on the landing and
  home pages or as its own link. Then: "build it".
- **Status:** Complete and verified. **Needs one environment variable set
  before it delivers anything** — see Follow-ups.

**A page, not a section — and it replaces the footer's `mailto:`**

The footer's "Contact us" was `mailto:podtracker13@gmail.com`. That link does
nothing at all for anyone without a desktop mail client configured, which is
most people, and it published the address to every scraper. The form supersedes
it; the footer keeps one link rather than gaining a second, because a footer
offering both "Contact us" and "Feedback" makes people stop and choose.

Not embedded on the landing page: it would compete with "Create account" for
attention from people who have not used the site yet and so have nothing to say
about it. Not on every page: a larger surface to keep free of spam.

The old footer comment argued against a form on the grounds that there was no
mail backend and one going silently nowhere would be worse than none. That
objection is answered rather than ignored — see below.

**Two delivery paths, and failure is reported**

A Discord webhook (`DISCORD_FEEDBACK_WEBHOOK_URL`) because that is somewhere
Sasha already is, and a `Feedback` row because the privacy policy points people
here to exercise their rights and a channel that can silently drop a request is
a compliance problem rather than an annoyance.

**Either succeeding is a success; only when both fail does the route return
503** — and then it says so and gives the email address, instead of thanking
somebody for a message that went nowhere. This is deliberately the opposite of
what notifications did three days ago, where a failed write was swallowed and
the feature looked healthy while being completely broken.

It therefore works with the migration unapplied, which matters because
migrations currently cannot be applied to production at all.

| File | Change |
| --- | --- |
| `prisma/schema.prisma` | `Feedback` model, `User.feedback` relation |
| `migrations/20261117090000_add_feedback` | FK `ON DELETE CASCADE` |
| `src/app/contact/page.tsx` + `ContactForm.tsx` + `.module.css` | The page |
| `src/app/api/feedback/route.ts` | Rate limit, honeypot, validation, both deliveries |
| `src/components/SiteFooter.tsx` | "Contact us" now points at `/contact` |
| `src/app/privacy/page.tsx` | Form listed as a contact channel; free-text messages added to what is collected |
| `docs/apply-feedback-by-hand.sql` | SQL-editor route, as for notifications |

**Decisions worth knowing**

- **Only the message is required.** Demanding contact details costs you exactly
  the feedback from people who cannot be bothered to give them. Name and email
  prefill for signed-in senders.
- **The session decides who sent it, never the form.** `userId` is read
  server-side; the typed name is unverified text and must never be rendered as
  identity.
- **`allowed_mentions: { parse: [] }` on the Discord post is not optional.**
  Without it anyone could type `@everyone` into the box and ping the whole
  server — attacker-controlled text posted by a trusted integration.
- **Account deletion cascades to feedback.** The privacy policy promises
  deletion removes personal data and a message holds whatever its author typed.
  Signed-out messages are attached to nobody and survive.
- **The honeypot is positioned off-screen, not `display: none`** — the better
  bots skip hidden fields. A filled honeypot gets a 200, because a bot told it
  failed retries with the field blank.

**Verified**

14 assertions against a real Postgres (storage, optional fields, a
5000-character message, attribution, cascade on account deletion, and that a
missing table rejects as P2021 rather than hanging). 32 in a browser against
the real page with the API stubbed: the mock's colours (`#7bbaff` pill with
white text, `#c3dbff` fields), submit disabled until there is a message, the
honeypot off-screen and out of keyboard order, the payload actually sent,
the thank-you state, "send another", a 400 showing the server's wording, **a
503 not saying thanks**, and no horizontal overflow at 390px. `tsc`, `eslint`
and a production build clean.

Two test assertions were wrong and were fixed rather than the code: Playwright
counts an off-screen element as visible, and `getByRole("alert")` also matches
Next's route announcer.

**Follow-ups**

- **`DISCORD_FEEDBACK_WEBHOOK_URL` is still not set in Vercel.** This is now the
  only thing between the form and working delivery. Messages reach the
  `Feedback` table, but nobody is notified, so they sit unread until somebody
  queries for them. Sasha can set this himself; it needs no Supabase access.
- ~~`docs/apply-feedback-by-hand.sql` has not been run.~~ **Not needed** —
  Phillip ran `prisma migrate deploy` on 2026-11-18 and `Feedback` exists in
  production. The hand-apply file stays in `docs/` as the documented route for
  the next time the connection string is unavailable.
- **Nothing reads the stored feedback yet.** No admin page, no script. With the
  webhook unset there is currently *no* reading surface at all, which makes a
  `npm run feedback` listing more than a nicety.
- ~~Next.js reports a known security vulnerability.~~ **Upgraded** to `^16.4.6`
  on 2026-11-18. For the record, neither advisory ever applied to this codebase:
  both concerned the `'use cache'` directive, which is not used here — only
  `unstable_cache`, which is a vector only when it wraps a `'use cache'`
  function.

---

### 2026-11-17 — Nav search: loading state, keyboard, "see all", clear, polish

- **Branch:** `main`
- **Requested by:** Phillip — "make the search bar at the top better".
- **Status:** Complete.

**What changed**

- **"Searching…" instead of a false "No matches."** The dropdown said "No
  matches." for the 200ms debounce plus the round trip on every first query. A
  new `useSearchResultsState` in `useSearchResults.ts` also returns `loading`,
  derived from whether the stored results answer the current query. The
  original `useSearchResults` now wraps it, so the other two search bars are
  unchanged.
- **Keyboard:** ↑/↓ move a highlight through results, Enter opens the highlighted
  one (or the results page if none is highlighted), Escape closes. **`/` from
  anywhere on the page focuses the search** unless you're typing in a field. A
  small `/` key hint shows in the empty box on desktop. Combobox/listbox ARIA
  roles were added.
- **"See all results for "q" →"** row at the foot of the dropdown. `/search`
  could only be reached by pressing Enter, which nothing on screen mentioned.
- **Clear (×) button** while there's text. The placeholder now reads "Search
  podcasts, people…".
- **Look:** 38px tall, 260px wide (300px while focused), hairline border, still
  `--page-bg-alt` when idle (opaque, per CLAUDE.md). Dropdown rows are rounded
  with a blue-tinted highlight instead of rules between them; long titles
  ellipsize.
- **Below 1100px** the dropdown hangs from the whole nav bar with a 12px margin
  each side. Anchored to the box, it ran off the left edge of a phone.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/SearchBox.tsx` | Modified — keyboard nav, `/` shortcut, clear, see-all row, loading text, ARIA |
| `src/components/useSearchResults.ts` | Modified — `useSearchResultsState` with `loading`; old hook wraps it |
| `src/app/globals.css` | Modified — search box, kbd hint, clear button, dropdown rows, see-all row, narrow-screen anchoring |

**Why**

Checked by driving it in headless Chrome at 1440px, 1000px and 390px: "/"
focuses the box, "Searching…" shows then results, two ArrowDowns plus Enter
landed on the second result's page. `tsc` clean; eslint clean on changed files.

**Follow-ups**

- Pre-existing, not touched: `eslint src/components` fails on
  `NotificationBell.tsx:43` (setState in an effect). `/explore` is 2px wider
  than a 1000px viewport, with or without this change.

### 2026-11-17 — Home page ("Good to see you …!") redesigned within the palette

- **Branch:** `main`
- **Requested by:** Phillip — "I also want the page that says nice to see you
  phil look way better, like 10x better".
- **Status:** Complete. Not yet seen by Sasha.

**What changed**

- **The greeting is a card** in the content-box blue (`--accent-blue`) with a soft
  white corner glow. It shows the viewer's avatar (links to their profile), the
  greeting, a one-line lead, and **three stat pills** (shows followed / logged /
  reviews), each linking to the matching page. **+ Log podcast** and
  **Explore** buttons sit on the right; for an account that follows nothing,
  Explore reads "Find shows to follow".
- **No subtitle under the greeting** (Phillip, follow-up: "get rid of those").
  It repeated the section title below it. The one exception is an account that
  follows nothing, which still gets "Follow a few shows and their new episodes
  turn up here.", since there it tells you what to do.
- **New episodes have visible captions:** title (2 lines), then show · date. Before,
  it was twelve unlabelled images whose names only appeared on hover, and never
  on a phone. The hover card is gone because the caption replaces it. Art is
  shown whole over a blurred copy of itself (the profile's treatment), not
  cropped to 16:9. Four columns instead of three, so 12 episodes fill 3 rows.
- **Trending reviews are cards** (the profile's panel surface), with larger text,
  tier pills, and a lift on hover. Review text is still Roboto. Show and episode
  names are still not printed on the card (CLAUDE.md).
- **Popular podcasts:** rounded, shadowed, lifting on hover.
- Sections are separated by space instead of `hr` rules. `main` is 1080px wide
  (was 960px). The phone layout was rewritten: the hero stacks and centres, and
  episodes and podcasts go two-up.
- **Structure:** `page.tsx` is now just the auth gate. The body moved to
  `HomeFeed.tsx`, which takes the user as a prop. That made the populated page
  checkable from a temporary route without signing in (deleted before
  committing). The stats are three indexed counts; if they fail, the pills are
  dropped and the page still renders.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/home/HomeFeed.tsx` | Added — the page body, greeting card, viewer stats |
| `src/app/home/page.tsx` | Modified — auth gate + `HomeFeed` |
| `src/app/home/home.module.css` | Modified — hero card, episode captions, review cards, podcast tiles, breakpoints |

**Why**

The page was all images and plain text. You couldn't tell what an episode was,
and nothing on it was about the person signed in. Every colour is an existing
token and the fonts are unchanged; the greeting subtitle stays Roboto italic
as before. Checked with screenshots at 1440px (Sasha's account, 10 follows, and
a follows-nothing account) and at 390px. No horizontal overflow. `tsc` and eslint
clean. Logged-out `/home` still redirects to `/login`.

**Follow-ups**

- Sasha hasn't seen it. The greeting card, stat pills, hero buttons and episode
  captions are additions his frames don't show. Raise them with him.
- Not viewed in a real signed-in session; it was rendered through `HomeFeed`
  directly with real account data.

### 2026-11-17 — Signed-in nav decluttered: Profile becomes a dropdown

- **Branch:** `main`
- **Requested by:** Phillip — sent a screenshot of the signed-in nav: "de clutter
  this maybe make it a drop down".
- **Status:** Complete. Not yet seen by Sasha.

**What changed**

- **`Profile` is now `Profile ▾`**, opening Your profile · Settings · Donate ·
  Logout (new `src/components/ProfileMenu.tsx`). The bar goes from eight items
  to six: Home, Profile ▾, Following, Explore, + Log podcast, bell.
- **Settings is in the nav for the first time.** It was only reachable through
  Edit profile.
- Closes on outside click, Escape, or choosing an item. The trigger has the
  other links' pill hover and active state; the list is styled like the search
  dropdown (white, `--radius-md`, `--shadow-lg`).
- **Phone (≤1100px):** no menu inside the burger menu. The trigger is hidden and
  the four links render as ordinary panel rows via `display: contents`. Your
  profile keeps Profile's old position; Settings, Donate and Logout move to the
  end, Logout last.
- `LogoutButton` takes an optional `className`; without one it renders as before.
- Fixed in passing: the burger panel's row dividers curved at the ends because
  the desktop pill `border-radius` leaked into the rows.
- The logged-out nav is unchanged.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/ProfileMenu.tsx` | Added — the dropdown |
| `src/components/SiteNav.tsx` | Modified — Profile link, Logout and Donate replaced by `ProfileMenu` |
| `src/components/LogoutButton.tsx` | Modified — optional `className` |
| `src/app/globals.css` | Modified — `.profile-menu*` styles, phone rows, divider radius |
| `CLAUDE.md` | Modified — the nav section notes the dropdown |

**Why**

Profile was chosen as the trigger because everything moved into it belongs to
your account. Following and + Log podcast stayed in the bar because they are
primary items in CLAUDE.md's nav list. Checked with a temporary route that
rendered the signed-in nav markup (deleted before committing, so no test
account was needed), screenshotted with the menu open at 1440px and 1150px,
and with the burger open at 390px. No horizontal overflow. `tsc` and eslint clean.

**Follow-ups**

- Sasha's nav frames show the flat row; tell him Profile is a menu now.
- Not exercised with a real signed-in session: Logout was not clicked through
  in a browser. Its handler is unchanged.

### 2026-11-17 — Profile page polish: whole covers, a header card, matching panels

- **Branch:** `main`
- **Requested by:** Phillip — "make the personal profile look better, they look
  kinda bad right now again".
- **Status:** Complete. Not yet seen by Sasha.

**What changed**

- **Recent-log covers are no longer cropped.** Square cover art was forced into
  the 16:10 slot with `object-fit: cover`, slicing printed titles in half
  ("Secret Podcast", "The Rest Is History", "Zohran Mamdani"). A new
  `ListeningThumb` keeps the 16:10 slot but shows the whole cover, with a blurred
  copy of the same art filling the sides — the show page's cover-glow idea.
- **The header is one card** (`--surface`, the calendar's existing card style).
  Name, avatar and tabs used to float as three unrelated columns; the `hr`
  under it is hidden because the card edge already separates it.
- **Bottom row: all three columns are panels**, not just the calendar (whose own
  card is switched off inside a panel). Aligned to the top, not stretched, so two
  short panels aren't mostly empty.
- **Smaller fixes:** rating labels under covers are tier-tinted pills (the landing
  page's `color-mix` treatment); empty rating tracks are visible (`#ececec` was
  near-invisible on the page grey); the Next listening strip shrinks to fit its
  panel and its "+N" tile lost a stray link underline; calendar day cells are
  square, so listened-day rings are circles of one size, not ovals; follower
  numbers are larger with muted labels; tabs no longer jump 2px when active;
  `Edit profile` is a pill like the follow buttons.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/user/[username]/page.tsx` | Modified — `ListeningThumb`, panel classes on the bottom columns (real and demo branches) |
| `src/app/user/[username]/profile.module.css` | Modified — header card, cover frame, pills, panels, calendar cells, strip sizing, phone centring |

**Why**

No profile frames were on disk, so this follows the same rule as the earlier
"feel" polish: corners, depth, alignment and cropping only. No new colours,
no font changes, column layout unchanged. Checked with screenshots at 1440px
(a full profile and a one-log profile) and at 390px via DevTools emulation:
no horizontal overflow. `tsc` and eslint clean.

**Follow-ups**

- Sasha hasn't seen it. The header card and panels are containers the Figma
  may not draw. Revert whichever parts he doesn't want.
- Profile sub-pages (`profileSub.module.css`: reviews, lists, diary, favourites)
  were not touched.

### 2026-11-17 — Deleted accounts kept their email: orphaned profiles, and a trigger so it stops

- **Branch:** `main`
- **Requested by:** Phillip — "how do i delete users cause i dletyed one of my
  accpunts but it still said that there are people with the same email".
- **Status:** Complete. Eight orphaned profiles deliberately left — see below.

**The cause**

An account is two rows: Supabase's `auth.users` login and our `User` profile.
Settings → Delete account removes both. **Deleting a user from the Supabase
dashboard removed only the login.** The profile stayed, still holding
`User.email @unique`, so signing up again went: Supabase creates a fresh login →
our profile insert hits P2002 on email → "An account with that email already
exists" — and the fresh login is left without a profile, orphaned the other way.

Compared the two tables directly (`auth.users` is readable over `DATABASE_URL`;
there is no `SUPABASE_SERVICE_ROLE_KEY` in Phillip's `.env`): **46 logins, 59
profiles; 16 profiles with no login, 3 unconfirmed logins with no profile**
(from failed re-signups on 2026-11-09 and today).

**What was done**

- **Deleted 8 orphaned profiles Phillip identified as his test accounts:**
  `@foongouse`, `@a0iergn`, `@Phil`, `@sregsererg`, `@aiuerbgiuarg`,
  `@foongous`, `@trpoyewj`, `@goose`. The delete matched only profiles that
  still had no login. `@Phil` held 1 review and 1 rating, which cascaded with it.
- **The 3 orphaned logins were left alone on purpose.** They are unconfirmed,
  and a repeat signup with the same email gets the existing unconfirmed user
  back from Supabase, whose profile insert now succeeds. They heal on use.
- **Trigger `on_auth_user_deleted`** on `auth.users`
  (`prisma/migrations/20261117000000_delete_profile_with_auth_user`): deleting a
  login deletes the profile, and through cascades everything it owns.
  `SECURITY DEFINER` with an empty `search_path`, because the delete runs as
  Supabase's auth role. Guarded on `auth.users` existing, so Prisma's plain
  shadow database for `migrate dev` skips it rather than failing — **that
  guard was not exercised against a shadow database here.**
- **Applied to production by hand** with `prisma db execute`, then recorded with
  `prisma migrate resolve --applied`, deliberately **not** `migrate deploy`,
  which would also have applied the outstanding notifications migration — not
  what was asked, and its own decision.

**Verification**

Trigger present and enabled in `pg_trigger`. Tested inside a transaction that
was then rolled back: inserted a throwaway login and profile, deleted the login,
the profile went with it (1 → 0); nothing remained after the rollback.

**Files touched**

| File | Change |
| --- | --- |
| `prisma/migrations/20261117000000_delete_profile_with_auth_user/migration.sql` | Added — the trigger |
| `CLAUDE.md` | Modified — gotcha about dashboard deletion |

**Follow-ups**

- **8 orphaned profiles remain**, not Phillip's: `@J_`, `@Sasha (co-founder)`,
  `@D`, `@qowirgnaoerg`, `@a;owrugb;iaurgb`, `@roy`, `@Jamie`, `@goose!`. None
  can be logged into, all hold no logs, ratings or lists, and each blocks its
  email from signing up again. Delete them if their owners agree; the trigger
  does not touch rows that already exist.
- **The notifications migration (`20261114202756`) is still not applied to
  production** — `prisma migrate status` confirmed it today. Phillip's `.env`
  reaches production Supabase directly, so `npx prisma migrate deploy` from his
  machine would apply it; not done here because it was not asked for.
- Whether `SUPABASE_SERVICE_ROLE_KEY` is set **on Vercel** was not checked (no
  Vercel CLI). Without it, Settings → Delete account refuses and tells the
  person to email — which may be how the dashboard route got used.

---

### 2026-11-17 — SEO round three: a sitemap that actually lists the site, and ratings in search results

- **Branch:** `main`
- **Requested by:** Phillip — "i need you to seo the website so it shows up
  when people look stuf up".
- **Status:** Complete in code. The highest-value remaining step is not code —
  see Follow-ups.

**What was found on the live site first**

Two SEO passes (both 2026-09-10) had already done titles, descriptions,
robots.txt, structured data and `noindex`. So this started by checking what
production actually serves rather than redoing them. Titles, description and
canonical were fine. **The sitemap was not: it listed 10 URLs** — the static
pages only, none of the 100 shows it is meant to carry.

Two causes, stacked:

1. **Apple's chart failed during the build.** Apple has moved the host to
   `rss.marketingtools.apple.com` (the old one only 301s), and the new one is
   flaky: within one minute it answered 502, 502, a 26s response, and a 30s
   timeout. The sitemap swallowed the failure and returned the static list.
2. **Vercel then served that as a static file, forever.** `revalidate = 3600`
   was set and `next build` reports the route as `1h` ISR, yet production
   returned `accept-ranges`, an `etag` and a fixed `last-modified`, with
   `age` over 24h and `lastmod` stamped at the deploy. The hourly refresh
   never ran. Why Vercel treated it as static was not established — no Vercel
   CLI or logs in this session — so the fix does not depend on it.

**What changed**

- **`src/app/sitemap.ts`** — rendered per request via `await connection()`.
  Not `force-dynamic`: that would turn off the chart fetch's own one-hour cache
  and call Apple on every hit. It now also lists **Podtracker's own pages**:
  shows and episodes someone has rated, logged or followed, every review,
  every list with items (not Next listening), and every profile with activity.
  Each source fails soft. `lastModified` was dropped wherever it was a lie
  ("now" on every url teaches Google to ignore the field) and kept only on
  reviews, which are never edited. Locally: **179 URLs, 0.8s**, against 10 live.
- **`AggregateRating`** on show and episode pages — the follow-up the
  2026-09-10 entry held back because ratings were mock. They are real now
  (since 2026-10-03). Built by `aggregateRatingSchema` in `ratingScale.ts`
  from the same summary the page renders, on the site's own 1–4 scale
  (`bestRating`/`worstRating` derived from `TIER_SCORE`). `ratingCount` is
  `scored`, not `total`, since Didn't finish is not in the average. Absent
  when nothing scoreable is rated.
- **`Review`** markup on review pages, with `itemReviewed` the show or episode
  and `reviewRating` the author's tier. Didn't finish is left out rather than
  marked up as the worst score.
- **Apple chart host** updated in `popularPodcasts.ts` and
  `trendingEpisodes.ts`, plus a **10s timeout** on both fetches. Without it a
  hung Apple request held Explore, home or the sitemap open until the function
  was killed. An aborted fetch is not cached, so the next request retries.
  CLAUDE.md's mention of the host updated to match.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/sitemap.ts` | Modified — per-request, database-backed entries, honest lastmod |
| `src/lib/ratingScale.ts` | Modified — `aggregateRatingSchema`, `tierRatingSchema`, scale ends |
| `src/app/podcast/[id]/page.tsx` | Modified — `aggregateRating` on `PodcastSeries` |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — `aggregateRating` on `PodcastEpisode` |
| `src/app/review/[id]/page.tsx` | Modified — `Review` JSON-LD |
| `src/lib/popularPodcasts.ts` | Modified — new host, timeout |
| `src/lib/trendingEpisodes.ts` | Modified — new host, timeout |
| `CLAUDE.md` | Modified — Apple chart host |

**Verification**

`tsc` and `eslint` clean; `npm run build` exit 0 with `/sitemap.xml` now `ƒ`.
Ran `next start` against the real database and requested **every one of the
169 non-static sitemap URLs**: 168 × 200, 1 × 404. The 404 is
`/podcast/6813710385`, a show Apple has removed (`lookup` returns
`resultCount: 0`); it 404s on production too. Left in — Google drops a 404 from
a sitemap without penalty, and checking Apple per show would make the sitemap
slow. JSON-LD parsed on sample pages: rated shows and episodes carry their real
average and count, an unrated show carries none, reviews carry the author's
rating. Apple 502'd during the build here too, and the build was unaffected.

**Follow-ups**

- **Google Search Console is still the biggest lever, and still not done as far
  as this repo knows.** Verify `podtracker.studio`, submit `/sitemap.xml`, and
  use URL Inspection → Request indexing on the landing page. It also reports
  whether Google accepts the new rating markup. Bing Webmaster Tools covers
  Bing and DuckDuckGo. Needs whoever owns the domain's DNS.
- **Check the deployed sitemap** returns ~180 URLs and a changing response, not
  `accept-ranges`/`etag` — that confirms the static-file problem is gone.
- **Google may decline the rating stars**: the page shows the average as a tier
  label ("Recommend"), not the number the markup carries. That is a design
  question for Sasha, not something to change unasked.
- **A 1200×630 share image** is still outstanding from 2026-09-10 (needs Sasha).
- Ranking for generic words like "podcast" is not achievable and was not
  attempted — see the 2026-09-10 entries.

---

### 2026-11-16 — Fazier launch badge on the landing page

- **Branch:** `main`
- **Requested by:** Sasha — "can you add this embedded code", with Fazier's
  `<a><img>` snippet.
- **Status:** Complete, but **not seen rendered** — see below.

**What changed**

| File | Change |
| --- | --- |
| `src/app/page.tsx` | Modified — the badge, under the hero's Create account / Login buttons |
| `src/app/landing.module.css` | Modified — `.launchBadge`, placement only |

Fazier's snippet converted to JSX. One change to it: `rel="noopener
noreferrer"` on the link, which `target="_blank"` needs so the opened page
cannot reach back through `window.opener`. The doubled slash in
`/api/v1//public/` is Fazier's own and was kept verbatim.

**Where it sits**

At the foot of the landing page, after the ratings and above the footer, at
180px wide. It was first placed under the hero buttons at Fazier's own 250px;
Sasha asked for it moved down and made smaller, so that is where it is. There
is no Figma frame for a third-party launch badge and there never will be, so
the usual "ask rather than invent" rule had nothing to defer to.

The landing page specifically because that page only renders for logged-out
visitors — which is exactly who a launch badge is for. Signed-in people are
redirected to `/home` and never see it.

**Not verified in a browser**

`fazier.com` is not reachable from the session's network, so the badge could
not be fetched and the page was never rendered with it in place. `tsc` and
`eslint` are clean, which covers the code but says nothing about how it looks.
No height is set on the image — Fazier's snippet gives only a width and
guessing the aspect ratio would be worse than the small layout shift. Sasha was
asked to look at the deployed page.

**Follow-ups**

- **Fazier sees every landing-page visitor's IP and user agent**, because the
  badge is hot-linked from their server. The privacy policy names its
  processors individually, so this arguably belongs in that table. Raised with
  Sasha, not acted on. Self-hosting the SVG in `public/` would remove the
  question entirely, and would also survive Fazier changing or removing the
  file — but it would freeze the badge if theirs is dynamic, which could not be
  checked from here.

### 2026-11-14 — Follow people, friends, and notifications

- **Branch:** `main`
- **Requested by:** Sasha — "I'm deciding to build the follow/friends feature
  right now and I now want to create a notifications part as well, so whenever
  someone follows another, they get a notification… Make sure friends is only
  when two people follow each other, and the friends button is at the same spot
  where following would be." Supplied two Figma zips.
- **Status:** Complete. One deliberate gap, below.

**The two frames disagreed, and his sentence resolved it**

He sent "Profile page 3" and "Profile page 4". Their nav frames are identical;
their profile frames are not:

| Frame | Button states | Model |
| --- | --- | --- |
| Profile page 3 | `+ Friend request` / `Requested` / `Friends` | Facebook: request, then accept |
| Profile page 4 | `+ Follow` / `Following` / `Friends` | Twitter: follow freely, mutual becomes friends |

"Friends is only when two people follow each other" is the second, so **Profile
page 4 was built** and page 3 treated as an alternative he explored. He was told
which was picked and why.

**Friends are derived, never stored**

There is no friends table and no accept step. Two people are friends when each
follows the other, which is a query over `Follow`. A friends row would be a
second source of truth that can disagree with the follows underneath it — a
friendship surviving a vanished follow. `src/lib/userFollow.ts` holds
`getFollowState` (one round trip, both directions) and `getFollowCounts`.

**Notification type is fixed when it happens, not derived when read**

`NotificationType` is `FOLLOW` or `FRIEND`, chosen when the follow is written
and never recomputed. Deriving it at read time would mean "X followed you"
silently became "you're friends now" the day you followed back, rewriting the
record of what actually happened. The test asserts the original `FOLLOW` is
still `FOLLOW` after the follow-back.

**What was built**

| File | What |
| --- | --- |
| `prisma/schema.prisma` | `NotificationType` enum, `Notification` model, two relations on `User` |
| `migrations/20261114202756_add_notifications` | Both foreign keys `ON DELETE CASCADE`, so account deletion still works |
| `src/lib/userFollow.ts` | `getFollowState`, `getFollowCounts` |
| `src/lib/notifications.ts` | Unread count, list, mark-all-read |
| `src/app/api/user/follow/route.ts` | POST/DELETE. **Not** `/api/follow`, which follows a *show* |
| `src/components/UserFollowButton.tsx` | The three states, optimistic |
| `src/components/SiteNav.tsx` + `icons.tsx` | Bell with unread badge, far right after "+ Log podcast", per Frame 21 |
| `src/components/NotificationBell.tsx` + `.module.css` | The popup the bell opens |
| `src/app/api/notifications/route.ts` | The list, fetched when the popup opens |

**Decisions worth knowing**

- **Following twice writes one notification**, not two. The POST checks for an
  existing follow before writing anything. A double click or a stale button
  cannot spam somebody.
- **Unfollowing leaves the notification.** The follow genuinely happened, and
  deleting the record would let someone poke at a person's notifications and
  then erase the evidence.
- **Unfollowing from either side breaks the friendship**, for both. Tested.
- **The badge count is read with the rest of the nav**, server-side, with no
  polling — so it updates on navigation. Wrapped in try/catch: a database blip
  should cost the badge, not the navigation on every page.
- **Capped at "9+"** so a long run of unread cannot push the nav around.
- **Genres was not added back to the nav**, though both frames show it. It was
  deliberately cut from MVP and the frames are a known divergence.

**Verified against a real Postgres, not by inspection**

38 assertions, all passing: the state machine from both directions; counts after
each step; one notification per follow and none to yourself; repeat-follow
writing nothing; `FRIEND` on the follow-back while the earlier `FOLLOW` stays
`FOLLOW`; unfollow breaking the friendship both ways while notifications
survive; a third person not contaminating the pair; the unread badge clearing on
read; and deleting an account taking the notifications it *caused* as well as
the ones it received.

Also: `tsc` clean, production build successful, and the three button states
rendered and screenshotted — `#7bbaff` for both blue states, `#28ba60` for
Friends, all fully rounded, matching the frame. The bell renders at the far
right with the red count and no horizontal overflow.

---

**Later the same day: the follow button did nothing in production**

Sasha reported it and guessed friends was too complex and should come out. It
was not the cause, and it stayed.

The cause was mine. The follow and its notification were written in one
`$transaction`, on the reasoning that a follow should never exist without its
notification. **That is the wrong priority, and it is also a trap on this
project specifically**: `build` is `next build` and nothing else — nothing runs
`prisma migrate deploy` on Vercel, so migrations are applied by hand. The
`Notification` table did not exist in production. Every insert failed, took the
follow down with it, and the optimistic button reverted with no error anyone
could see. Locally the table existed, so the feature tested perfectly.

The fix is to decouple them. The follow is written on its own; the notification
follows in its own `try`, and a failure is logged with a line naming the missing
migration as the likely cause. Following is what the person clicked; a
notification is a courtesy to somebody else, and the courtesy failing must not
cost the click. Everything the transaction was protecting still holds —
following twice still writes one notification, because the existing follow is
read first.

**The lesson worth keeping:** on this project, anything behind a new migration
has to degrade rather than fail, because there is a window — however short —
where the code is deployed and the table is not. Both of the new read paths were
already written that way; the write path was not.

**The notifications page became a popup**

Sasha: "I dont think theres a point design a whole new page for the bell, rather
create a generic popup… Just a simple white popup." So `src/app/notifications/`
is deleted, along with its `robots.ts` entry and the now-dead `nav-bell` rules
in `globals.css`.

The count still comes from the server with the rest of the nav, because it has
to be visible without clicking. The list does not — it is fetched when the popup
opens, since nobody needs twenty notifications attached to every render of every
page. Opening clears the badge, and each row's unread flag is captured before
the marking happens, so the popup you just opened still shows which ones were
new. `/api/notifications` returns an empty list rather than an error if the
table is missing — same reasoning as above.

Nothing was invented: white surface, the site's existing `--radius-lg` and
`--shadow-md`, the unread tint from `--accent-blue`, the avatar size from the
profile's friends row.

**Unfollowing now asks first**

Sasha: "if you press on the button when you already follow, create a message
that asks if they're sure they want to unfollow". A small modal — "Unfollow
Carol Example?" — with Cancel focused, Escape and backdrop-click to dismiss.

Following stays optimistic; unfollowing is not, because it now has a
confirmation step and nothing is gained by pretending it already happened. The
backdrop is the one from `addPodcastsPopup`, the card from `.authWrap`, and the
red confirm button from delete-account.

Re-verified in a browser against stubbed routes: follow sends the POST and shows
"Following" with no dialog; clicking "Friends" opens the dialog and sends
nothing; Cancel sends nothing; Confirm sends the DELETE and returns the button
to "+ Follow". The bell shows "No new notifications" when empty on a white
`rgb(255, 255, 255)` surface, lists "Alice Example followed you" / "Bob Example
followed you back" when not, clears its badge, and closes on click-away.

**2026-11-15: the migration never ran, and two layers hid that**

Recorded earlier in this entry as applied. It was not, and the correction is
the point of this section.

**Layer one: PowerShell refuses to run npm and npx.** Sasha is on Windows with
the default execution policy, which blocks `npm.ps1` and `npx.ps1`
— `cannot be loaded because running scripts is disabled on this system`. So
`npx prisma migrate deploy` died before it reached the database. The project
already contained the evidence that this is normal for his setup: `run-dev.bat`
exists precisely to work around it, and nobody here connected the two.

**Layer two: the site looks identical either way.** The code is deliberately
written to survive a missing `Notification` table — the follow still works, and
`/api/notifications` answered a failed read with an empty list. That renders as
"No new notifications", which cannot be told apart from genuinely having none.
So the bell looked healthy, that was taken as proof the migration had applied,
and the feature was declared working. It had never worked once.

**Both are now fixed.** `/api/notifications` returns `error: true` on a failed
read and the popup says it could not load them, so an outage reads as an outage
instead of as a claim about somebody's account. And `migrate.bat` applies the
migration in a shell that is not subject to the execution policy, then runs
`check-notifications` straight afterwards so the result is reported rather than
assumed.

**The lesson is not "add a .bat".** It is that degrading gracefully and
reporting honestly are different things, and this feature did the first while
skipping the second at every level: the follow swallowed its notification
failure, the API swallowed its read failure, and the popup turned both into a
sentence that sounded like good news. Each was defensible alone. Together they
made a completely broken feature indistinguishable from a working one, and no
amount of looking at the site would ever have revealed it.

**Layer three: it was then applied to the wrong database entirely**

With the execution-policy problem solved, `migrate.bat` ran and reported total
success — `All migrations have been successfully applied`, the table confirmed
present by the check script immediately after. It was a complete success
against **Neon**, which this project abandoned on 2026-09-11:

```
Datasource "db": PostgreSQL database "neondb" at "ep-shy-smoke-...aws.neon.tech"
```

The tell was in the same output and nearly missed: *"Nobody follows anybody
yet"*, on a site where people demonstrably follow each other. Also that it
applied `20261107000000_add_user_theme` as well — that database had not been
touched since before 7 November.

**Why a stale `.env` breaks migrations while the site keeps working.** Two
tools read two different files. Next.js prefers `.env.local` over `.env`, so
the app can be reaching Supabase. The Prisma CLI goes through
`prisma.config.ts`, which does `import "dotenv/config"` — that loads `.env` and
nothing else. So `migrate deploy` can be reaching somewhere else entirely, and
the only symptom is a migration that succeeds against a database nobody reads.

`npm run check:env` now reports which file each tool uses, which database each
names, and whether they agree — hosts only, never passwords, so its output is
safe to paste anywhere. It knows Neon is dead, knows the session pooler must be
on 5432 rather than 6543, and exits non-zero on anything wrong. **`migrate.bat`
runs it first and refuses to migrate if it fails**, because a migration against
the wrong database is worse than one that errors: it reports success.

Run against Sasha's machine it found a single `.env`, naming Neon, and no
`.env.local` at all — so the dev server has been reading Neon too, not just the
CLI. Local development has been writing to an abandoned database since
September.

**Layer four: the connection string cannot be obtained at all**

With Neon ruled out, the obvious fix was to take the real string from Vercel.
It cannot be done. `vercel env ls` shows `DATABASE_URL` with type **Secret**,
and sensitive variables on Vercel are write-only: the dashboard will not
display one, `vercel env pull --environment=production` silently cannot supply
one, and the copy button copies the variable's *name*. That last detail looked
like a UI bug for an hour and is not one.

The proof it had not supplied anything: after a successful
`vercel env pull --environment=production`, `.env` still named Neon — the old
line had simply survived, because nothing replaced it.

**Which produced one genuinely bad hour of reasoning.** The pulled file naming
Neon was read here as "Vercel's production variable *is* Neon, therefore the
live site runs on Neon" — and from that, that Sasha's reviews must be in the
Neon database after all. `npm run stats` against it reported **1 account and
zero of everything else**, which was then read as Neon being dead after all.
Both readings were inferences stacked on an unverified premise. What settled it
was asking Sasha to open the live site and look: his reviews are there, and
ratings affect shows. Production is Supabase, as the documentation said all
along.

**Three times in this one session a conclusion was drawn from a number instead
of from a check**, and twice it was wrong: an empty `Follow` table read as "the
database is unused" when following had simply never worked, and a pulled `.env`
read as "this is what production uses" when the pull had failed to write
anything. The reliable move each time turned out to be the cheap one — look at
the actual site.

**So migrations go through the SQL Editor.**
`docs/apply-notifications-by-hand.sql` is the notifications migration verbatim,
plus the `_prisma_migrations` row Prisma would have written, carrying the real
SHA-256 of `migration.sql` so a later `migrate deploy` treats it as applied
rather than trying to create the table again. Being logged into Supabase is the
only credential it needs. **Not yet run at hand-off.**

One further correction inside this work: `check:env` first told the reader to
fix a stale `.env` with `npm run env:from-clipboard` (wrong — it carries the
old database's password), then to copy the string out of Vercel (wrong — it
cannot be read). It now states both dead ends plainly and points at the SQL
Editor route instead.

Two further things came out of testing with a real second person, neither of
them a code fault:

- **The migration does not backfill.** Follows made before it ran went through
  a database with no `Notification` table, so nothing was recorded and nothing
  appears now. Sasha was offered a backfill script that walks the existing
  `Follow` rows and writes the notification each one would have made, with the
  right `FOLLOW` / `FRIEND` type. He has not taken it up. Worth flagging if he
  does: it would deliver a batch of notifications for follows that are days
  old, all at once.
- **Only following writes a notification. Unfollowing writes nothing.** That is
  deliberate and documented, but a round of testing was lost to it: the advice
  given was "unfollow and refollow", only the unfollow half was done, and the
  absent notification read as the feature still being broken. The comment in
  `src/lib/notifications.ts` now says so explicitly.

**`npm run check:notifications`, because the write is silent when it fails**

Decoupling the notification from the follow bought a working button at the cost
of a silent failure: a notification that does not get written says so in the
server log and nowhere a person would look. When Sasha refollowed somebody and
they still got nothing, there was no way to tell a failed write from a failed
read without guessing — and guessing is what happened first, wrongly.

`scripts/check-notifications.mjs` answers the one question that splits the
problem: **was the row ever written?** It reports whether the table and enum
exist, lists the ten most recent notifications with actor, recipient, type and
read state, and then cross-checks recent follows against them, marking any
follow with no notification beside it. A missing row means the write failed and
the server log has the reason; rows present mean the fault is in the reading.

Raw SQL through `pg`, like `check:db`, so it does not depend on the generated
Prisma client being current on whoever runs it, and it connects the same way
the app does. It prints usernames and never email addresses — output from
scripts like this gets pasted into chats.

Verified against a scratch Postgres on both branches: a seeded database with
three notifications and one deliberately missing one reported `MISSING` against
exactly that follow and `ok` against the rest, and a database with no
`Notification` table reported the unapplied migration and stopped there.

**The bad migration advice was in `check:db` too**, telling anyone who hit it to
use the direct non-pooled string. Corrected in place, with the reason, so the
next person does not go looking for a connection string they do not need.

Also corrected: two comments in `src/lib/notifications.ts` describing behaviour
that no longer exists — one claiming the notification is written in the same transaction as
the follow, which is precisely the thing that broke the button, and one
referring to the deleted notifications page. Comments only, no behaviour
change, `tsc` clean. Commit `a1d0249`.

**Follow-ups**

- **The notifications migration is STILL NOT APPLIED.** This entry briefly
  recorded it as applied on 2026-11-15. That was wrong and is corrected below —
  the command never reached the database. Confirmed by
  `npm run check:notifications`, which reports the table missing. Until it is
  applied, every follow works and no notification is ever recorded.

  For whoever applies it: no separate connection string is needed. The advice
  given first — use the direct, non-pooler string — was wrong for this project.
  `DATABASE_URL` is already the Supabase **session** pooler on 5432, which
  handles DDL and advisory locks fine; only transaction mode on 6543 would not.
  `prisma.config.ts` loads `.env` itself, so there is nothing to pass. On
  Windows, run `migrate.bat` rather than the npx command — see below.
- **The "Your Friends" row on the profile is still demo-only.** It renders from
  `demoFriends` in the `sasha` branch and does not exist on a real profile. The
  frames supplied do not cover it, and there is a design question first: the
  heading says "Your Friends", which does not work when looking at someone
  else. Ask before building.
- Notifications exist only for follows. Likes, comments and list activity would
  all plausibly want them.
- **No notification has ever been delivered to anybody. Unresolved at
  hand-off.** The 38 assertions run against the database and the browser checks
  ran against stubbed routes, so both halves are proven and the join between
  them has never once worked. Sasha unfollowed and refollowed somebody on
  2026-11-15 and they got nothing; that was first misread here as him having
  done only the unfollow, which was wrong — he did both, and the real cause was
  the unapplied migration above. **The next step is `migrate.bat` on his
  machine, which has not been run yet.** Nothing is known to work until it
  reports the table exists and a real follow produces a real notification.
- **Sasha's local `.env` points at the dead Neon database, and there is no
  `.env.local`.** Confirmed 2026-11-15 by `npm run check:env`. So this is the
  worse of the two cases: not just the Prisma CLI but **the local dev server
  too** has been talking to Neon.

  **No data was lost, and nothing needs recovering.** That was briefly written
  here as though it might have been. Sasha works on the deployed site rather
  than locally, so nothing was ever written to Neon — its `Follow` table is
  empty and its `Notification` table had never been written to, which is what
  the check script reported. His reviews are on Supabase, where they have
  always been. The only cost of the stale `.env` is that migrations run from
  his machine land nowhere.
- **Nobody can currently obtain the production connection string, and both
  obvious routes are dead ends.** Vercel stores `DATABASE_URL` as a **Secret**;
  sensitive variables there are write-only, so the dashboard will not show one,
  `vercel env pull` cannot retrieve one, and the copy button copies the
  variable's *name*. Supabase's Connect > ORM panel gives the hostname but
  prints `[YOUR-PASSWORD]`, and `env:from-clipboard` fills that from whatever
  password `.env` already holds — the Neon one — yielding "password
  authentication failed". Either ask whoever set the Vercel variable, or reset
  the Supabase password and update Vercel in the same sitting, with the live
  site down in between. **Unresolved at hand-off**, and `check:env` was briefly
  wrong about this in two different directions before landing here.
- **His `.env` may be missing the Supabase auth keys as well.** If it predates
  the September move it will have none, which would mean local login is broken
  too. `check:env` only inspects `DATABASE_URL`, so this is unverified.
- No email for notifications, and no preference to turn them off. Fine at this
  size; both become necessary if volume grows.
- The badge only refreshes on navigation. Correct for now; polling or a
  websocket is a real cost for little gain at this scale.


### 2026-11-14 — Deletion wording made true in both states

- **Branch:** `main`
- **Requested by:** Sasha — indirectly. He went to fetch
  `SUPABASE_SERVICE_ROLE_KEY`, found he does not have access to it, and said he
  would wait for Phillip. That leaves the live documents overstating the site
  for an open-ended period, which was the one outcome worth avoiding.
- **Status:** Complete and deployed.

**The problem**

`DELETE /api/account` needs the service-role key, which is not set in Vercel.
Without it the route refuses with a 503 and tells the person to email instead —
a deliberate, graceful failure, but it means Terms §10 and Privacy §9 have been
promising self-serve deletion since the documents went public on 2026-11-13,
and clicking the button does not deliver it.

**The fix, and why it is not a revert**

The obvious move was to put the wording back to "email us", as it read between
2026-11-04 and 2026-11-07. That was rejected: it would need flipping again the
moment Phillip sets the key, and whoever sets the key will not think to go and
edit two legal documents.

Instead both places now name **both** routes — the button and the email —
which is true whether or not the key is set:

> You can have your account deleted at any time — use the **Delete account**
> button in your settings, or email us and we'll do it. Either way your
> profile, ratings, reviews, lists and diary entries go with it.

Privacy §12 changed from "If you delete your account" to "When your account is
deleted", which is route-agnostic for the same reason.

**Deliberately not done: making the text conditional on
`isSupabaseAdminConfigured`.** It was tempting — the documents would then be
self-healing. It was rejected because a legal document should be a fixed
published text. Two people loading `/terms` on the same day should not see
different terms because of an environment variable, and the "Last updated" date
would stop tracking the words on the page.

`LAST_UPDATED` on both documents moved to 14 November 2026. The substance is
unchanged — you could always get your account deleted — but the text changed,
and published text changing without its date moving is worse than a date that
moves often.

**When Phillip sets the key:** nothing in either document needs editing. The
button simply starts working and the sentence is still accurate. The comment at
Terms §10 says this, and says not to "tidy" it back to a single route.

**Verified:** `npx tsc --noEmit` clean; production build successful; both pages
render the new wording and show 14 November 2026. The server was confirmed to
have bound cleanly before anything was read from it, after yesterday's episode
with a stale `next-server` serving an old build.

**Follow-ups**

- **Phillip: set `SUPABASE_SERVICE_ROLE_KEY` in Vercel** (Supabase → Project
  Settings → API → `service_role`). Sasha does not have access to it. Until
  then account deletion runs through email, which works but depends on somebody
  reading the inbox.
- Everything else is unchanged from the entries below.


### 2026-11-13 — Minimum age 16 to 13, and the owner's email taken out of this file

- **Branch:** `main`
- **Requested by:** Sasha — "change everything to 13 now please", shortly after
  the documents went live, adding "Idk why I said 16".
- **Status:** Complete and deployed.

**Where 16 came from**

Sasha asked for it on 2026-11-04, when the signup checkbox was built: "a
checkmark that says I'm at least 16 years old". Nothing since had reason to
question it, so when the legal review flagged the three-way age disagreement on
2026-11-12 it was settled at 16 to match the checkbox. The review memo had
recommended 13 as the usual US floor; this returns to that.

**Changed in four places, which is all of them**

| File | What |
| --- | --- |
| `src/app/terms/page.tsx` | §2 minimum age, and both "under 16" sentences |
| `src/app/privacy/page.tsx` | §12 "How old you have to be", and both "under 16" sentences |
| `src/app/signup/SignupForm.tsx` | The consent checkbox label |
| Both pages | `LAST_UPDATED` to 13 November 2026 — a material change to published text |

**The trade-off, accepted knowingly**

A flat 13 drops the UK/EEA carve-out the Terms used to carry. GDPR's default
age for consent to information society services is 16, with member states free
to lower it — the UK and Ireland differ, Germany is 16, France 15. For a US
user base this is fine, and Sasha was told before the change was made. If real
EU users appear, the carve-out goes back; the condition is written into the
comment at Terms §2.

13 sits exactly on the COPPA line rather than below it, so nothing changes
there: the site still does not knowingly collect from anyone under 13.

**Separately: the owner's personal email address was in this file 38 times**

Every entry written in the "Requested by" style named it. **This repository is
public**, and `git log --format=%ae` shows the address appears nowhere in commit
metadata — the commits are authored by `noreply@anthropic.com` and by Phillip's
machine — so this file was the only thing publishing it.

All 38 are now "Sasha". The site's own contact address, `podtracker13@gmail.com`,
is deliberately left alone: it is published on the site on purpose.

**This does not scrub it from git history.** Anyone running `git log -p` on this
file can still find it. Removing it from history means a force-push, which the
working agreement in `CLAUDE.md` forbids and which would disrupt Phillip's
clone. What this change does achieve: the address no longer appears when
browsing the repository, no longer lands in anyone's working copy on clone, and
is no longer the current content that code search indexes. That is a real
improvement without rewriting shared history.

**Do not reintroduce it.** Write "Sasha", not the address.

**A verification trap worth recording**

The first check after the age edit reported 16 everywhere and missing dates,
which looked like the change had silently failed. It had not. A `next-server`
process from an earlier check still held port 3000, so the newly started server
never bound — `errno: -98`, EADDRINUSE, buried in its log — and every request
was answered by the old build.

`CLAUDE.md` already warns that a busy port 3000 is this project's own server.
The lesson to add: **when a server is started in the background, confirm from
its log that it bound before trusting anything it serves.** A failed bind is
invisible from the client side — you get healthy-looking 200s from the wrong
build.

**Verified, after killing the stale process:** `npx tsc --noEmit` clean;
production build successful; `/terms`, `/privacy` and `/signup` each render 13
and none render 16; both documents show "Last updated: 13 November 2026".

**Follow-ups**

- Unchanged from the publication entry below. `SUPABASE_SERVICE_ROLE_KEY` in
  Vercel is still the one outstanding item that makes a published document
  inaccurate.


### 2026-11-13 — Terms and Privacy Policy published

- **Branch:** `legal-pages` merged into `main`
- **Requested by:** Sasha — "include both the terms and
  conditions and private policy in the site as is. Upload them back (make sure
  you link it in the sign up page)."
- **Status:** Live.

**The gate is satisfied, which is why this could merge**

`legal-pages` existed from 2026-11-04 for one reason: `main` auto-deploys, and
an unreviewed legal document should not be public. The review happened — Sasha's
brother read both documents and produced a memo with Harvey — and every
actionable finding was fixed on 2026-11-12. Sasha then asked for them to go up
as they stand.

**The merge**

`main` had moved seven commits ahead (personal themes, backend review fixes,
the Hundred Users analytics add and removal, the `placeholder-cover.svg` fix).
`main` was merged into `legal-pages` first, so conflicts were resolved on the
branch rather than on production.

- `SettingsForm.tsx` auto-merged correctly. Main's new Theme tab and this
  branch's Delete account section do not overlap, and the delete section is
  still inside the auth tab after main restructured the tab conditional from
  two branches to three. Checked by reading the JSX, not assumed.
- `docs/change-log.md` conflicted because both branches added entries at the
  top. Resolved by keeping every entry from both sides and re-sorting
  newest-first: 123 entries, none dropped, same-day ordering preserved from
  each branch.

**What is now live**

- `/terms` — 16 sections, last updated 8 November 2026.
- `/privacy` — 15 sections, last updated 7 November 2026.
- Both linked from the footer, both in `sitemap.xml`, and both linked from the
  signup checkbox, which now reads "I agree to" rather than "I have read".

**Verified before and after merging:** `npx tsc --noEmit` clean; production
build successful; `/`, `/terms`, `/privacy`, `/signup` and `/explore` all 200;
the consent label links to both documents; the footer carries both; the sitemap
lists both; `placeholder-cover.svg` still parses after the merge.

**Published with known gaps, all accepted by Sasha**

These are no longer pre-launch blockers. They are live-site items:

- **No LLC.** He is personally liable for the site. Deferred to ~1,000 users.
- **No DMCA agent registered**, so no §512(c) safe harbour. He has no postal
  address to register with and deferred getting one (a mailbox service is
  roughly $20–30/month; the registration itself is $6 every three years).
  Protection is not retroactive, so it will only cover infringement occurring
  after he files. Exposure today is low — no users, no uploads.
- **Privacy §14's postal address is city-level** ("Ann Arbor, MI 48105").
  Thin rather than wrong: GDPR asks for contact details, which the email
  satisfies, and CCPA's thresholds do not reach this site.
- **Terms §§8, 13, 15 and 16 were drafted by Claude** and have still not been
  read closely by a person. The review memo says so explicitly. Live anyway.

**Follow-ups**

- **`SUPABASE_SERVICE_ROLE_KEY` is still the one thing that makes a published
  document inaccurate.** Terms §10 and Privacy §9 both say you can delete your
  account from your settings. Without that key in Vercel the endpoint returns
  503 and tells the person to email instead — a graceful failure with a working
  fallback, but the documents now overstate the site until it is set. This is
  the highest-priority item on the list and takes two minutes.
- Register the DMCA agent once an address exists.
- Complete the postal address in Privacy §14.
- Have a person read Terms §§8, 13, 15 and 16.
- "Click to accept" for material Terms changes is still not built.


### 2026-11-12 — Legal review came back; every false statement fixed

- **Branch:** `legal-pages`
- **Requested by:** Sasha — his brother (law student) reviewed
  both documents and had Harvey, a legal AI, produce a memo. Sasha relayed the
  findings and said to ignore the LLC recommendation until ~1,000 users.
- **Status:** All actionable findings fixed. **Still not merged** — see
  Follow-ups.

**One correction made to the feedback itself**

The relayed note said DMCA registration "would obligate you to monitor the
website for copyright-infringing content". **17 U.S.C. §512(m) says the
opposite**: safe harbour is expressly not conditioned on monitoring the service
or affirmatively seeking facts indicating infringement. The duties are register
an agent, remove specific content on a valid notice, and implement a
repeat-infringer policy. The Harvey memo agrees — it puts ongoing work at
"almost none until a notice arrives" — so this was a paraphrase slip rather
than a disagreement. Worth correcting because believing it implied patrolling
the site might have deterred the $6 registration, which the memo rates the
best-value step available.

**Privacy Policy — seven template lies, all removed**

Every one was Termly leftover, and each is commented at the line:

| Was | Now |
| --- | --- |
| SCCs used "between our group companies", and "our Standard Contractual Clauses can be provided upon request" | There are no group companies and none were ever signed. §6 says only that the four vendors address transfers in their own standard terms |
| "We have contracts in place" restricting what vendors may do | Nothing bespoke was negotiated. §4 says we are on each vendor's standard published terms |
| Tracking "like web beacons and pixels" | Removed — it contradicted the two-item inventory four lines below |
| "Engage with us… including any marketing or events" | Removed; the site does neither |
| "We do not collect any information from third parties" | False on its face. Reworded to separate information about *shows* (Apple, RSS) from information about *you* |
| Retention: nothing outlives the account | §9 and §12 contradicted that. §7 now states the rule plus both exceptions — backups, and legal/safety records — in one place |
| Australia, New Zealand, South Africa and Canada sections | All removed. The policy claimed to "satisfy" Australian and NZ notice requirements, which nobody had checked. Sections renumbered 13–16 → 12–15 |

**Also added to the Privacy Policy**

- **Performance of a contract** as a legal basis in §3 — the obvious basis for
  running an account somebody asked for, and absent from the generated version.
- **Showing your reviews publicly** as a stated processing purpose in §2, plus
  keeping the site working, and account email. §2 previously listed account
  creation and vital interests only, and never mentioned the main thing the
  site does with what you write.
- **A minimum-age section**, which did not exist at all.
- The **Termly-hosted rights form is gone**; every route is now email. Termly is
  no longer a processor, so §4's four-company table is complete again.

**Minimum age — one number everywhere**

Terms said 13 (16 in the UK/EEA), the signup checkbox said 16, the policy said
nothing. Now **16** in all three. Chosen over the memo's suggestion of 13
because it is what the checkbox already asked people to confirm, it removes the
UK/EEA carve-out, and it keeps COPPA well clear. The cost is losing 13–15 year
olds as users, which Sasha accepted by default.

**Terms**

- **§13 indemnity narrowed.** Covered claims arising because "you broke these
  terms" — broad enough to catch someone running a second account. Now limited
  to what the user posted or did to another person.
- **§15 names a court**: state or federal courts in Washtenaw County, Michigan,
  rather than "the courts there".
- **§4 gained two sentences** the review found missing: that storing content
  necessarily means vendors hold it, and that deleting a rating removes it from
  averages and rankings going forward.
- **Signup checkbox says "I agree to"** rather than "I have read" — the memo
  noted the checkbox is the only place real assent is captured.

**Verified:** `npx tsc --noEmit` clean; production build successful; all nine
flagged phrases absent from the rendered page; sections numbered 1–15 with no
gaps; 24 internal links, none broken; the age reads 16 on `/terms`, `/privacy`
and `/signup`.

**Follow-ups**

- **LLC: deferred by Sasha** until ~1,000 users. Noted, not forgotten — until
  then he is personally liable, and Terms §1 and §15 both change if one is
  formed.
- **Register the DMCA agent** at dmca.copyright.gov (~$6, renew every three
  years), then put the agent's name, address, phone and email in Terms §8.
  Needs a postal address first — a PO box avoids publishing a home address on a
  federal register.
- **Postal address in Privacy §14 is still city-level** ("Ann Arbor, MI 48105").
  Legally thin rather than wrong: GDPR asks for contact details, which the email
  satisfies, and CCPA's thresholds do not reach this site. Complete it before
  launch.
- **"Click to accept" for material Terms changes** — the memo flagged
  continued-use acceptance as weak. That is a product change, not a text one,
  and is not built.
- **A person still needs to read §§8, 13, 15 and 16 of the Terms closely.**
  They were drafted by Claude and the memo says so explicitly.
- `SUPABASE_SERVICE_ROLE_KEY` in Vercel still blocks the merge — account
  deletion refuses without it while three documents promise it.
- `legal-pages` is behind `main` (themes, backend fixes, the SVG fix). Merge
  `main` in before merging out.


### 2026-11-11 — `placeholder-cover.svg` was invalid XML and rendered nowhere

- **Branch:** `main`
- **Requested by:** nobody — found while checking whether `/user/sasha` was fit
  to record a demo video against. Sasha had asked for a shot list.
- **Status:** Complete.

**What was wrong**

The file has been **invalid XML since it was added on 2026-10-19**:

```
error on line 10 at column 21: Comment must not contain '--' (double-hyphen)
```

Its header comment explained which design tokens the artwork uses and wrote
them the normal way, as `--page-bg-alt` and `--didnt-finish`. A double hyphen
inside an XML comment is illegal, so the parse fails, so every browser renders
the file at 0×0 as a broken image. **The comment documenting the artwork is
what broke the artwork.**

**Why it went unnoticed for three weeks**

Everything that is usually checked looked fine. The file exists, the request
returns **HTTP 200**, and the `Content-Type` is **`image/svg+xml`**. `curl`
reports nothing wrong, and so does the network tab. The only visible symptom
is in the DOM: `naturalWidth === 0` with `complete === true`, which means the
browser fetched it and then failed to decode it.

**Blast radius**

37 references across 13 files use it as the fallback whenever real artwork is
missing — the podcast and episode pages, Explore, every profile sub-page,
favourites, creator pages, and the demo profile. So a missing cover has been
showing as a broken-image icon site-wide rather than the neutral grey
placeholder that was intended. On `/user/sasha` that was the three listening
cards and all three next-listening thumbnails.

**The fix**

Token names written without their leading dashes, plus a note in the file
saying why they must stay that way, so the next person documenting them does
not reintroduce it.

**Verified**

- The file parses; **all six SVGs in `public/` parse** (the other five were
  already fine).
- `/user/sasha` renders 19 images with **none broken**, where six were before.
- Production build successful.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/terms/page.tsx` | Modified — §8 expanded, §§13/15/16 added, renumbering, date bumped to 8 November 2026, summary bullet, page comment |
| `docs/privacy-policy-review.md` | Modified — new §2b on the four clauses, and the intro now says where each document's wording came from |

**Also, later the same day — the processors are named in Privacy §4**

Sasha asked whether the summary blocks were all necessary. They are not: the
privacy policy had **three** layers — the plain-English box, Termly's "Summary
of key points", and thirteen per-section "In Short" lines. He chose to keep
Termly's, so nothing was cut.

The audit did turn up a real inconsistency, and that was fixed. The summary
says "four companies help run the site" while §4 listed **seven** categories of
third party. Not a contradiction — Vercel covers three of those categories and
Supabase two — but it reads as one. §4 now keeps Termly's category list and
adds a table naming Vercel, Supabase, Resend and Stripe, what each does, and a
link to each one's privacy notice. The URLs were checked rather than recalled:
Vercel's canonical page is `vercel.com/privacy`, not the `/legal/privacy-policy`
path that an archived PDF points at.

Naming them is also consistent with the document's own §11, which already gives
Minnesota and Oregon residents the right to request a list of specific third
parties. **That table is the most stale-prone thing in either document** — it
has to change whenever the stack does.

**Follow-ups**

- **Register the DMCA designated agent.** Cheapest protection available for a
  site made entirely of user-posted content, and it is not in place.
- Decide the arbitration question with the reviewer.
- Keep Privacy §4's processor table in step with the real stack. Adding a
  service without updating it makes the policy false.
- Everything still outstanding from the two entries below, in particular
  `SUPABASE_SERVICE_ROLE_KEY` in Vercel before this branch can merge.

### 2026-11-11 — Hundred Users analytics, kept off the auth pages

- **Branch:** `main`
- **Requested by:** Sasha — trialled hundredusers.com, liked
  it, asked for their tag in the `<head>` of every page plus a `signup`
  conversion event. Explicitly: don't add other analytics, don't change
  anything else.
- **Status:** **Added, deployed, then REMOVED the same day at Sasha's request**
  — he dropped the subscription. The entry is kept rather than deleted because
  it was live on production for a few hours, and because the auth-token
  finding below is worth keeping whatever analytics gets added next. See
  "Removed again" at the end.

**What changed**

- `src/components/HundredUsersAnalytics.tsx` (new) — `next/script` with
  `strategy="afterInteractive"`, key `hu_8fbd67513003`, **and a guard that
  returns `null` on `/auth/*`**.
- `src/app/layout.tsx` — renders it once, below `SiteAnalytics`.
- `src/app/signup/SignupForm.tsx` — `window.hu?.("signup")` immediately after
  `/api/auth/signup` returns ok, plus a `declare global` so a typo in the event
  name is a compile error rather than a silent miss.

**The one place the request could not be followed literally**

"Every page" would have included `/auth/confirm`, and that is a **rendered
page, not a server redirect** — it shows a "Click below to finish signing in"
button, so the browser sits on:

```
/auth/confirm?token_hash=<live token>&type=signup&next=/home
```

with the full layout mounted. That token is a working sign-in credential for
an hour. Page-view analytics almost universally record `location.href`, so the
tag would have copied live credentials into a third party's database.

This is not hypothetical: `SiteAnalytics`'s `beforeSend` exists for exactly
this reason and strips `/auth/*` query strings before Vercel sees them. The
Hundred Users tag takes a key and nothing else, so there is no hook to strip
with — the only control is not loading it. Hence the wrapper. The cost is that
`/auth/*` page views go uncounted; those are transient steps nobody browses,
and `robots.txt` already excludes them.

`/auth/callback` is a route handler and never runs client JS, so it was never
at risk. The guard is a `startsWith("/auth/")` prefix match anyway, so anything
added under `/auth` later is covered without anyone remembering.

**Verified in a browser, not by inspection**

- Tag present exactly once on `/`, `/explore`, `/terms`, `/signup`, with
  `data-key="hu_8fbd67513003"`.
- **Absent on `/auth/confirm?token_hash=…`, with no fetch attempted.**
- Still exactly one tag after a client-side navigation — not two.
- `signup` fires exactly once on a successful signup (API stubbed), and
  **nothing fires when signup fails** with a 409.
- `npx tsc --noEmit` clean, production build successful.

**Note on the vendor.** Sasha asked first whether hundredusers.com was
legitimate. It could not be verified from here — the domain is outside this
session's allowed network list, and a web search found no independent reviews
of it at all. That is not evidence of anything bad, but nobody has vetted them,
which is part of why the auth-page guard matters more than it would for a
known vendor.

**Removed again, same day**

Sasha cancelled the subscription and asked for it taken out. Removed in commit
below: `HundredUsersAnalytics.tsx` deleted, the import and element gone from
`layout.tsx`, the `window.hu` call and its `declare global` gone from
`SignupForm.tsx`.

`git diff` against the commit before it went in reports **no change at all** to
either file, so this is a clean removal rather than an approximate one.
Confirmed in a browser as well as in the source: no script tag, `window.hu`
undefined, and **zero requests to hundredusers.com** across `/`, `/explore`
and `/signup`. The key appears nowhere in a fresh `.next` build.

He said "I removed the thing" before this, meaning the subscription — the code
was still live on production at that point and still fetching their script on
every page load. Worth remembering that cancelling a SaaS and removing its tag
are two separate jobs.

**Two things worth keeping from this**

1. **`/auth/confirm` is a rendered page, not a redirect**, and its URL carries
   a live sign-in token. Any future analytics, heatmap, session-replay or error
   tracker must either strip `/auth/*` query strings or not load there.
   Session replay would be worse than page-view analytics: it would capture the
   token *and* the form. `SiteAnalytics` already handles this for Vercel;
   anything new has to handle it too.
2. The `HundredUsersAnalytics.tsx` wrapper is a working pattern for exactly
   that, recoverable from git history if a third-party tag is ever added again.

**Follow-ups**

- **None outstanding.** The earlier follow-up saying Privacy §4 and §5 on
  `legal-pages` needed a fifth processor added is **void** — there is no fifth
  processor again. Those sections are correct as written: four companies,
  two tracking technologies. Do not add a row for a service that no longer
  exists.

### 2026-11-09 — Backend review: fixes for abuse, error handling and paging

- **Branch:** `backend-fixes`
- **Requested by:** Phillip: "review all of the backend code for podtracker and fix any issues or vulnerabilities"
- **Status:** Complete for the items below; two findings deliberately not taken (see Why).

**What changed**

- **`/api/health/db` could take the site down on demand.** It is public and opened a fresh database connection per request, outside the app's pool, against a pooler with 15 session slots. Now at most one probe per instance every 30s, shared by concurrent callers, and the response says `cachedForSeconds`.
- **Comments:** they can no longer be posted on a private Next listening list (same rule as `/api/likes`). There is a per-account limit of `COMMENT_LIMIT` (8/min, then a 2-minute block, in memory per instance like the other limits).
- **`ensureEpisode`:** an iTunes or feed-host outage now throws, so routes answer 502 "Could not save…" (retryable) instead of 404 "not in the show's feed". Only definitive answers return null: no such show, or a permanent 4xx feed.
- **Episode paging:** `sort=oldest` with an offset past the end returned the newest episodes (negative `slice` end). It now returns an empty page.
- **Signup:** decides between a username clash and an email clash by querying the username, rather than reading `meta.target`, which Prisma 7 driver adapters no longer populate.
- **Email sync in `getCurrentUser`:** after a failed sync (e.g. P2002), it backs off for an hour per user instead of retrying on every request.
- **Feed parsing:** the last-resort guid is now deterministic (enclosure URL, then date). The old `crypto.randomUUID()` re-rolled every parse and killed the episode's link hourly. The earlier fallbacks keep their order, because stored rows depend on it.
- **`findStoredEpisodeId`** (`src/lib/storedEpisode.ts`) replaces four hand-copied key→row lookups (rate GET, next-listening DELETE, viewerState, ratingSummary). next-listening DELETE also gained the try/catch POST already had, and lost a pointless dynamic import.

**Checked and fine, no change**

Every write route checks login and ownership. List items, Next listening, log, favourites, follow and likes all scope by `user.id`. The avatar endpoint allows PNG/JPEG/WebP/GIF only (no SVG) with `nosniff`. Discord interactions verify the Ed25519 signature. Password reset requires a Supabase recovery session. Auth routes are rate-limited.

**Why**

Tested locally:
- the paging past the end returns `[]`;
- three concurrent health requests share one `checkedAt`;
- signed-out comment and next-listening calls are still 401;
- show, episode, review and profile pages all 200.

tsc, eslint and `next build` pass. The signup fix wasn't exercised against the database, because the session's permissions blocked a probe write.

Not taken:
1. **Parallel resolution in list creation.** Parallel iTunes lookups are what broke Explore on 2026-08-27, and concurrent `ensurePodcast` upserts can race.
2. **Writing episodes that only Apple search can resolve.** This is a real gap: the episode page can show them via `recoverEpisodeFromSearch`, but Rate, Log and List 404. It needs the title hint threaded through four components and five routes, plus a search-based `ensurePodcast`, so it is a feature-sized change of its own.

**Follow-ups**

- The search-only episodes above.
- `/api/search` is public and fans out to iTunes, which rate-limits per IP. A per-IP limit there would protect the shared quota.
- Rate limits are in memory per serverless instance, so they are a speed bump, not a wall. A shared store (e.g. Upstash Redis) would make them real.

### 2026-11-09 — Personal themes: each person picks their own colours and font

- **Branch:** `personal-theme`, fast-forwarded onto `main`
- **Requested by:** Phillip: "make a feature where a person can customize the colors and fonts of the website but make it personal to them, give it an accent and a main color". He chose *only the person themselves sees it, site-wide* (not visitors to their profile), and *saved to the account* (not a cookie).
- **Status:** Complete. Real save is untested while signed in (see Follow-ups).

**What changed**

- **Database:** migration `20261107000000_add_user_theme` adds nullable `User.themeMain`, `themeAccent` and `themeFont`. It was applied to Supabase on 2026-11-07, before the code shipped. That was safe because the old code ignores unknown columns. Null means Sasha's default.
- **`src/lib/theme.ts`:** presets, font pairs, validation (`cleanHex` accepts only `#rrggbb`; `cleanFont` is a whitelist) and `themeVars`/`themeCss`, which turn a theme into overrides of the existing CSS variables.
  - Main colour sets `--accent-blue`, `--btn-nav-blue`, `--bg`, `--page-bg-alt` and `--border`, all as `color-mix` tints.
  - Accent sets `--btn-primary-blue`, `--on-accent`, `--theme-on-accent` (black or white by luminance) and `--link-hover`.
  - Font overrides `--font-display` and, for some pairs, `--font-body`. `--font-rating` (Londrina) is never overridden.
- **Applying it:** `getCurrentUser` now also selects the three theme fields. `SiteNav` writes `<style id="personal-theme">html:root{…}</style>` for a signed-in person with a theme. The nav already runs on every page with a signed-in user, so this adds no queries and doesn't make any static route dynamic. Pages without the nav (login/signup) show the default theme, which is fine since nobody is signed in there.
- **Fonts:** DM Sans, Nunito, Fraunces, Space Mono, plus a second handle on PT Serif (`--font-pt-serif`, for the Classic sample card), all loaded with `preload: false`, so a browser only downloads the ones a page uses.
- **Settings → Theme tab** (`ThemeEditor.tsx`, `theme.module.css`): swatches, a custom `<input type="color">`, font cards, and a live preview. The preview works by setting inline vars on `<html>`, which are removed on unmount so an unsaved preview never sticks. It also has a mini preview card, Save and "Reset to original". Saving goes through `PUT /api/account/theme`, which returns 401 when signed out and 400 for invalid colours or fonts.
- **Hard-coded colours routed through the variables** so themes reach them: white text on accent buttons → `var(--on-accent)` (status, landing, auth, comments, profile `.btnEdit`). Blue `rgba(…)` glows and shadows → `color-mix` of the variable. Input focus borders → `color-mix`. Donate button text → `var(--theme-on-accent, var(--text))`. The default theme renders the same as before.

**Why**

Overriding the variables the site is already built on means no component knows themes exist, and Sasha's design stays the default for everyone who hasn't chosen otherwise. Main colours are stored as vivid bases and used as tints, so any colour a person picks still leaves dark text readable on the nav and cards.

Checked with screenshots: the editor (default, Mint/Orange/Friendly, Lavender/Ink/Editorial on a phone) and a show page and profile with a Peach/Purple/Modern theme injected. That surfaced outlined buttons vanishing on tinted backgrounds, which was fixed by tinting `--border`. tsc, eslint and `next build` pass.

**How to reverse**

- Per person: Settings → Theme → "Reset to original".
- The feature: `git revert` the feature commit. The columns can stay, since they're harmless. To drop them as well, add a migration with `ALTER TABLE "User" DROP COLUMN "themeMain", DROP COLUMN "themeAccent", DROP COLUMN "themeFont";`, which deletes everyone's saved choices.

**Follow-ups**

- A real signed-in save wasn't exercised by Claude, because it can't sign in as a user. Phillip should try it once on the live site.
- Sasha hasn't seen this yet. The default look is unchanged, but he may have opinions on the presets and fonts.

### 2026-11-08 — Four clauses added to the Terms, instead of regenerating them

- **Branch:** `legal-pages`
- **Requested by:** Sasha — asked whether the privacy policy
  being 5× longer than the Terms was normal, considered regenerating the Terms
  with Termly to pick up the missing standard clauses, then: "scratch that I
  think just explain the clauses to me and add them".
- **Status:** Complete. Still not merged.

**The question behind it, measured rather than guessed**

Privacy Policy 6,307 words / 21 pages; Terms 1,186 words / 5 pages — 5.3×. But
about half the privacy policy is jurisdictional boilerplate (§11 US state laws
alone is 28% of it, §3 legal bases 10%, §12 Australia/NZ/South Africa 7%,
§6 transfers 5%). The part actually describing Podtracker is ~1,500 words,
which is about the same as the Terms. So the Terms were not unusually thin on
substance — they were missing standard clauses.

**Why not regenerate with Termly**

Sasha raised the fair counter that Termly's templates are attorney-drafted and
Claude's prose is not, which is true and is the strongest argument for the
generator. The deciding factor the other way: the Terms are *contractual* where
the privacy policy is *statutory*. A generator is good at reciting law and bad
at describing a site, and the best parts of Phillip's text — podcast metadata
from Apple and RSS with a takedown offer, donations as non-refundable
non-tax-deductible gifts that buy no influence over ratings, a licence scoped
to community ranking features — are exactly what a generator cannot produce.
Seven false statements in the generated privacy policy made the cost of the
other path concrete.

**What was added** — all four written by Claude, flagged as such in the page
comment, in `docs/privacy-policy-review.md` §2b, and on the PDF cover:

- **§8 Copyright complaints**, expanded from one paragraph into a real DMCA
  section: the six things a §512(c)(3) notice must contain, a counter-notice
  route with the 10–14 business day restore window, a repeat-infringer policy,
  and a warning about knowingly false notices.
- **§13 Indemnification** (new), scoped to claims arising from the user's own
  acts, with prompt notice, no settlement binding them without asking, and a
  right to take over the defence — so it is not one-sided.
- **§15 Governing law and disputes**, absorbing the old §14 and adding a
  30-day talk-to-us-first step. Small claims preserved.
- **§16 The rest** (new): severability, entire agreement, no-waiver,
  assignment, and survival of §§11–13.

Old §13 became §14 and old §14 became §15. Nothing outside the file referenced
those numbers; the page comment's "section 14" reference was updated.

A bullet was added to the plain-English summary saying the reader covers legal
costs their own posts cause. A summary whose stated purpose is "know what
you're agreeing to" should not omit the one new obligation on the reader.

**Two things deliberately not done**

- **No arbitration clause and no class-action waiver.** It caps class-action
  exposure, but mass-arbitration filing fees can cost more than they prevent,
  and liability is already capped at US$50. A real trade-off, so it is raised
  for the lawyer rather than defaulted in either direction.
- **The DMCA agent is not registered.** Writing §8 does not create safe-harbour
  protection — that needs a designated agent filed with the US Copyright Office
  (`dmca.copyright.gov`, ~$6, renewed every three years). Until then §8
  describes a voluntary process, not a statutory shield. Recorded as the
  highest-value outstanding item.

**Verified:** `npx tsc --noEmit` clean; production build successful; `/terms`
renders with sections numbered 1–16 with no gaps or duplicates; the regenerated
PDF contains every new clause.
### 2026-11-07 — Self-serve account deletion

- **Branch:** `legal-pages` (same branch as the legal documents — it closes the
  gap they exposed, and the two should land together)
- **Requested by:** Sasha — "yes lets do delete account",
  after the privacy review found three documents promising deletion the site
  could not do.
- **Status:** **Built and tested. One operational step outstanding** — see
  Follow-ups.

**What changed**

- **`DELETE /api/account`.** Requires the password *and* the username typed
  back, rate-limited with the same `AUTH_LIMIT` as the password form. Deletes
  the `User` row, then the Supabase Auth user, then clears the cookies.
- **`src/lib/supabase/admin.ts`** — a service-role Supabase client. The first
  privileged credential in the app, and the only thing that can delete a login:
  by design the anon key cannot, so there was no way to do this without it.
- **Settings → Authentication → Delete account.** Collapsed to a single button
  until armed, so the fields do not exist until you ask for them. Confirm stays
  disabled until the password is filled and the username matches exactly.
  Cancel collapses it and wipes both fields. On success the whole form is
  replaced by a goodbye screen that sends them to `/` after five seconds.
- **`.env.example`** documents `SUPABASE_SERVICE_ROLE_KEY` with a warning about
  what it can do.
- Terms §10 and Privacy §9/§13 now describe self-serve deletion instead of
  telling people to email. The privacy policy's "correction 7" from earlier the
  same day is therefore reversed, and both the page comment and
  `docs/privacy-policy-review.md` record that.

**Why the database goes before Supabase**

Deleting the auth user first and failing on our own delete would leave someone
unable to log in while every review, list and diary entry of theirs stayed
public — the privacy promise broken, with no way for them to retry. The other
order fails safe: the data is gone, which is what was actually promised, and a
stranded login is recoverable and visible. So: database, then Supabase.

If the Supabase half fails, the route still returns 200 with a `warning`, the
goodbye screen shows it, and the server logs the user id and exactly where to
delete it by hand.

**Why it refuses outright without the service-role key**

Same shape as `/api/donate` without a Stripe key: 503, and **nothing is
deleted**. Deleting the profile while leaving the login would mean that email
could never sign up again and the site would show them signed in with no
profile. Half-deleting is worse than not starting.

**One `user.delete` really is enough — tested, not assumed**

Every relation to `User` in `schema.prisma` already had `onDelete: Cascade`, so
no transaction is needed. That was verified against a real Postgres 16 rather
than read off the schema: a scratch database, `prisma migrate deploy`, a user
seeded with one of every row type plus a second user interacting with their
content. **16 assertions, all passing** — ratings, episode ratings, podcast
follows, favourites, log entries, lists, list items, comments, likes and
follows in both directions all go; the other user survives intact with their
own rating; *their* comment on the deleted user's log entry and *their* like on
the deleted user's list go too, via the parent; the shared podcast and episode
catalogue is untouched; and a second delete returns `P2025`, which the route
treats as success rather than an error.

**Also verified:** `npx tsc --noEmit` clean and `npm run build` successful
after clearing `.next`; `DELETE /api/account` returns 401 signed out; the UI
driven with Playwright against the production build — no password field before
arming, confirm disabled when empty, with the password alone, and with a
near-miss username, enabled only when both are right, fields gone after
Cancel, no horizontal overflow at 390px.

**Not verified, and it cannot be from here:** the signed-in path end to end —
password check, cascade, Supabase deletion — needs real Supabase credentials,
which this environment does not have. The cascade is proven against real
Postgres and the password check is the same code as the password-change route,
but **the first real deletion should be done on a throwaway account.**

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/supabase/admin.ts` | Added — service-role client, with the rules for using it |
| `src/app/api/account/route.ts` | Modified — added `DELETE` |
| `src/app/settings/SettingsForm.tsx` | Modified — danger zone and goodbye screen |
| `src/app/settings/settings.module.css` | Modified — delete-account styles |
| `.env.example` | Modified — `SUPABASE_SERVICE_ROLE_KEY` |
| `src/app/terms/page.tsx` | Modified — §10 restored to self-serve wording |
| `src/app/privacy/page.tsx` | Modified — §9 and §13, and the correction-7 note |
| `docs/privacy-policy-review.md` | Modified — the gap section rewritten as built |

**A note on the design**

There is no Figma frame for any of this, and the working agreement says to ask
rather than invent. Sasha was told so in the same reply. Nothing new was
designed: the button is `.saveButton` with `--dont` instead of `--text`, the
column is `.authField`'s 320px, and the separator is a `--border` rule. Replace
it wholesale if a frame turns up.

**Follow-ups**

- **Add `SUPABASE_SERVICE_ROLE_KEY` in Vercel** (Supabase → Project Settings →
  API → `service_role`). Until then the button refuses and deletes nothing,
  and Terms §10 and Privacy §9 overstate the site. **This blocks merging the
  branch**, because merging publishes both documents.
- Test the first real deletion on a throwaway account, not a real one.
- Backups still hold a copy for a while after deletion. Privacy §7 and §9 both
  say so now, but nothing enforces or tracks a retention window.
- `User.termsAcceptedAt` still does not exist, unchanged by this work.

### 2026-11-07 — `legal-pages` branch: terms restored, privacy policy pending

- **Branch:** `legal-pages` — **deliberately not `main`**
- **Requested by:** Sasha — generated a privacy policy in
  Termly and asked for it and the terms to go up together. Chose a branch over
  `main` once told everything on `main` auto-deploys.
- **Status:** **Both pages built and verified — do not merge until the legal
  review is done.**

**Why a branch, when this repo's rule is to push to `main`**

`main` deploys to production on push. The terms were taken offline on
2026-11-04 specifically so an unreviewed legal document would not be public
while Sasha's brother, a law student, reads it. Restoring them on `main` — or
adding a freshly generated privacy policy there — would publish both before
that review and undo the reason they came down.

This branch holds both documents until the review is finished, then merges as
one change. **Do not merge it until Sasha says the review is done.**

**Done**

- Reverted `9f623c3`, restoring `src/app/terms/page.tsx`, its stylesheet, the
  footer link and the sitemap entry. The 2026-11-04 answers are intact —
  Alexander Knysh, an individual in Michigan, Michigan law. No rendered
  placeholders; the single `TODO` match in the file is a code comment
  recording the history.

- Built `/privacy` from Sasha's Termly output, reusing `legal.module.css` so
  the two pages are visually one pair. The Termly HTML was not pasted in — it
  is a nest of `<bdt>` tags and inline styles — so the text was carried across
  into clean JSX and the substance preserved. Termly's attribution link stays:
  it is a condition of the free tier.
- Linked `/privacy` from terms §10, which no longer says a policy "is being
  prepared", and from the footer and the sitemap.
- Made the signup checkbox label real links to both `/terms` and `/privacy`,
  opening in a new tab so following one does not discard a half-filled form.

**The generated text was checked line by line against the code, and seven
things in it were false.** This was the point of the exercise and it paid off.
Each correction is commented at the line in `src/app/privacy/page.tsx` and
tabulated in `docs/privacy-policy-review.md` so any can be reverted:

1. §1 claimed we collect card numbers and security codes. `/api/donate` uses
   Stripe Checkout; card details never reach this server.
2. §1 claimed GPS geolocation and a device Location setting you could switch
   off. Nothing in `src/` calls a geolocation API — the only signal is the
   country Vercel Analytics derives from the request IP.
3. §5 said third parties place trackers "for analytics and advertising" and to
   "tailor advertisements to your interests". There is no ad network.
4. §5 pointed at a "Cookie Notice" that does not exist. Replaced with the
   actual two-item inventory, inline.
5. §4 had a "Business Partners… promotions" bullet. There are no business
   partners.
6. §11's table said **NO** to Internet activity and Geolocation while §1 said
   both are collected. Set to **YES** — the only correction that *widens* what
   the policy admits to, which is the safe direction to be wrong in.
7. §9 implied self-serve account termination. `/api/account` has `PATCH` and
   no `DELETE`; it now says to email, matching the same fix already made to
   terms §10.

Four things were left exactly as generated because they need a lawyer, not a
fact-check, and are listed as open questions in the review doc: §3's legal
bases omit performance of a contract; §2's purpose list never mentions showing
your reviews to other people; there is **no minors section at all** and the
three documents disagree on the age (terms say 13/16, the checkbox says 16,
the policy is silent); and rights requests go to a Termly-hosted form, which
makes Termly an unlisted processor and breaks if the subscription lapses.

**Verified, not assumed:** `npx tsc --noEmit` clean; one dev server, `/privacy`
`/terms` `/signup` all HTTP 200; all 16 sections present with working anchors
and no broken internal links out of 27; no Termly markup left in the output;
no horizontal overflow at 390px, with the CCPA table scrolling inside its own
wrapper rather than the page.

**Answers settled while filling in the generator**, recorded so they are not
re-derived: processors are Supabase, Vercel, Resend and Stripe (Discord is
**not** one — the bot receives only aggregate visit counts); no sale or
sharing; no marketing email; no social logins (Google was reverted); Google
Fonts are self-hosted at build so nothing reaches Google; one essential auth
cookie and no tracking cookies; derivative data is log/usage, device and
country-level location; retention is for the life of the account; EU/UK
transfers rely on the SCCs in each processor's DPA; Vercel is on **Pro**, so
its DPA applies and the Hobby non-commercial and AI-training clauses do not.

**Follow-ups**

- **Do not merge this branch** until Sasha says his brother's review is done.
  Merging publishes both documents.
- ~~**Build account deletion**~~ — **done the same day**; see the entry above.
  It needs `SUPABASE_SERVICE_ROLE_KEY` set in Vercel before this branch can
  merge, otherwise the documents overstate what the site does.
- **Decide the minimum age once** and make terms §2, the signup checkbox and
  the privacy policy agree. 13 pulls COPPA in; 16 sidesteps the UK/EU
  age-of-consent question.
- `User.termsAcceptedAt` still does not exist, so no account can be shown to
  have agreed to anything. The checkbox gates the form and the server rejects
  `agreedToTerms !== true`, but nothing is recorded.
- **Phillip has still not been told** his terms page was reverted on
  2026-11-04, restored here, and edited since. Noted in the review doc too.
| `public/placeholder-cover.svg` | Modified — removed the `--` sequences from the header comment |

**Follow-ups**

- Worth knowing for next time: a 200 response with the right content type does
  not mean an SVG renders. If artwork looks broken, check `naturalWidth` in the
  DOM rather than the network tab.
- This entry was written after the fix was already committed in `6e0374f`,
  because the Stop hook caught the missing log entry. The fix itself is
  unchanged; only this record was late.

### 2026-11-07 — Design refresh: softer, more relaxed, more community-feeling

- **Branch:** `design-refresh`, rebased and fast-forwarded onto `main`
- **Requested by:** Phillip: "spice up the website, keep things the same but refine it and make it look better and more community oriented and relaxed", shown locally first; a second round was asked for ("even better") and then "ship it"
- **Status:** Complete

**What changed**

- **Kept unchanged:** Sasha's colours, fonts and page layouts. No new colours were added.
- **Feel tokens** in `globals.css`: one radius scale (`--radius-sm/md/lg/pill`), three soft shadows, `--surface` and `--ease`. Nav links, search and focus ring got softer and rounder.
- **Covers and cards:** rounded corners, a gentle lift and shadow on hover, pill buttons throughout, episode rows that highlight on hover.
- **Landing:** a soft blue glow behind the headline; rating levels shown as pills tinted from their own colour via `color-mix`.
- **Show and episode pages:** a blurred, saturated copy of the cover sits behind the cover (`.coverWrap` / `.coverGlow`), so the art glows in its own colours. This stays inside the cover's footprint, so it doesn't go against Sasha's "no banner" decisions of 2026-08-17/18. Rating distribution bars fill in on load.
- **Site-wide:** `main` fades up on load (`backwards` fill, so nothing remains applied afterwards that could trap `position: fixed` children). Buttons scale to 0.97 when pressed. Both are off under `prefers-reduced-motion`, except the button press.
- **Login and sign-up:** `.authWrap` is now a soft white card.
- **Review page:** the reviewer's avatar is shown beside "Review by". The query now also selects `user.id`. The review text sits in a card.
- **Comments:** the empty state now reads "No comments yet. Start the conversation!". Logged-out visitors see "**Log in** to join the conversation." with the words "Log in" linking to `/login`.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/globals.css` | Modified — feel tokens, nav/search/cover polish, page fade-in, button press |
| `src/app/landing.module.css` | Modified — hero glow, pill buttons, rating-level pills, rounded cards |
| `src/app/podcast/[id]/page.tsx`, `podcast.module.css` | Modified — cover glow, bar fill animation, pill buttons, row hover |
| `src/app/podcast/[id]/episode/[epId]/page.tsx`, `episode.module.css` | Modified — same as the show page |
| `src/app/podcast/[id]/episodeListing.module.css` | Modified — row hover, rounded thumbs |
| `src/app/review/[id]/page.tsx`, `review.module.css` | Modified — reviewer avatar, review text card |
| `src/components/Comments.tsx`, `comments.module.css` | Modified — friendlier copy, login link, softer inputs |
| `src/app/signup/auth.module.css` | Modified — form card |
| `src/app/user/[username]/profile.module.css`, `src/app/explore/explore.module.css` | Modified — avatar ring, softer calendar and cards |

**Why**

Phillip wanted the site to feel more relaxed and community-oriented, but without a redesign. CLAUDE.md puts colours, fonts and layout in Sasha's hands, so every change works on *how* things sit on the page (corners, depth, motion, warmth of copy) and none on *what* the design is. The cover glow was chosen over a backdrop or banner because Sasha has twice rejected banners on these pages.

Before deploying, before/after screenshots were taken at 1440px and 390px for home, show, episode, episodes, Explore, profile, review and login. Every page returned 200 with no horizontal overflow.

**Follow-ups**

- Sasha hasn't reviewed this yet. It deliberately diverges from the Figma in feel (radii, shadows, motion) and in two lines of comment copy. Raise it with him, and revert any part he doesn't want.
- On mostly-white artwork (e.g. Joe Rogan) the cover glow is barely visible. That's expected, not a bug.

### 2026-11-06 — Sign in with Google

- **Branch:** `main`
- **Requested by:** Sasha — "let's just start on google". Apple
  rejected over the $99/yr developer membership, Facebook over its missing-email
  case, Discord declined.
- **Status:** **Reverted the same day — see the update below.** The code was
  complete but never went live: it needed Google Cloud and Supabase dashboard
  configuration that was never done.

> **UPDATE 2026-11-06 (later) — taken back out, not abandoned.** Sasha:
> *"nevermind just remove the sign in with google for now, this is gonna take a
> bit and I don't think it's crucial for now."* Reverted in the commit directly
> after this one.
>
> **Nothing was wrong with it.** It was blocked on the three dashboard steps in
> Handover below, which are account work nobody had done — so the button was on
> the live site doing nothing but failing. Removing it was the right call while
> it sat unconfigured.
>
> **Restoring is one command:** `git revert <the revert commit>` brings back the
> button, `/welcome`, `/api/auth/complete-profile` and the `/auth/callback`
> change exactly as written. Do the three dashboard steps **first** — restoring
> the code without them puts a broken button back on the site.
>
> **Deliberately kept, because they are not Google's:** the age and terms
> checkbox on `/signup`, its `.consentRow` styling and the server-side
> `agreedToTerms !== true` check all predate this work and are untouched. Only
> the duplicate of that checkbox on `/welcome` went with the revert.

**Why it was worth doing**

Every signup problem this project has had is on the password path: dead
verification links, "link expired" on links that had not expired, the custom
SMTP setup, and a real person turned away for a breached password. Google skips
all of it — no password to choose, no confirmation email, address already
verified.

**What the work actually was**

Not the button. **Google returns a verified email and a display name and no
username**, and `User.username` is required and unique, so the profile row
cannot be written when the session appears.

That gap is worse than it sounds. The profile row is what `getCurrentUser`
resolves people by, so between Google returning and the row existing, a person
is signed in as far as Supabase is concerned and signed out as far as every
page is concerned. So:

- **`/auth/callback`** — already exchanged the code (it was built for emailed
  links). It now also asks whether a profile row exists, and sends anyone
  without one to `/welcome`, carrying `next` so they still land where they
  meant to. Email-confirmation links are unaffected: `/api/auth/signup` writes
  the profile row before the email is ever sent, so those always find one.
- **`/welcome`** — username plus the age/terms confirmation. Suggests a
  username from the email's local part, and walks `base2…base6` if it is taken
  rather than hammering the database. Not browsable: no session goes to
  `/login`, an existing profile goes straight on.
- **`/api/auth/complete-profile`** — writes the row. `getUser`, never
  `getSession`.

**The age and terms checkbox is asked again on `/welcome`, deliberately.**
Google sign-in never touches `/signup`, so without it these would be the only
accounts on the site created without the confirmation every other account
makes. Same wording, same strict `!== true` server check.

**The email collision is handled rather than discovered later.** `User.email` is
unique. If someone has a password account and later signs in with Google on the
same address, and Supabase mints a second identity rather than linking, creating
a row would fail on the unique index — and silently making a second account
would split their ratings and reviews across two profiles with no way back. That
case is detected and answered with "sign in with your password instead", plus a
link to `/login`.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/GoogleSignInButton.tsx` | Added |
| `src/app/welcome/page.tsx` | Added — guard + username suggestion |
| `src/app/welcome/WelcomeForm.tsx` | Added |
| `src/app/api/auth/complete-profile/route.ts` | Added |
| `src/app/auth/callback/route.ts` | Modified — `destinationAfterAuth` |
| `src/app/login/LoginForm.tsx`, `src/app/signup/SignupForm.tsx` | Modified — the button |
| `src/app/signup/auth.module.css` | Modified — `.btnGoogle`, `.authDivider` |

**Verified**

Rendered in a real browser: the button appears on both `/login` ("Continue with
Google") and `/signup` ("Sign up with Google") with its divider, no JS errors,
and `/welcome` without a session redirects to `/login`. `npx tsc --noEmit`
clean.

**Not verified, and cannot be from here:** the actual round trip to Google.
This sandbox has no Supabase credentials and no provider configured.

**Handover — three dashboard steps, none of them code**

1. **Google Cloud Console** → APIs & Services → Credentials → OAuth client ID,
   type *Web application*. Authorised redirect URI is **Supabase's**, not ours:
   `https://<project-ref>.supabase.co/auth/v1/callback`.
2. **Supabase** → Authentication → Providers → Google → enable, paste the client
   ID and secret.
3. **Supabase** → Authentication → URL Configuration → add
   `https://podtracker.studio/auth/callback` (and `http://localhost:3000/auth/callback`
   for development) to **Redirect URLs**. Missing this is the usual cause of a
   round trip that returns to the wrong place.

**Follow-ups**

- **The `/welcome` checkbox says "terms and conditions" with nothing public to
  read**, exactly like the signup one. Both become links when `/terms` returns.
- **Username validation is as loose as signup's** — trim and uniqueness, no
  format rule — and usernames appear in URLs. Worth a shared rule rather than a
  stricter one only here.
- Avatar is taken from Google's `avatar_url` on creation and never refreshed.
- The Google button is **not from a Figma frame** — there is none for
  third-party sign-in. Shaped to match `.btnPrimary`, white with a border per
  Google's branding guidance. Replace when Sasha has drawn one.
- Spotify is the obvious second provider: ~20 minutes once this flow exists, and
  a far better thematic fit than Discord or Facebook. Check its developer-mode
  user cap before committing.

### 2026-11-06 — Existing avatars shrunk; database connections leaking between deploys

- **Branch:** `main`
- **Requested by:** Phillip — "go ahead and shrink the 3 existing profile
  pictures". The connection fix came out of verifying it.
- **Status:** Complete.

**The avatars (production data, not code)**

- Backed up first, outside the repo, to `~/Podtracker-avatar-backup-2026-11-06/`
  on Phillip's Mac (mode 700): for each user, the original image bytes and the
  exact column value (`<id>.datauri.txt`), which is what to write back to
  restore.
- Re-encoded the same way the Settings form now does: at most 400px, WebP
  q85. EXIF orientation was applied first, because Snezhana's 4032×3024 photo
  is rotated by its EXIF tag and browsers showed it portrait. The WebP is
  300×400 to match.
- Checked by eye side by side before writing. Each `UPDATE` was conditional
  on the value still being the backed-up one.

| User | Before | After |
|---|---|---|
| Snezhana | 4032×3024 JPEG, 3,888,587 chars | 300×400 WebP, 35,163 chars |
| NicoNTK | 728×728 JPEG, 127,707 chars | 400×400 WebP, 39,775 chars |
| Sasha(Co-founder) | 736×460 JPEG, 47,471 chars | 400×250 WebP, 15,587 chars |

Live, `/api/avatar/<id>` now serves `image/webp` at 26 KB, 30 KB and 12 KB.

**The connection leak, found while verifying**

A read-only check after the update was refused with
`EMAXCONNSESSION … max clients are limited to pool_size: 15`, and production's
`/api/health/db` reported **"Database unreachable from this deployment"** on
three requests in a row. That was about 17:45 UTC. A minute later it reported
reachable again. Nothing local held a connection (checked with `lsof`).

The cause: `db.ts` sets `idleTimeoutMillis`, but Vercel's Fluid compute pauses
instances between requests, and a paused instance runs no timers. Its idle
connections therefore stay open on Supavisor's side until Vercel reclaims the
instance. Every deployment leaves such instances, and this day had more than a
dozen deploys plus the region move to `cle1`. At `max: 3` per instance, five
lingering instances fill the 15 session slots. The direct database host could
not be used to inspect `pg_stat_activity`: it is IPv6-only and did not resolve
here.

**Fix (`src/lib/db.ts`):**

- The app builds its own `pg.Pool` and passes it to `new PrismaPg(pool)`.
  Prisma 7.10 accepts a Pool; the old comment saying it "type-errors" predated
  that.
- It registers the pool with **`attachDatabasePool`** from `@vercel/functions`
  (3.10.3, pinned; the two-week-old release), which keeps each invocation alive
  until its idle connections have closed. It does nothing off Vercel.
- `idleTimeoutMillis` is now 5s, down from 10s, since that is how long each
  invocation is held open.

Checked locally (unchanged behaviour off Vercel):

- profile, reviews, podcast, review and list pages, `/api/avatar` and user
  search all return 200;
- `/api/health/db` reports reachable;
- `tsc`, `eslint` and `next build` are clean.

**Audit after adding `@vercel/functions`:** 4 high, all one chain:
`@vercel/functions` → `@vercel/oidc` → `@vercel/cli-config` → `zod` < 4.6.6
(memory exhaustion validating oversized collections). None of it runs in this
app, which only calls `attachDatabasePool`. The fix npm suggested,
`@vercel/functions` 3.11.0, was a day old. Instead, `package.json` has an
`overrides` entry pinning `zod` to **4.6.7** (3+ weeks old) for
`@vercel/cli-config` only. `npm audit --omit=dev` → **0**. `tsc` and
`next build` are clean. Drop the override once `@vercel/functions` is upgraded
past it.

**Follow-ups**

- Watch `/api/health/db` and the Vercel logs for `EMAXCONNSESSION` over the
  next few days.
- If it recurs, the options are:
  - raise the pooler's pool size in Supabase (Database → Settings →
    Connection pooling);
  - or move to transaction mode (6543), which first needs the two
    interactive `$transaction` calls rewritten. See `db.ts`.


### 2026-11-06 — Alignment and polish pass

- **Branch:** `main`
- **Requested by:** Phillip — "make sure that everything is aligned and
  looking professional". Scope agreed: fix what is broken or misaligned
  within the existing design, and change nothing that is Sasha's Figma's to
  decide.
- **Status:** Complete.

**How it was checked**

Headless Chrome (`puppeteer-core` in the scratchpad, not a project
dependency) loaded 22 public routes on production at 1440px and 390px. For
each page it took a full-page screenshot and reported:

- horizontal overflow,
- elements past the viewport that no ancestor clips,
- broken images,
- page errors.

**No page overflowed and no image was broken.** The screenshots showed the
rest. Logged-in pages (`/home`, `/following`, `/settings`, `/log`) were not
covered, because there is no test account.

**Found, and fixed first:** the full episode list was rendering empty in
production. That was Part 7's regression, logged in the audit entry below.

**Fixed**

- **Footer on phones, every page** (`globals.css`). There were no phone
  rules: the 48px desktop padding squeezed "About Us" and "Contact us" onto
  two lines each, and "Donate" ran into the Facebook mark. At ≤560px the
  footer now stacks links over icons, centred, with nowrap links.
- **Landing and About** (`landing.module.css`):
  - The heading broke over two lines on a phone. TypedText has to keep its
    text left-aligned (centred text would shift with every letter typed), so
    the wrapped heading sat flush left under a centred page. It is now
    `clamp(22px, 6.6vw, 32px)`: one line, caret included, measured at 360,
    390 and 430px.
  - The intro box was 16px wider on each side than the four cards under it,
    because the mobile padding padded the box's inside but the grid's
    outside. Both now share the section's 16px edge.
- **Show and episode pages on phones:** the header column was centred, but
  the author/years row, stats row, back link and date row are flex
  containers, which ignore `text-align`, so they sat flush left. They are
  now centred. Long descriptions are left-aligned, the way podcast apps lay
  out a phone show page: a centred paragraph is hard to read.
- **Profile on phones** (`profile.module.css`):
  - The Next listening strip (376px of fixed covers) widened the `1fr`
    column past the page margin, dragging the rating bars and calendar to the
    screen edge. The column is now `minmax(0, 1fr)`, and the covers are 52px
    with 10px overlap (304px).
  - "Highly Recommend" beside "Read review" didn't fit a two-column caption,
    so the label broke and captions misaligned. They now stack.
- **Review page:** `Comments` added its own 24px padding inside a `main`
  that already had it, so comments sat 24px right of the review. Removed; it
  is only used there. On phones the byline wraps whole items instead of
  breaking "Sasha(Co-" / "founder)" beside "Date:" / "9/24/26". The author
  link now uses `usernameToPath`.
- **List page:** `.cell` centres its children for the rank badge, which
  shrank a card to its image's natural width, so a 60px feed cover showed as
  a small square. The card now stretches.
- **Hydration (React #418) on every profile and list page** for visitors
  outside UTC. Reproduced by emulating Asia/Tokyo against the dev server:
  - `ListDetailClient.formatDate` had no `timeZone`, so server (UTC) and
    browser (local) disagreed. It is now UTC, like every server-side date.
  - `ProfileCalendar` deliberately groups days in the browser's time zone.
    It now renders in UTC on the server and the first client pass, then
    switches to local time (`useSyncExternalStore` hydration flag).

  Re-run under Tokyo: no errors.
- **Copy:**
  - Other people's profiles said "Here's what *you've* been listening to…";
    they now use the person's name.
  - `/user/*/ratings` said "Your Ratings"; it is now "<name>'s Ratings" for
    other people. This adds a `getCurrentUser`, run in parallel.
  - Search said "1 episodes".
  - A list of episodes said "8 podcasts". The label now reads episodes,
    podcasts, or titles when mixed.

**Re-checked on the dev server:** the profile, show, episode, landing,
review and list pages at both widths, with no overflow, broken images or
errors. `tsc`, `eslint` and `next build` are clean.

**The `/analytics` Discord image, same pass**

- **Shape.** It was 1600×1560. Discord fits an attachment inside a wide
  preview, so height is the binding constraint. It is now **1600×1180**: the
  chart is 170px tall (was 250), panels hold 5 rows (Vercel is asked for 5),
  and the spacing is tighter.
- **Alignment.**
  - The chart was 1420px wide in a 1410px space, so its line ran into the
    card's right border. It is now computed from the padding: 1418px.
  - Panels are 490px, so three panels and two 21px gaps exactly fill the
    row, matching the 20px between rows.
- **Summary line.** The message's `content` is now one line:
  `**Last 7 days** · N visitors (±x%) · N page views (±x%)`. It's readable
  on a phone and in notifications without opening the image. The change is
  omitted when there is no fair comparison (see `report()`).

Rendered and inspected:

- with a busy sample, through a temporary route that was deleted before the
  commit;
- with live data, through the stand-in Discord. Content:
  `**Last 7 days** · 2 visitors · 7 page views`.

**Deliberately not changed**

- The Figma-defined desktop layouts.
- The divergences CLAUDE.md lists: "See more" pills, wordmark size, logo
  tile.
- `/podcast/[id]/top-rated` still generates **random mock episodes**.
  Nothing links to it while `HAS_COMMUNITY_DATA` is off, but it needs
  replacing before that flag is turned on.


### 2026-11-06 — Back-end audit: bugs, speed, security

- **Branch:** `main`
- **Requested by:** Phillip — "go through all of the back end code, find any
  bugs, errors, lag etc, make the website as smooth as possible and ensure that
  vulnerabilities are to a minimal".
- **Status:** Complete: seven commits, all deployed and checked live. The
  dependency upgrade that started it is the entry below. Leftovers are under
  Follow-ups at the end.

**How the audit was done**

- Three read-only reviews: API routes, the `src/lib` data layer, and page-load
  performance. Every finding acted on here was checked against the code first.
- Read-only queries against production showed:
  - **RLS is on for every public table with no policies**, so the public anon
    key reads nothing through Supabase's REST API. Confirmed from outside:
    `GET /rest/v1/User` with the anon key returns `[]`.
  - The app's role has `BYPASSRLS`, so it is unaffected.
  - No profile's email currently differs from its login's.
  - 10 profiles have no login behind them, left over from before the Neon move.
  - 3 users have avatars, stored as data URIs of up to **3.9 MB**.

#### Part 1 — account and login (this commit)

- **Settings could desynchronise the email** (`api/account`). A changed email
  was written only to `User`; Supabase kept the old one. Afterwards:
  - **Changing password always failed** with "Current password is incorrect",
    because that route signed in with the profile's email.
  - **Anyone could claim someone else's address.** When the real owner signed
    up, our unique constraint refused them after Supabase had already created
    their login.

  Now a new address goes to `supabase.auth.updateUser({ email })`, which sends
  a confirmation link (`emailRedirectTo` → `/auth/confirm?type=email_change`).
  `getCurrentUser` copies Supabase's email onto the profile once they differ,
  so the copy cannot depend on which template or link shape is in use. The
  password route now signs in with Supabase's address. Settings tells the
  person to click the link and keep logging in with the old address until they
  do.
- **`api/account` input is validated.** A malformed body or non-string field
  used to 500. There are generous length caps (longest in use: 23, 23, none,
  46). A username race now gives 409 instead of an uncaught P2002.
- **Avatars:** the form shrinks the picture to ≤400px WebP (or JPEG on white
  where WebP encoding is missing) before upload. The server accepts only
  `data:image/(png|jpeg|webp|gif)` and at most 300,000 characters. The
  existing oversized avatars are untouched; see Follow-ups.
- **Signup with an already-confirmed email** returns a decoy user from
  Supabase (random id, `identities: []`). We used to write a profile under
  that id: unreachable, holding the username forever, and saying "check your
  inbox" when nothing was sent. Now it returns 409, with the same wording the
  existing P2002 path uses.
- **`forgot-password` logs Supabase's error.** It still answers identically
  either way. Before, a mail outage or rate limit was invisible.
- **`/auth/confirm` accepts `type=email`**, the type Supabase's current docs
  use in the confirm-signup template. The POST route accepted it; the page
  said "That link didn't work".

#### Part 2 — API routes (second commit)

- **`ensureEpisode` failed permanently on shared guids.** `Episode.externalId`
  is unique across the table, but the lookup filtered by show, so a guid
  already stored for another show missed, `create` threw P2002, and every
  rate, log, list-add and next-listening action on that episode returned 502.
  Shared guids happen with crossovers, a show moved to a new feed, or feeds
  numbering guids 1, 2, 3. The same failure hit two concurrent first actions
  on a new episode.

  Now, on P2002, it re-reads (the race case), and otherwise stores the episode
  as `pt-show:<itunes id>::<guid>` (`showScopedGuid`). `episodeKeyFromGuid`
  strips that prefix, so the stored row hashes to the same route key and all
  five places that hash `Episode.externalId` still match. Checked: scoped and
  plain guids give the same key. Making the column unique per show is the
  cleaner fix, but it needs a migration on the live database.
- **`ensurePodcast` refuses placeholder data** (`isLive: false`). Non-numeric
  legacy slugs still render the built-in "Modern Wisdom" page with working
  buttons, and acting on one wrote that fiction as a permanent row. None
  existed (checked).
- **`POST /api/lists`** creates the list and its items in one nested write.
  Two writes could leave an empty list behind, and a retry made a duplicate.
  It now caps items at 100, the title at 200 characters and the description
  at 2,000. Each item can cost an iTunes lookup plus a feed fetch.
- **Next listening:** the watchlist lookup is ordered oldest-first,
  `getNextListening` reads items across all of a user's watchlists, and
  DELETE removes from all of them. Find-then-create could make two
  watchlists, and an unordered `findFirst` then split items and could
  "remove" from the wrong one. None are duplicated today (checked).
- **`DELETE /api/lists/items`** uses `deleteMany`, so a double click no
  longer 500s on P2025.
- **`POST /api/log`** rejects a non-string `reviewText` (it used to 502 at
  Prisma) and caps reviews at 10,000 characters. The longest so far is 680.
- **`/api/follow` and `/api/favorites`** catch database errors and return
  JSON. A blip used to be a bare 500 with no `error` for the button to show.

#### Part 3 — the data layer (third commit)

- **`fetchPodcastFeed`** keeps its parsed cache, which is load-bearing (see
  CLAUDE.md), and changes in three ways:
  1. **Concurrent requests share one parse** (`feedsInFlight`). Every podcast
     and episode page asks twice, from `generateMetadata` and the page, so on
     a cache miss JRE's ~3.5s single-threaded parse ran twice in a row.
     Failures are not kept.
  2. **The cache is bounded** at 40 feeds, evicting the oldest. Before, an
     expired entry was only replaced if the same feed was fetched again, so
     memory grew with every show a crawler visited.
  3. **Episodes are sorted newest-first by date.** Everything downstream
     assumed XML order was newest-first. Serial shows publishing oldest-first
     got the four oldest episodes as "Recent", backwards years, swapped
     Previous/Next, and no new uploads in the home feed. The sort is stable
     with undated episodes last, and `firstPublishedAt` is now the oldest
     *dated* episode.
- **`latestForShow`** (home feed) throws instead of caching an empty result
  when the feed failed: no episodes returned while iTunes reports some.
  `unstable_cache` was storing that for 30 minutes. The caller already skips
  a show that throws.
- **`formatDuration`** rounds to minutes before splitting, so it no longer
  shows "1h 60m".
- **The episode page's `?t=` hint** must be a string. `?t=a&t=b` arrived as an
  array, and `.trim()` on it turned a 404 into a 500. Checked: that URL now
  404s.
- **`trimSummary`** has no space to cut at in CJK text or a long URL, so
  `slice(0, -1)` kept nearly everything. It now hard-cuts at the limit.
- **`hrefForSearchItem`** encodes usernames with `usernameToPath`, like every
  other profile link.

Checked on the dev server:

- A podcast page lists episodes Nov 6, 5, 4, 1.
- Its first episode page renders with a duration and Previous/Next.
- `/podcast/…/episodes`, `/search`, `/explore` and
  `/explore/trending-episodes` all return 200.

#### Part 4 — speed: avatars and auth (fourth commit)

**Avatars.** `User.avatarUrl` holds data URIs: 3 users, 47 KB, 128 KB and
**3.9 MB**. Every `<img src={avatarUrl}>` put the whole image in the HTML *and*
the RSC payload. The places it happened:

| Where | Cost |
|---|---|
| `/home` | One per review card |
| `/review/[id]` | One per comment, plus an unused author select |
| `/user/[username]` and every tab | Loaded the **whole** `User` row, email included, via `findUnique` with no select |
| `/api/search?users=1` | On every debounced keystroke in the nav search |
| `getCurrentUser` | Selected the avatar on every request, though only Settings used it |

- New **`GET /api/avatar/[userId]`** serves the bytes:
  - with `Cache-Control: public, max-age=60, s-maxage=60, swr=3600` and an
    ETag (304 on repeat views);
  - only PNG, JPEG, WebP and GIF, with `nosniff`, because an SVG could carry
    script;
  - redirecting to `/default-avatar.webp` when there is no picture.

  `avatarSrc(id)` (`src/lib/avatar.ts`, no imports, so it is client-safe)
  builds the URL. The route is excluded from the proxy matcher.
- `PUBLIC_PROFILE_SELECT` (`src/lib/profileUser.ts`) is what profile pages now
  select. Trending reviews, review comments, user search and the list picker's
  owner use `avatarSrc`. `getCurrentUser` dropped `avatarUrl`, `bio`,
  `longBio` and `externalLink`; Settings reads those itself.
- Profile pages run the profile lookup and `getCurrentUser` together
  (`Promise.all`) instead of one after the other. That applies to the main
  page, lists, diary, reviews and following.

Measured, live against local with the same data:

| Page | Live | Fixed |
|---|---|---|
| `/user/Snezhana` | 7,809,774 B | 45,488 B |
| `/user/Snezhana/reviews` | 7,801,981 B | 33,275 B |
| `/user/Sasha(Co-founder)` | 144,265 B | 65,026 B |
| a review page with comments | — | 35,604 B, 0 data URIs |

The avatar route returns `image/jpeg` with an ETag and gives 304 on
revalidation. Unknown ids redirect to the default picture.

**Auth: `getClaims` instead of `getUser`,** in both `proxy.ts` and
`getCurrentUser`. Every request made two Supabase round trips (the proxy, then
the page). The project signs with ES256 (checked: `/.well-known/jwks.json` has
one EC key), so `getClaims` verifies locally against a JWKS that `auth-js`
caches per process (`GLOBAL_JWKS`), and the proxy still refreshes expired
tokens through it.

The trade-off: a revoked session stays valid until its access token expires
(an hour by default). Password change and reset still call `getUser`
themselves. The reasoning is recorded in `auth.ts`.

#### Part 5 — speed: region and waterfalls (fifth commit)

- **`vercel.json` sets `regions: ["cle1"]`.** Production responses carried
  `x-vercel-id: iad1::iad1`, so functions ran in Washington while Postgres and
  Supabase Auth are in `us-east-2` (the pooler host is
  `aws-0-us-east-2.pooler.supabase.com`). Every query crossed regions, and
  pages make several in a row. Recorded in CLAUDE.md's gotchas so it moves if
  the database does.
- **`getPodcastDetail` and `getEpisodeDetail` are wrapped in React `cache()`.**
  `generateMetadata` and the page each called them, and only the `fetch`es
  were deduplicated, not the function's own work.
- **`/podcast/[id]`** runs detail, community stats, rating summary and
  viewer state in one `Promise.all`. They used to run one after another:
  about seven round trips behind the iTunes and feed lookup.
- **`/podcast/[id]/episode/[epId]`** starts the rating summary and viewer state
  before the feed lookup and awaits them after it. A no-op `.catch` keeps a
  404 from leaving an unhandled rejection.

Checked on the dev server:

- The show and episode pages render, with their `<title>` intact.
- An unknown episode key 404s, and so does an unknown show id.
- The legacy `/podcast/jre` slug still renders.

`tsc`, `eslint` and `next build` are clean.

#### Part 6 — security hardening (sixth commit)

- **Cross-site write check in `proxy.ts`.** A POST, PUT, PATCH or DELETE to
  `/api/*` whose `Origin` host differs from the request's host gets a 403.
  Supabase cookies are SameSite=Lax and the JSON routes need a CORS preflight
  nothing grants, but **plain form posts were open**. `/api/auth/confirm`
  takes one, so another site could post its own emailed token and sign a
  visitor into the attacker's account (login CSRF). `Origin: null` is refused.
  A missing `Origin` is allowed, because that is not a browser carrying
  cookies. `/api/discord` and `/api/avatar` are outside the matcher anyway.

  Checked:

  | Request | Result |
  |---|---|
  | Cross-site form post to confirm | 403 |
  | Same-site form post | 303 to `link-expired` |
  | `Origin: null` | 403 |
  | No `Origin` | reaches the route (401) |
  | Cross-site GET | 200 |

- **Headers** (`next.config.ts` `headers()`): `X-Frame-Options: DENY`,
  `Content-Security-Policy: frame-ancestors 'none'`,
  `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, and a
  `Permissions-Policy` turning off camera, microphone and geolocation. Before,
  only Vercel's HSTS was sent. The site never iframes itself (checked).

  **No full CSP.** Next's inline scripts, Vercel Analytics and Stripe would
  each need allowing, and a wrong policy breaks pages silently. It is listed
  as a follow-up rather than guessed at.

#### Part 7 — paged episode list (seventh commit)

`/podcast/[id]/episodes` shipped the whole feed as a prop and showed 20 rows
at a time: **928 KB of HTML for JRE's 2,777 episodes**.

- `getEpisodeList` became **`getEpisodePage(id, { sort, offset, limit })`**.
  It maps and hashes only the requested slice, reading "oldest" from the end
  of the newest-first feed without copying it, and returns `total`. Limit is
  at most 50. The parsed feed is cached in memory, so later pages cost no
  fetch or parse.
- New **`GET /api/podcast/[id]/episodes`** with
  `?sort=newest|oldest&offset=&limit=`. It returns 400 for a bad offset or
  limit, and is cached at the edge (`s-maxage=300, swr=3600`).
- The page renders the newest 20. `EpisodeListClient` appends pages on "Load
  more" and refetches from 0 when the sort changes. The button reads
  "Loading…" while waiting, and a failure shows one line asking to try again.
  The markup is otherwise unchanged. Keys include the index, because
  empty-guid episodes share an id (the known collision) and pages are
  appended.

Checked on the dev server:

| Request | Result |
|---|---|
| JRE page | 200, **32,141 B** |
| newest, offset 0 | #2577, #2576, #2575 |
| newest, offset 20 | #2559… |
| oldest, offset 0 | #1 Brian Redban (Dec 24, 2009), #2, #3 |
| oldest past the end | `[]` |
| `offset=-1`, `limit=500` | 400 |

**Not checked:** clicking the buttons in a browser. That gap is how the
regression below shipped.

**Verified:** `tsc` and `eslint` clean. On the dev server, `/auth/confirm?type=email`
shows "Confirm my email", both account routes answer 401 when signed out, and
forgot-password answers the same as before. **Not verified with a signed-in
session:** the email-change round trip and the avatar shrink need a real
account and inbox. The logic was reviewed, not exercised.

#### Regression in Part 7, fixed

**Part 7 broke `/podcast/[id]/episodes` in production for about an hour.**
The page rendered "No episodes found for this show" above a "Load more"
button.

The cause: `page.tsx` imported `PAGE_SIZE` from `EpisodeListClient.tsx`, a
`"use client"` module. On the server that import is a client reference, not
`20`, so `getEpisodePage` got `limit: NaN` and sliced nothing.

Part 7's checks missed it. They hit the API route directly, which never
touched the constant, and measured the page's *size*, which looked plausible,
without looking at its rows. It was found by screenshotting production during
the polish pass.

The fix is `src/lib/episodePaging.ts`, which imports nothing, so both sides can
use it. `episodeDetail.ts` can't hold it, because the client would then bundle
the feed parser. Verified by clicking in headless Chrome against the dev
server:

| Action | Result |
|---|---|
| Initial load | 20 rows, starting #2577 |
| Load more | 40 rows |
| Oldest | 20 rows, starting #1 Brian Redban, button active |
| Load more again | 40 rows |
| JS errors | none |

**Lesson:** never export a value from a `"use client"` file for a server file
to import. Types are fine.

#### Measured live after deploying

Median TTFB over five requests, from the same machine:

| Page | Before | After |
|---|---|---|
| `/podcast/1200361736` | 396 ms | 309 ms |
| episode page | 367 ms | 277 ms |
| `/user/Snezhana` | 366 ms | 288 ms |
| `/user/foongous` | 347 ms | 282 ms |
| `/explore`, `/search` | ~280 ms | ~275 ms (little database work) |

Responses now carry `x-vercel-id: iad1::cle1`. Other checks on production:

- JRE's `/episodes` is 24 KB (was 928 KB).
- `/api/avatar/<id>` serves `image/jpeg`.
- A cross-site POST gets 403.
- The new headers are present.
- `npm audit` reports 0 vulnerabilities.

**Follow-ups**

- **The 3 existing avatars need re-encoding**, which means writing to
  production data, so it needs Phillip's go-ahead. They are no longer embedded
  in pages, but the 3.9 MB one is still a 2.9 MB download the first time it is
  shown. Better still would be Supabase Storage, which needs the service-role
  key this app deliberately does not hold.
- **The Change Email Address template.** In the Supabase dashboard it should
  link to
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change&next=/settings`,
  like the other two templates. With the default template the change still
  works, through Supabase's own page, but scanners can spend the link.
- **Rating an episode recovered from search still fails.** `ensureEpisode`
  only knows the feed path (the open follow-up from the 2026-11-06 recovery
  entry, confirmed by tracing). Fixing it needs the client to send the title
  so the server can repeat the search. Not done here: it is a feature change.
- **Needs a migration, so it was not done on the live database:**
  - a unique constraint on `ListItem (listId, podcastId/episodeId)` (two
    simultaneous adds can duplicate a tile);
  - one watchlist per user;
  - `Episode.externalId` unique per show instead of `showScopedGuid`.
- **Oversized selects remain** (`include: { podcast: true, … }` pulls show
  notes for list tiles), and `/user/*/diary` loads every entry unbounded.
  These matter less now that the database is in the same region. Paging the
  diary is a design question.
- **Every page with the nav is dynamic**, because `SiteNav` reads cookies, so
  Explore, About and Donate cannot be cached. Next 16's `cacheComponents`,
  with the signed-in part of the nav behind `<Suspense>`, would fix that. It
  is a larger change.
- **No full Content-Security-Policy yet**; see Part 6.
- **Data to decide on, not code:** 10 `User` rows have no login behind them
  (left over from before the Neon move), and 6 accounts never confirmed their
  email.
- **The rate limiter is per instance** (already documented in `rateLimit.ts`).


### 2026-11-06 — Security upgrade: Next.js 16.4.3, Prisma 7.10.1

- **Branch:** `main`
- **Requested by:** Phillip — "go through all of the back end code, find any
  bugs, errors, lag … ensure that vulnerabilities are minimal". This is the
  first commit of that audit.
- **Status:** Complete.

**What changed**

`npm audit --omit=dev` reported **13 vulnerable packages: 1 critical, 11 high,
1 moderate**. Next.js alone had several unauthenticated RCE advisories:

- `next/og` ImageResponse, used by the Discord bot since this morning
- Image Optimization with SVG or AVIF
- `use cache` returning typed arrays

It also had SSRF in Image Optimization, cache poisoning, and a Server Actions
DoS. Prisma's tooling pulled in vulnerable `deepmerge-ts`, `find-my-way`,
`mysql2` and `valibot`.

- `next` and `eslint-config-next` 16.2.11 → **16.4.3**. 16.4.1 is the first
  release clear of every advisory. 16.4.3 was taken for its later fixes,
  because it is two weeks old rather than days: 16.4.4 and 16.4.5 are
  supply-chain fresh. Every 16.4.x pins the patched `postcss` 8.5.23 and
  `sharp` ^0.35.5.
- `prisma` and `@prisma/client` 7.9.0 → **7.10.1** (exact, as before), and
  `@prisma/adapter-pg` ^7.10.1.
- `npm audit fix`, with no `--force`, for the transitive `fast-uri`, `nanoid`
  and `source-map-js`.
- `CLAUDE.md`'s stack line updated to match.

**Result:** `npm audit --omit=dev` → **0 vulnerabilities**.

**Verified:** `prisma generate`, `tsc --noEmit`, `eslint .` and `next build`
are clean. On the dev server these all render 200: `/`, `/explore`, `/login`,
`/signup`, `/forgot-password`, `/auth/confirm`, `/reset-password`, a podcast
page, `/search`, a profile, `/about` and `/donate`. An unknown route gives 404,
and a bogus emailed-link POST still lands on `link-expired`. The Discord bot
still renders its `next/og` image.

**Follow-ups**

- None for the upgrade. The rest of the audit follows in its own commits.


### 2026-11-06 — `/analytics`: one command that looks like Vercel's dashboard

- **Branch:** `main`
- **Requested by:** Phillip — "make it just /analytics as the only command and
  have it show everything that vercel shows but make it look very nice, very
  vercel, sleek minimalist".
- **Status:** Complete. Rendered against live data and verified locally. The
  commands are re-registered after this push.

**What changed**

- **One command.** `/analytics [period]` replaces `/traffic`, `/toppages`,
  `/referrers` and `/stats`. Registration replaces the whole command set, so
  the old four disappear from Discord. `/stats` went with them: it was database
  numbers, not Vercel's, and Phillip asked for Vercel only.
  `src/lib/discord/siteStats.ts` is deleted, and `npm run stats` still exists.
- **The reply is an image.** Discord embeds cannot look like a dashboard, so
  `analyticsCard.tsx` draws one with `next/og` (Satori + Resvg, already part of
  Next): 1600×1560, black, Geist, hairline borders, a blue area chart, and six
  breakdown panels with proportional row bars. It is uploaded as a multipart
  attachment, with one "Open in Vercel" link button and no text.
- **Everything the dashboard shows that the API exposes:** visitors, page
  views, change against the previous period, visitors over time, and Pages,
  Referrers, Countries, Devices, Browsers and Operating Systems. **No bounce
  rate:** the query API has no such metric.
- `vercelAnalytics.ts` gained `report()`, which runs all nine queries in
  parallel. Page views and their change come from a time series covering two
  periods, which is exact. Visitors come from `count`, because unique visitors
  cannot be summed. For 24h there is no fair previous window at day
  granularity, so that change is left out rather than shown wrong. Country
  codes become names through `Intl.DisplayNames`.
- Geist Regular, Medium and SemiBold are bundled in `src/lib/discord/fonts`
  with their licence (`OFL.txt`). `next.config.ts` adds them via
  `outputFileTracingIncludes`, because the path is built from `process.cwd()`
  and is not traced on its own. Confirmed in the build's `.nft.json`.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/discord/analyticsCard.tsx` | Added — the image |
| `src/lib/discord/fonts/*` | Added — Geist ×3 and its licence |
| `src/lib/discord/vercelAnalytics.ts` | Rewritten — `report()` and every breakdown |
| `src/lib/discord/replies.ts` | Rewritten — image + link button |
| `src/app/api/discord/route.ts` | Modified — multipart upload |
| `src/lib/discord/commands.json` | Modified — `/analytics` only |
| `src/lib/discord/siteStats.ts` | Deleted |
| `next.config.ts` | Modified — trace the fonts into `/api/discord` |
| `docs/discord-bot.md`, `.env.example`, `README.md` | Modified |

**Verified**

- Live Vercel data, with a stand-in for Discord that saved the uploaded PNG:
  24h, 7d and 30d all render.
- A sample with busy numbers, via a temporary route deleted before commit:
  change badges, long paths truncating with "…", and "Others" sorted last.
- Two fixes from looking at the output: the y-axis labels drifted from their
  gridlines, and the x-axis left out today. Both are now positioned absolutely
  at their point.
- `tsc`, `eslint` and `next build` clean.

**Follow-ups**

- The image is 1600 px wide, so in Discord's inline preview the panel text is
  small. Clicking it opens the full size. If Sasha reads it mostly on a phone,
  a narrower two-column layout would be easier to read.


### 2026-11-06 — Discord bot that answers with site analytics

- **Branch:** `main`
- **Requested by:** Phillip — a Discord bot so Sasha can ask for the analytics.
- **Status:** Code complete and tested locally. **Not live** until the Discord
  app exists, the environment variables are set in Vercel, and the commands
  are registered. All of that is in `docs/discord-bot.md`.

**What changed**

- `POST /api/discord` is the whole bot. Discord's HTTP interactions mean
  there is no gateway process and nothing to host beyond the site itself.
- Four commands: `/traffic`, `/toppages`, `/referrers` (Vercel Web Analytics
  query API, production only) and `/stats` (the database, same queries as
  `npm run stats`).
- Ed25519 signature check with Node's own crypto, so no new dependency.
- Allow-list by Discord user id (`DISCORD_ALLOWED_USER_IDS`). Refusals are
  private and show the caller's id, so adding someone is a copy-paste.
- Deferred reply (type 5), then the answer is PATCHed in from `after()`,
  because Discord allows 3 seconds and an analytics query plus a cold start
  can exceed that. `maxDuration = 30`.
- `/api/discord` is excluded from the proxy matcher, so there is no Supabase
  session refresh on a route only Discord calls.
- `npm run discord:register` replaces the command set from
  `src/lib/discord/commands.json`. It is guild-scoped when `DISCORD_GUILD_ID`
  is set, so commands appear at once.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/api/discord/route.ts` | Added — the interactions endpoint |
| `src/lib/discord/verify.ts` | Added — signature check |
| `src/lib/discord/vercelAnalytics.ts` | Added — Vercel query API client, errors that read well in Discord |
| `src/lib/discord/siteStats.ts` | Added — database counts |
| `src/lib/discord/replies.ts` | Added — embeds per command |
| `src/lib/discord/commands.json` | Added — command definitions |
| `scripts/discord-register.mjs` | Added — registers the commands |
| `src/proxy.ts` | Modified — matcher skips `/api/discord` |
| `package.json` | Modified — `discord:register` script |
| `.env.example` | Modified — the new variables, documented |
| `docs/discord-bot.md` | Added — setup and how it works |
| `README.md` | Modified — change log line |

**Why**

Hosting a gateway bot would mean a second always-on service. Slash commands
over HTTP need only a route, and the site already runs on Vercel. The bot
token is only for registering commands, so it never goes into Vercel.

**Verified** against the local dev server with a generated Ed25519 key and a
stand-in for Discord's webhook API (`DISCORD_API_BASE`):

| Check | Result |
| --- | --- |
| Bad signature / no signature | 401 |
| PING | `{"type":1}` |
| User not on allow-list | private refusal naming their id |
| `/stats` | deferred, then an embed with real numbers (56 accounts, 18 active) |
| `/traffic` with no Vercel token | deferred, then a plain explanation of what to set |

`tsc --noEmit` and `eslint` clean.

**Later the same day: fixed against the live API.** Once a real token
existed, the first live call showed **`until` is rounded down to the query's
granularity**. The count endpoint works in whole UTC days, so `until=now`
became last midnight and `/traffic` would have said 0 visitors on a day that
had traffic. Every query now passes `until` one unit (an hour or a day) into
the future, and any series bucket after now is dropped. `/traffic` takes its
page views from the series, which matches the chart exactly, and its unique
visitors from `count`. Summing per-bucket visitors would count a returning
person once per hour. For `24h` the visitors figure covers yesterday and today
(UTC), and the footer says so. Vercel also returns dimension rows unsorted, so
`top()` now sorts by views with "Others" last.

Live results after the fix: 24h → 1 visitor, 4 page views, 25 hourly buckets
ending at the current hour; top pages `/home` (2), `/following`, a profile;
referrers all direct. That matches the test visits made after enabling.

**Allow-list (later the same day):** `DISCORD_ALLOWED_USER_IDS` in Vercel
production is `712458108953427968` (Phillip) and `779831401369042948` (Sasha),
followed by a redeploy, since environment variables only reach new
deployments. To add someone, append their id, which the bot's refusal shows
them, and redeploy. The bot was invited with the `applications.commands`
scope only, so it is not a guild member and cannot list members ("Unknown
Guild"). That doesn't matter for slash commands.

Setup progress: the Discord app is created (application id 1568277062425383023),
the Interactions Endpoint URL has been accepted by Discord, and `DISCORD_*` and
`VERCEL_*` are set in Vercel production. `DISCORD_ALLOWED_USER_IDS` is still
empty, on purpose, so the first `/stats` reveals each person's id. Command
registration failed with 403 "Missing Access" because the bot was not yet
invited to the server.

**Still not verified:** an end-to-end command in real Discord.

**Follow-ups**

- Do the setup in `docs/discord-bot.md`, then run each command once and check
  `/traffic` renders the chart properly.
- Analytics only holds data from when it was enabled.


### 2026-11-06 — Vercel Web Analytics

- **Branch:** `main`
- **Requested by:** Phillip — set up Vercel Analytics, as the first half of a
  Discord bot that lets Sasha ask for site analytics.
- **Status:** Code complete. **Collects nothing until Analytics is enabled on
  the project in the Vercel dashboard.**

**What changed**

- Installed `@vercel/analytics` (2.0.1).
- `src/components/SiteAnalytics.tsx` (new) renders `<Analytics />` with a
  `beforeSend` that strips the query string from every `/auth/*` URL.
- `src/app/layout.tsx` mounts it once, at the end of `<body>`.
- `README.md` now carries a short change log at the top, at Phillip's request;
  this file stays the detailed record.

**Files touched**

| File | Change |
| --- | --- |
| `package.json`, `package-lock.json` | Modified — `@vercel/analytics` |
| `src/components/SiteAnalytics.tsx` | Added — analytics with token stripping |
| `src/app/layout.tsx` | Modified — renders `SiteAnalytics` |
| `README.md` | Modified — short change log at the top |

**Why**

`/auth/confirm?token_hash=…` and `/auth/callback?code=…` carry one-time login
tokens. Analytics records page URLs, so without `beforeSend` working
credentials would sit in a third-party dashboard. It lives in a client
component because a Server Component cannot pass a function prop.

Vercel has a public Web Analytics query API (`/v1/query/web-analytics/visits/…`),
which is what the planned Discord bot will read.

**Verified:** `tsc --noEmit` and `eslint` clean; `/` and `/auth/confirm` render
200 on the dev server. Not verified: events arriving in Vercel — that needs
the dashboard toggle and a production deploy.

**Follow-ups**

- Enable Analytics in the Vercel dashboard (Project → Analytics → Enable).
- Discord bot for analytics on request — planned, waiting on a Discord app and
  a Vercel access token.


### 2026-11-06 (later) — Episodes found by search no longer die on click

- **Branch:** `main`
- **Requested by:** Sasha — "how can I get episodes like that
  presidents on the site", after establishing the episode "popped up in the
  search engine, and only then when I click it nothing shows up". He chose the
  recovery-hint approach from four options.
- **Status:** Complete and verified end to end.

**The structural problem**

Podtracker had **two sources of truth for an episode and they disagree**:

| | Source |
| --- | --- |
| Search | Apple's episode index, `/search?entity=podcastEpisode` |
| Episode page | The show's RSS feed, rebuilt from scratch |

Search receives the title, artwork, date, duration and guid from Apple, builds
a link out of two of them and **throws the rest away**. The page then ignores
all of it and tries to rebuild the episode from the show's feed, which needs
the show's iTunes id to resolve.

Two things break that, neither transient:

1. **Apple's search returns shows its lookup will not serve.** Confirmed with
   Sasha on 2026-11-06: `lookup?id=6822357740` answers `resultCount: 0`, with
   and without `&entity=podcast`, for a show whose episode Podtracker's own
   search had just listed. Apple's search index and lookup endpoint disagree —
   a second instance of the mismatch already recorded for chart ids.
2. **Feeds that publish only recent episodes.** Anything older is simply not
   there to find.

Either way search shows the episode and clicking it is a dead end. This was
never one episode.

**The fix**

`hrefForSearchItem` adds `?t=<title>` to episode links. When the feed path
returns `not-found`, the page calls `recoverEpisodeFromSearch`, which searches
Apple for that title and accepts a result **only if
`episodeKeyFromGuid(result.guid)` equals the key already in the URL**.

That check is what makes the hint safe. The title only decides what to search
for; it can never decide which episode is shown. A wrong, stale or hand-edited
`t` finds nothing and the page 404s exactly as before. URLs without `t` —
pasted, bookmarked, crawled — are completely unaffected.

Recovered episodes are thinner by necessity: Apple's search carries no
description and knows nothing of neighbours, so there is no summary and no
Previous/Next. Everything needed to **rate, review and list** the episode is
there, which is the point of the page.

`generateMetadata` runs the same recovery through a shared helper, so the page
and its metadata can never disagree about whether a URL renders — and episode
pages are this site's largest search surface, so a page that renders with no
title would waste the reason it exists.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/searchItem.ts` | Modified — episode links carry `?t=` |
| `src/lib/episodeDetail.ts` | Added `recoverEpisodeFromSearch` |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — `recoverFromHint`, used by the page and its metadata |

**Verified**

13 checks against a fixture iTunes reproducing the reported state — lookup
returns `resultCount: 0` for a show the episode search happily returns
episodes of:

| Check | Result |
| --- | --- |
| No hint | `not-found`, unchanged |
| Unresolvable show + correct hint | recovered, with show name, date, duration |
| Truncated feed + correct hint | recovered |
| Hint matching nothing | `null` |
| Hint finding a **different** episode | `null` — guid hash is the only gate |
| Blank hint | `null` |
| Recovered episode's description / neighbours | empty and null, never invented |

Then the real page against a dev server pointed at that fixture:

| URL | Result |
| --- | --- |
| Without `?t=` | **HTTP 404**, "We couldn't find that" |
| With `?t=` | **HTTP 200** — title, show, "September 14, 2026", "2h 0m", and a working **Rate** button |
| `<title>` tag | "The Presidents Part 1 feat. Louis C.K. — Matt and Shane's Secret Podcast · Podtracker" |

`npx tsc --noEmit` clean.

**Follow-ups**

- **Recovery is per-request and nothing is stored.** Every visit to such an
  episode costs an Apple search. Once somebody rates one, `ensureEpisode` still
  takes the feed path and will fail for exactly these episodes — **so rating a
  recovered episode probably does not work yet.** That is the next thing to
  check; the page offers the control.
- The hint is only on links search produces. An episode reached from Explore,
  trending or a stored review has no `t` and still 404s if its feed path fails.
- `?t=` on a shared URL is ugly. It is a hint, not an identifier, so it can be
  dropped once a better recovery key exists.

### 2026-11-06 — Error and not-found pages; a 500 on unknown podcast ids

- **Branch:** `main`
- **Reported by:** Sasha — "wtf is this" on
  `/podcast/6822357740/episode/7e71ceebd139`, which "said server crashed".
  Later: "the rest of the site works, just this specific episode doesn't even
  though it should be available."
- **Status:** **Root cause found and fixed** (second commit, same day). It was
  not specific to that episode: Podtracker crashed on **every paid or
  subscriber-only podcast on Apple**.

> **CORRECTION.** The Matt-and-Shane/Patreon diagnosis below was **wrong**. It
> was inferred from the unusually high Apple id without being able to query
> Apple, and Sasha then said the show page reads "Modern Wisdom" and its images
> do not load. That is the real answer, and it is in our own code — see "What
> it actually was". The subscriber-feed fix is kept because it is a genuine
> defect on its own, just not this one.

**The actual bug**

The episode is from Matt and Shane's Secret Podcast, which sells its back
catalogue through Patreon and publishes a **separate subscriber-only feed for
Apple** — their own Patreon post tells members that Apple needs "a different
feed". A subscriber feed gets its own Apple Podcasts listing, which is why the
id in the URL (`6822357740`) is so much higher than a show registered years
ago.

So Apple answers the lookup perfectly well and hands back a feed URL that
replies **401/403 to anyone without a token, permanently**. `fetchPodcastFeed`
threw a plain `Error` carrying the status in its message, so every caller
treated that identically to a feed host having a bad minute:
`withRetry` tried twice more, gave up, and `getEpisodeDetail` reported
`unavailable` — which makes the page **throw**. Hence "server crashed" on one
show while the rest of the site was fine.

The show page survived the same failure the whole time, because it falls back
to `placeholderDetail`. Only the episode page crashed — the same asymmetry as
the unknown-id bug below.

**The fix:** `FeedFetchError` carries `status` and `permanent`. A 4xx is the
host's final answer (`permanent`, except 429, which means "later"); a 5xx or a
network error is not. `getEpisodeDetail` now reports a permanent feed refusal
as `not-found` — there is no episode list and never will be without
credentials — and keeps `unavailable` for genuine outages. `not-found.tsx`
explains the subscriber-only case, since it is now a real way to land there.

**What changed**

- **`src/app/error.tsx` and `src/app/not-found.tsx` — the app had neither.**
  Every throw rendered Next's bare "Application error: a server-side exception
  has occurred", which is exactly what "it said server crashed" looks like, and
  all five `notFound()` call sites served the unstyled default. The error page
  offers **Try again** (`reset()`), which matters because the one throw this app
  makes on purpose — `getEpisodeDetail` returning `unavailable` — is transient
  by definition.
- **`getEpisodeDetail` returned a 500 for a podcast id that does not exist.**
  `lookupPodcast` *throws* when iTunes fails and returns *null* when iTunes
  answers fine with no such show; both collapsed into `unavailable`, which makes
  the page throw. So `/podcast/<bad-id>` rendered a placeholder while
  `/podcast/<bad-id>/episode/<key>` crashed. Null now means `not-found`.

**Not the reported bug.** Sasha says the rest of the site works, so Apple and
that feed are both reachable and the id resolves. The fix above only helps when
the show genuinely does not exist.

**Investigated and ruled out**

Driving real `rss-parser` over synthetic feeds, since this sandbox cannot reach
Apple or any feed host:

| Theory | Result |
| --- | --- |
| Neighbour `previousId`/`nextId` hashing a non-string guid | Ruled out — rss-parser returns a string for every guid shape tested |
| Object-shaped `<guid isPermaLink="false">` | Ruled out — parses to a plain string |
| The old "Inside Modern Politics" stand-in resurfacing | Ruled out — removed long ago; unmatched keys now 404 |

**Found while looking — a real bug, NOT fixed**

`toFeedEpisode` resolves `guid: item.guid ?? item.link ?? item.title ?? …`.
`??` falls through on null/undefined but **not on `""`**, and `<guid></guid>`
and `<guid/>` both parse to an empty string. Every such episode therefore
hashes to the same route key, `e3b0c44298fc`, so they collide and `findIndex`
hands them each other's pages. `Episode.externalId` is `@unique`, so only one
of them can ever get a database row either.

Left alone deliberately: fixing it changes the route key of affected episodes,
which breaks any stored link to them, and doing that under a live site while a
separate crash is unexplained is two changes tangled together. Needs Sasha's
call.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/error.tsx` | Added — error boundary with Try again |
| `src/app/not-found.tsx` | Added — styled 404 |
| `src/app/status.module.css` | Added — shared, deliberately plain |
| `src/lib/episodeDetail.ts` | Modified — unknown podcast id is `not-found`, not `unavailable` |

**Verified**

Rendered in a real browser. This sandbox cannot reach Apple, which *is* the
`unavailable` condition, so the reported URL exercises the throw path exactly:

| Check | Result |
| --- | --- |
| Reported URL now renders | "This page didn't load", not a bare Next error |
| Try again button present | yes |
| Next's "server-side exception" text gone | yes |
| Error digest shown for log lookup | yes |
| Unknown route | "We couldn't find that" |

`npx tsc --noEmit` clean.

**What it actually was — the placeholder was lying**

Sasha said the show page reads **"Modern Wisdom"** and the images do not load.
Both come from one function: `placeholderDetail` in `podcastDetail.ts` is
hardcoded `title: "Modern Wisdom"`, `author: "Chris Williamson"`, and
`/placeholder-cover.svg` for every image. He was never looking at Modern
Wisdom. He was looking at the fallback.

`getPodcastDetail` returned that placeholder for **any** numeric id whose
lookup failed — whether iTunes said "no such show" or did not answer at all.
So an unresolvable id produced a complete, real-looking page for a show the
visitor never asked for, while the same failed lookup crashed the episode
page. `generateMetadata` already refused to index it, with the comment
"rather than indexing fiction", while the page went on showing that fiction to
people.

The placeholder exists for the legacy hardcoded slugs (`jre`, `huberman`) still
linked from Similar podcasts. Catching failed numeric lookups was never its
job. Now:

- **non-numeric id** → placeholder, exactly as designed
- **null** (iTunes answered, no such show) → `getPodcastDetail` returns null and
  the page calls `notFound()`
- **throw** (iTunes did not answer) → propagates to `error.tsx`, which says it
  is probably temporary and offers Try again. That page did not exist when the
  placeholder was written, which is why swallowing the error looked like the
  lesser evil then.

**`ensurePodcast` was writing the fiction to the database.** It builds a
`Podcast` row from `getPodcastDetail`, so rating, following or listing an
unresolvable show created a permanent row titled "Modern Wisdom" by Chris
Williamson under that externalId — and `upsert`'s `update: {}` meant it would
never be corrected. It now refuses. All seven callers are API routes with
their own try/catch, so it surfaces as a failed write.

**Verified — the placeholder fix**

| Check | Result |
| --- | --- |
| Unknown id → `getPodcastDetail` | `null`, not a Modern Wisdom object |
| Unknown id → episode page | `not-found`, no crash |
| Legacy slug `modern-wisdom` | still the placeholder, `isLive: false` |
| A real show | resolves normally, `isLive: true` |
| iTunes returning 503 | throws, so Try again is offered — does **not** return fiction |

**Verified — the subscriber-feed fix**

A fixture server standing in for Apple: the lookup succeeds and returns a feed
URL, and that feed answers a chosen status. The real `getEpisodeDetail` runs
against it, so this is the whole path, not a unit test of a branch.

| Feed answers | Meaning | Result | Time |
| --- | --- | --- | --- |
| 403 | subscriber-only — the reported bug | `not-found` | 77ms |
| 401 | needs auth | `not-found` | 3ms |
| 404 | feed URL gone | `not-found` | 3ms |
| 429 | rate limited | `unavailable` | 860ms |
| 503 | host down | `unavailable` | 857ms |

The timings are the second half of the proof: permanent failures return
immediately, while 429 and 503 take ~860ms — the two backoffs (250 + 600ms)
still running. That 860ms path is exactly what a 403 used to do before
reporting an outage and crashing the page.

**Follow-ups**

- **Subscriber-only shows now 404 instead of crashing, which is correct but
  not kind.** A paid show is a legitimate thing to want to log, and the page
  could say "this show's episodes are subscriber-only on Apple" and still offer
  rating at the show level. Needs a design decision from Sasha; the data to do
  it is already in `FeedFetchError.status`.
- **Design.** `status.module.css` is plain by necessity — there is no Figma
  frame for either state. Replace it when there is one.
- Decide on the empty-guid collision above.
- These pages are styled but carry **no nav and no footer**: `error.tsx` must be
  a Client Component and `SiteNav` is a Server Component that reads auth.
- A personal cloud environment named **Podtracker** was created for this repo
  allowing `itunes.apple.com`, so a future session can query Apple directly.
  This session could not move onto it while running.
- **Still open: why `6822357740` does not resolve, and where the link came
  from.** The crash and the fake show page are fixed, but that episode is still
  unreachable, and nothing here explains why Apple has no such id. The change
  log already records that **ids from Apple's charts do not always resolve
  through the `lookup` endpoint** — if that URL came from Explore or trending,
  that is the thread to pull. Needs a session on the `Podtracker` environment
  to query Apple directly.
- **Audit the other placeholder.** `episodeDetail.ts` dropped its fabricated
  episode years ago and `podcastDetail.ts` has now stopped using its one for
  numeric ids, but `placeholderDetail` is still reachable for legacy slugs and
  still returns four invented episodes with invented guids. If those slugs are
  no longer linked anywhere, the whole function can go.

### 2026-11-04 — Terms page restored with its placeholders answered

- **Branch:** `main`
- **Requested by:** Sasha — answered the three questions the
  page was reverted over: no LLC, he operates it personally, Michigan.
- **Status:** Complete, then **taken down again the same day for legal review**
  — see the update below. The page went back up with no placeholders, but was
  **never read by a lawyer**, which is what the review is for.

> **UPDATE 2026-11-04 (later) — down again, pending legal review.** Sasha is
> having his brother, a law student, read it before it is public. Reverted in
> the commit directly after this one; the page, stylesheet, footer link and
> sitemap entry went together again, for the same reason as the first time.
>
> **This is the second round trip for this page.** Do not restore it on the
> strength of the TODOs being filled — they are, and that was not the blocker.
> It goes back up when Sasha says the review is done, and the text may come
> back changed. `git revert <the revert commit>` restores the version below
> verbatim if the review returns no changes.
>
> A plain-text copy was exported for the review before it came down, with the
> five known issues listed at the top so the reviewer is not hunting for them.
> It lives outside the repo.
>
> **The signup checkbox still says "I have read the terms and conditions"** and
> there is now nothing for it to refer to. It was written as plain text rather
> than a link precisely so this would not produce a 404, so nothing is broken —
> but the wording is pointing at a document the public cannot read.

**What changed**

Reverts the revert (`0a960f6`), restoring Phillip's page, its stylesheet, the
footer link and the sitemap entry, then fills in the three answers:

| Field | Answer |
| --- | --- |
| Operator | **Alexander Knysh, an individual** — no company |
| Based in | **Michigan, USA** |
| Governing law | **the State of Michigan, USA** |

**Two sentences describe the site as it should be, not as it is.** Both were
found while filling the placeholders and both are marked at the line:

- **§10 promised self-serve account deletion, which does not exist.** The text
  read "You can delete your account at any time." `src/app/api/account/` has a
  password route and a profile `PATCH` and no `DELETE`. Publishing that is a
  written commitment the site cannot honour, so it now reads "You can ask us to
  delete your account at any time by emailing us" — true, keepable, and
  reversible to the stronger wording the moment deletion is built.
- **§10's Privacy Policy link had nothing to point at.** Rather than a link to a
  404 it now says a policy is being prepared and gives the contact address.
  Sasha is generating the policy himself; link it when it is up.

The `.todo` CSS rule is now unused. Kept, with a note saying so, because §10
needs it again for both of the above.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/terms/page.tsx` | Restored, three fields filled, §10 corrected twice |
| `src/app/terms/legal.module.css` | Restored; `.todo` marked unused-but-kept |
| `src/components/SiteFooter.tsx` | Restored — Terms link |
| `src/app/sitemap.ts` | Restored — `/terms` entry |

**Verified**

Rendered in a real browser:

| Check | Result |
| --- | --- |
| `/terms` | `200` |
| Page text contains "TODO" anywhere | `false` |
| Operator sentence | "operated by Alexander Knysh, an individual based in Michigan, USA" |
| Governing law | "the laws of the State of Michigan" |
| Deletion wording | the honest "you can ask us" version |
| Footer Terms link | present |
| JS errors | none |

`npx tsc --noEmit` clean.

**Follow-ups**

- **Build account deletion and restore §10's original sentence.** This is now a
  published commitment to delete on request, so the email route has to actually
  be honoured until self-serve exists.
- Link the Privacy Policy in §10 once Sasha publishes it, and make the signup
  checkbox label a `<Link href="/terms">` — `/terms` is live again, so that
  link no longer 404s.
- `User.termsAcceptedAt` still does not exist, so no account can be shown to
  have agreed. Asked and not yet answered.
- **Phillip has not been told any of this happened** — his page was reverted
  and restored, and §10 was edited, all without him in the loop.

### 2026-11-04 — Age and terms confirmation on signup

- **Branch:** `main`
- **Requested by:** Sasha — a checkbox on the create-account
  form reading "I'm at least 16 years old and I have read the terms and
  conditions", **not** a link, since `/terms` came down the same day. "Make it
  so the checkmark actually works."
- **Status:** Complete, driven in a real browser.

**What changed**

- A checkbox above the Create account button. Never pre-checked — a
  confirmation nobody actively made is not a confirmation.
- **The button is disabled until it is ticked**, and `handleSubmit` checks it
  again. Both, because a disabled submit button does not stop Enter from
  submitting the form from a text input.
- **`/api/auth/signup` rejects `agreedToTerms !== true`.** The form's own
  comment already says the only check that counts is the server one. Strict
  `!== true`, so a missing field, `"true"` as a string or `0` all fail. It sits
  before any Supabase or database call, so a bypass attempt costs nothing.
- `.btnPrimary` had **no disabled style at all**, so "Creating…" looked exactly
  as clickable as "Create account". Added one. The `:disabled:hover` rule is
  not redundant: without it the existing `:hover` wins and a disabled button
  *brightens* when pointed at.

**16, not 13.** Sasha's call, and a safer one — 13 is the US COPPA floor, 16 is
the GDPR threshold for consent without parental authorisation in most EU states.

**The label is deliberately not a link.** `/terms` was reverted hours earlier
(entry below) and a link to a 404 is worse than plain text. `SignupForm.tsx`
carries a comment at the exact spot saying to make it a `<Link href="/terms">`
when the page returns.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/signup/SignupForm.tsx` | Modified — `agreed` state, submit guard, checkbox, sends `agreedToTerms` |
| `src/app/signup/auth.module.css` | Modified — `.consentRow`, `.btnPrimary:disabled` |
| `src/app/api/auth/signup/route.ts` | Modified — rejects without the confirmation |

**Verified**

Dev server plus Playwright, asserting computed state rather than eyeballing:

| Check | Result |
| --- | --- |
| Checkbox pre-checked on load | `false` |
| Button disabled before ticking | `true` |
| Button disabled after ticking | `false` |
| Button disabled again after un-ticking | `true` |
| Clicking the label toggles the box | `true` (`htmlFor` wired) |
| Disabled button opacity / cursor | `0.5` / `not-allowed` |
| `POST` with no `agreedToTerms` | `400`, before any DB call |
| `POST` with `agreedToTerms: "true"` | `400` — strict check holds |

`npx tsc --noEmit` clean.

**Follow-ups**

- **Nothing is recorded.** The confirmation gates the request and is then
  thrown away — there is no `User.termsAcceptedAt`, so the site cannot show
  that any given account confirmed anything. That needs a migration and was out
  of scope for "quickly". **Do it before the terms page goes back up**, or the
  first year of accounts has no record of agreeing to it.
- Make the label text a `<Link href="/terms">` when `/terms` returns.
- Existing accounts have confirmed nothing. If that matters once the terms are
  real, it needs a one-time prompt on next sign-in.

### 2026-11-03 — Terms of Service page (drafted, not finished)

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — sent a screenshot of a reel
  listing "20 things to have Claude do so your app doesn't get sued" and asked
  for a TOS based on it.
- **Status:** Partial, then **taken back off the site on 2026-11-04** — see the
  update directly below. The page was live and linked, but **three `TODO` fields
  in the text have to be filled in before it is worth anything**, and it has
  not been read by a lawyer.

> **UPDATE 2026-11-04 — reverted, not abandoned.** Sasha asked for the page to
> come down until the `TODO` fields are filled, rather than leave amber
> placeholders public while the site is submitted to directories. Reverted in
> the commit directly after this one: the page, its stylesheet, the footer link
> and the sitemap entry all went together, because a footer link to a 404 and a
> sitemap advertising a dead URL to Google are both worse than no page.
>
> **The work is intact in history and is one command to restore:**
> `git revert <the revert commit>` brings all four back exactly as written.
> Restore it once the operator's legal name, the country/state, the governing
> jurisdiction and the Privacy Policy link are known — the page is good, it was
> only ever missing those four facts. Everything below describes what is in that
> commit and still applies when it comes back.

**What changed**

- New `/terms` page: a plain-English summary box followed by 14 numbered
  sections — who we are, age limits (13+, 16 in the UK/EEA), accounts, user
  content ownership and the licence to display it, prohibited conduct,
  moderation, where podcast data comes from, copyright complaints, donations,
  data, as-is, limitation of liability, changes, governing law.
- Footer link to `/terms`, placed last.
- `/terms` added to the sitemap.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/terms/page.tsx` | Added — the terms themselves |
| `src/app/terms/legal.module.css` | Added — one 760px column of readable prose |
| `src/components/SiteFooter.tsx` | Modified — Terms link |
| `src/app/sitemap.ts` | Modified — `/terms` entry |

**Why**

Written against what the site actually does, not from a template: accounts via
Supabase, user-written reviews and lists, podcast metadata and artwork taken
from Apple's charts and public RSS feeds, and **real money through Stripe on
`/donate`**. That last one is why this came up now — taking payments is what
raises the stakes on having terms at all, so §9 says plainly that donations are
gifts, buy nothing, and are not refundable, and §7 states Podtracker is not
affiliated with any show and will take a show down on request.

The `TODO` spans are deliberate and styled to be impossible to miss (amber,
left-bordered). They mark the three things that genuinely cannot be guessed:
who legally operates the site, where that entity is, and which law governs
disputes. A fourth marks the Privacy Policy link, which has nowhere to point
yet.

**Verified**

`npx tsc --noEmit` clean, `npm run lint` clean, production build compiles.
Rendered in a browser: 16 sections, 4 TODOs, footer link present, no
horizontal scroll at 390px.

**Follow-ups**

- Fill the four `TODO` fields. Until then the page is a draft in public.
- Have a lawyer read it. This is a drafted starting point, not legal advice.
- The reel's list spans a TOS, a privacy policy, a cookie policy and
  accessibility work. **Only the TOS exists.** The Privacy Policy is the next
  one that matters, because §10 points at it and because the site collects
  email addresses.

### 2026-10-28 — Episode pages never showed you your own rating

- **Branch:** `main`
- **Reported by:** Sasha — rated a Theo Von episode "Ok", the
  average moved, but the mic was still grey when he opened the episode again.
- **Status:** Fixed and verified against a real Postgres.

**The bug**

The episode page rendered its controls with no viewer state at all:

```tsx
<RatingWidget styles={styles} externalId={id} episodeKey={epId} />
```

`RatingWidget`'s `initialTier` defaults to `null`, so `rating` started null on
every load and the `ratedClass` colour was never applied. **This affected every
user on every episode**, not one episode — the rating saved correctly and
counted toward the average, so only the viewer's own indicator was wrong, which
is why it read as a display glitch rather than a lost write.

The show page had been passing `initialTier={viewerState.tier}` since the
controls were built. The episode page was simply never wired up — there was no
episode equivalent of `getViewerPodcastState`.

**`NextListeningButton` had the identical bug** two lines below, and is fixed in
the same change: it takes `initialAdded`, the episode page passed nothing, so
"Add to next listening" reset to "Add" on every refresh. `AddToListButton`
fetches its own state and was unaffected.

**The fix**

`getViewerEpisodeState(podcastExternalId, episodeKey)` in `viewerState.ts`,
mirroring `getViewerPodcastState`. It resolves the episode **exactly** the way
`getEpisodeRatingSummaryByKey` does — `Episode.externalId` is the feed GUID and
the route carries `episodeKeyFromGuid` of it, so nothing matches in SQL and the
show's stored episodes are matched in JS. Matching the summary's resolution is
the point: if the two disagreed about which row the episode is, the average
would count a rating the mic doesn't show, which is this bug again.

The page now resolves both in one `Promise.all`.

**Verified**

Real Postgres 16, migrations applied, running the function's query body with the
real `episodeKeyFromGuid` and the real Prisma client. `getCurrentUser()` was
stood in for with a literal id — it needs Supabase, and it is the same call the
show page already makes.

| Check | Result |
| --- | --- |
| Rated episode → our tier | `OK` |
| Rated episode → in next listening | `true` |
| Unrated episode → tier | `null` |
| Second user rating the same episode | sees `HIGHLY_RECOMMEND`, not ours |
| Second user → our next listening | `false` |
| Episode key matching nothing | `null`, no throw |

`npx tsc --noEmit` clean.

**Per-viewer data on a shared page.** Checked rather than assumed: `next.config.ts`
sets no `cacheComponents`/`dynamicIO`, and the Next 16.2.11 docs state that
`cookies` "will opt a route into dynamic rendering". `getCurrentUser` reads
cookies via the Supabase server client, so the episode page is now rendered per
request and one viewer's rating cannot be cached and served to another. The show
page has worked this way since it was built.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/viewerState.ts` | Added `getViewerEpisodeState` and `ViewerEpisodeState` |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — loads viewer state, passes `initialTier` and `initialAdded` |

**Follow-ups**

- `GET /api/rate` already did this exact lookup for `/log`, which picks its
  target in the browser. The two now duplicate the key-resolution walk. Worth
  collapsing the route onto `getViewerEpisodeState` next time either is touched;
  not done here to keep a user-facing fix small.
- **`ReviewWidget` was not examined.** The `GET /api/rate` comment says the
  log/review popup should open showing a rating you already gave, and the
  episode page passes it no initial state either. It may have the same bug; it
  was outside what was reported and is untested either way.

### 2026-10-27 — Two landing-page copy fixes; the third report was not a defect

- **Branch:** `main`
- **Requested by:** Sasha — three copy slips reported as live
  for a week, to be fixed in one push.
- **Status:** Two fixed and pushed. The third does not exist in this repo — see
  below and Follow-ups.

**What changed**

- `"worth watching"` → `"worth a listen"` in the first feature tile. "Watching"
  was wrong for a podcast site.
- `"share your thoughts to the world"` → `"share your thoughts with the world"`
  in the third tile.

Both strings live in `WhatIsPodtracker`, which renders on the landing page
**and** at `/about`, so each fix lands in two places.

**The third report: a second "Welcome to Podtracker!"**

There isn't one, and there never has been. Checked rather than assumed:

| Check | Result |
| --- | --- |
| Occurrences in `src/` at HEAD | 1, in `HeroIntro.tsx` |
| `<h1>` elements on the landing page | 1 |
| Commits that ever changed the string's count | 2 |
| `d3bc841` ("Add a hero subheading…") | Removed the `<h1>` from `page.tsx` and added it to `HeroIntro.tsx` — net count unchanged |

**Why it looks duplicated if you read the DOM.** `TypedText` renders `text`
three times on purpose:

- `.typedSrOnly` — the whole heading at once for screen readers, because the
  animation is decorative. Hidden with the standard clip pattern.
- `.typedGhost` — `visibility: hidden`, holds the final width so the heading
  does not reflow while typing. `aria-hidden`.
- `.typedVisible` — absolutely positioned over the ghost; the copy that animates.

All three are styled correctly in `landing.module.css`, so only one is visible.
**Do not "deduplicate" them.** Removing the first breaks screen-reader access;
removing the second reintroduces layout shift during typing.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/WhatIsPodtracker.tsx` | Modified — two feature-tile strings |

**Follow-ups**

- **If a second "Welcome to Podtracker!" is genuinely on screen somewhere, it is
  not in this repository and remains unidentified.** The likeliest candidate is a
  Supabase auth email template: those are configured in the Supabase dashboard
  and leave no trace in the repo, which has already cost this project a session
  once (see the custom-SMTP entry). A URL or a screenshot would settle it.

### 2026-10-24 — "That password isn't allowed" never said why

- **Branch:** `main`
- **Reported by:** Sasha — a friend signing up was refused with
  a password well over ten characters and could not tell what was wrong.
- **Status:** Fixed. **The underlying Supabase setting is still unidentified** —
  see Follow-ups.

**What was wrong**

The message was not from our own policy. `passwordPolicy.ts` returns specific
wording ("Password needs to be at least 10 characters", "That password is one of
the most commonly used ones"), and none of it matches what he saw. *"That
password isn't allowed. Please pick another."* came from one catch-all line in
`authErrorMessage`:

```ts
if (raw.includes("password")) return "That password isn't allowed. Please pick another.";
```

So Supabase refused it **after** our checks passed, and the reason — the only
thing the person needed — was thrown away on the way to the screen.

**The fix**

That branch now distinguishes the three rules Supabase actually enforces, and
passes anything else through in Supabase's own words:

| Supabase says | We now say |
| --- | --- |
| known to be weak / easy to guess | "...appeared in a known data breach..." |
| should be at least N characters | "Password needs to be at least N characters" (N lifted from the message, so the two can't disagree) |
| should contain one character of each: abc…, ABC…, 012… | "a mix of upper and lower case letters, numbers and symbols" |
| anything else | its own text, rather than "pick another" |

The leaked-password case is the one worth having: it is length-independent, so
it is exactly the rule that refuses a long password and leaves someone baffled.
Supabase states the character-class rule by listing the whole alphabet, which is
why that one is translated rather than passed through.

**Being specific is safe here**, unlike the email branches above it. Every one of
these describes the password just typed, so it discloses nothing the person did
not supply — there is no account to enumerate.

**`authErrorMessage` moved to `src/lib/authErrors.ts`.** `auth.ts` imports `db`
and therefore `pg`, so nothing importing it can be compiled and run without a
database — which is how this branch went two months without anyone checking what
it said out loud. The new module imports nothing; `auth.ts` re-exports it, so all
four call sites are untouched. Third time this split has paid for itself, after
`searchItem.ts` and `ratingScale.ts`.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/authErrors.ts` | Added — the whole function, with the password branch rewritten |
| `src/lib/auth.ts` | Modified — copy removed, re-exports the new module |

**Verified**

Compiled and run against **13 cases**: all three Supabase password rules in their
real wording, an unknown password rule passing through, and nine regression
checks covering every other branch (wrong password, unconfirmed email, both rate
limits, bad address, already registered, signups disabled, unknown, `undefined`).
All pass. `tsc`, `eslint` and a production build clean.

**Amendment, same day — the rule was identified, and the forms were the bigger
problem**

Sasha reproduced it: **leaked-password protection**, Supabase's Have I Been
Pwned check. Length-independent, which is exactly why it refused a twelve-
character password and made no sense to the person hitting it.

**Kept on.** It is real protection, people reuse passwords across sites, and
this app cannot do the check itself — a breach corpus needs HIBP's range API,
the "worth adding later" noted in `passwordPolicy.ts`. Turning it off to gain a
few signups would trade a real safeguard for marginal growth.

**The friction was never the rule. It was that no screen mentioned it.** The
signup form reads:

> At least 10 characters.

— which is `MIN_PASSWORD_LENGTH`, *our* rule, and the only one it knows. So the
form stated a requirement, he met it with twelve characters, and was refused by
a rule it had not named. **A hint listing only the rules we happen to own is
worse than no hint, because it reads as the complete list.**

So `PASSWORD_HINT` now lives in `passwordPolicy.ts` and names both rules,
including the one Supabase enforces and we do not. All three forms that set a
password use it:

| Form | Before | Now |
| --- | --- | --- |
| `/signup` | "At least 10 characters." | shared hint |
| `/reset-password` | "At least 10 characters." | shared hint |
| `/settings` | **nothing at all** | shared hint |

`/settings` was the worst of the three — changing a password was the one place
the rules were entirely invisible until you broke one. It also had no
`.fieldHint` class, so that was copied from `auth.module.css` to keep the three
identical.

**Verified:** `/signup` serves the new text. `/reset-password` and `/settings`
are auth-gated and cannot render for an anonymous request, so they were checked
in the built client bundles instead — the string appears in three, matching the
three forms. `tsc`, `eslint` and a production build clean.

**Follow-ups**

- **Supabase's minimum and `MIN_PASSWORD_LENGTH` are configured separately** and
  nothing keeps them in step. If Supabase's is higher than 10, a password this
  app accepts is refused there, and `PASSWORD_HINT` would be stating a number
  that is not the real floor. The error message reports Supabase's figure, so a
  mismatch is visible once someone hits it — but nothing checks the two agree.
- **The policy still has two owners.** `passwordPolicy.ts` holds length, the
  banned list and the identifier check; Supabase holds breach detection and
  whatever else is toggled in its dashboard. That split is now *described* to
  users rather than hidden from them, which was the bug — but a rule added in
  the dashboard tomorrow still would not reach `PASSWORD_HINT`.

### 2026-10-22 — `<p>` tags showing in podcast descriptions

- **Branch:** `main`
- **Reported by:** Sasha — "change all the descriptions and
  remove the `<p>` part from them".
- **Status:** Fixed.

**What was wrong**

Feed descriptions are HTML. A show's `<itunes:summary>` and an episode's
`<content:encoded>` arrive wrapped in `<p>`, with `<a href>` and `<br>` inside,
and this app prints them into React text nodes — so the markup showed verbatim.

Episode **pages** escaped it, because `summaryOnly` ran a private `stripHtml`
first. Two paths never did:

- **The show description**, which went from `feed.description` straight to
  `/podcast/[id]`. This is the `<p>` that was reported.
- **The "guest" line under each recent episode**, which used
  `item.contentSnippet ?? item.content`. `contentSnippet` is rss-parser's
  pre-stripped version and is usually there; the `content` fallback is raw HTML.

**The fix**

`lib/feedText.ts` — `feedTextToPlain`, applied in `podcastApi.ts` at the
boundary where feed text enters, so everything downstream gets text. The private
copy in `episodeDetail.ts` now points at it; two implementations of this would
have drifted.

Two things the old stripper got wrong, both now covered:

- **It left entities alone**, so `&amp;` and `&#39;` printed literally. Named,
  decimal and hex escapes are decoded now — **after** tags are removed, because
  the other order turns a feed's escaped `&lt;p&gt;` into a real tag the
  stripper has already run past.
- **It stranded spaces before punctuation.** Tags become a space (deleting them
  turns `one</p><p>two` into "onetwo"), which meant
  `<a href="…">our page</a>.` came out as "our page ." Feed descriptions are
  mostly links, so this was constant — and because episode pages shared the
  stripper, they had it too.

**Found by testing, not by reading.** The stranded-space bug failed a case
written to check something else, and would otherwise have shipped.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/feedText.ts` | Added — strip tags, decode entities, tidy punctuation |
| `src/lib/podcastApi.ts` | Modified — applied to show and episode descriptions |
| `src/lib/episodeDetail.ts` | Modified — private `stripHtml` now delegates |

**Verified**

`feedText.ts` imports nothing, so it was compiled and run against **22 cases**:
the reported `<p>` wrapper, adjacent paragraphs not gluing words together,
`<br>`, anchors keeping their text, `&amp;`/`&#39;`/`&#8217;`/`&nbsp;`/`&hellip;`
and hex escapes, escaped markup staying text, double-escaped ampersands,
unclosed tags, an out-of-range numeric escape, and five guards that the
punctuation fix leaves decimals and ellipses alone. All pass. `tsc`, `eslint`
and a production build clean.

**Follow-ups**

- **Titles are not run through this.** A show or episode called `AT&amp;T` still
  prints the escape. Same helper would fix it; not asked for, and titles rarely
  carry tags the way descriptions do.
- Descriptions are flattened to one paragraph. They were already rendered inside
  a single `<p>`, so no structure is lost that was previously visible.

### 2026-10-22 — Home page shows up to 8 reviews instead of 3

- **Branch:** `main`
- **Requested by:** Sasha. He asked whether reviews could be
  auto-liked so more of them reached the home page — "so the site feels less
  dead". The answer was no, and the real fix was one number.
- **Status:** Complete.

**Why auto-liking would not have worked**

`getTrendingReviews` orders by `[likes _count desc, listenedDate desc]`. With no
likes every review ties at zero and recency decides. Liking all of them makes
every review tie at **one** — same tie, same tiebreaker, same order.

Demonstrated rather than asserted, on a scratch database with five reviews, one
of them genuinely liked:

| | Order |
| --- | --- |
| Before | r2 (1 like), r5, r4, r3, r1 |
| After liking all five | r2 (2 likes), r5, r4, r3, r1 |

Identical. The only thing that changed was the counts shown on the page — and
those are **displayed** to visitors, so it would have published numbers that
were not true, under a `userId` belonging to a real account. For a site whose
pitch is "which episodes are worth it, based on audience reactions", that is the
worst number to fabricate.

**What was actually wrong**

Nothing was being filtered. Every review carrying text is eligible; the home
page asked for `getTrendingReviews(3)` and got the top three of a short list.
Raised to **8**.

Even on purpose: `.reviewsGrid` is `1fr 1fr`, so an odd cap guaranteed a
half-empty last row however many reviews existed — part of why the section read
as sparse. A ceiling rather than "all of them", so it stays a section once there
are hundreds.

Verified on the same scratch database: limit 3 returned three of five rows,
limit 8 returned all five, with the genuinely liked review still on top.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/home/page.tsx` | Modified — `getTrendingReviews(3)` → `(8)` |

**Follow-ups**

- **The bigger surface is podcast pages.** Their "Popular reviews" section is
  still behind `HAS_COMMUNITY_DATA` with placeholder content. Wiring it to real
  reviews would put them on every show page rather than one home-page row —
  offered, not yet asked for.
- **The heading still says "Trending reviews"** while nothing has likes, so it
  is really a recency list. Raised with Sasha; left as it is unless he wants it
  changed.

### 2026-10-20 — Emailed links were being spent by scanners before anyone clicked them

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "the sending email system works
  like 10 percent of the time and when it works it just says the link expired".
- **Status:** Code complete. **Takes effect only after the Supabase email
  templates are changed** — see below. Without that the links still go through
  Supabase's own verifier and the problem remains.

**The actual cause, after two rounds of fixing the wrong thing**

Every link so far verified on **GET**. Supabase's default templates point at its
own `/auth/v1/verify`, which spends the one-time token on arrival; our
`/auth/callback` did the same.

Mail does not reach a person untouched. Outlook Safe Links, Gmail, corporate
antivirus and chat-app link previewers all fetch URLs before a human sees them.
Whichever gets there first spends the token. The person then clicks and is told
the link expired — intermittently, because it depends on whether anything
scanned that particular message.

That is "works about 10% of the time", and it explains the two earlier rounds:
the callback fix and the `/reset-password` fix were both real bugs, but neither
was this one.

**Reproduced, not assumed.** Against a stand-in whose tokens are genuinely
single-use:

```
OLD /auth/callback   scanner GET -> /reset-password      (token spent)
                     human   GET -> /login?error=link-expired
NEW /auth/confirm    scanner GET -> 200, nothing spent
                     scanner GET -> 200, nothing spent
                     human  POST -> /reset-password
```

**What changed**

- **`/auth/confirm`** — new. A GET renders a button and **verifies nothing**.
  Copy varies by link type: "Reset your password", "Confirm your email", and so
  on.
- **`POST /api/auth/confirm`** — new. The only thing that spends a token.
  Scanners issue GETs; none submit forms. Redirects with **303** so the browser
  follows with a GET rather than re-POSTing to the destination.
- A `recovery` link always lands on `/reset-password`, whatever `next` asks
  for; everything else sanitises `next` against open redirects as before.
- The token moves in a hidden field rather than staying in the URL, keeping it
  out of browser history and out of any `Referer` sent onward.
- `forgot-password`, `signup` and `resend-confirmation` now send people to
  `/auth/confirm` instead of `/auth/callback`.

`/auth/callback` is kept, unchanged, for links already sitting in inboxes.

**The half that is not code, and without which none of this helps**

Supabase's default templates use `{{ .ConfirmationURL }}`, which points at
Supabase's verifier regardless of the `redirectTo` we pass — so the token is
still spent on a GET, just one hop earlier. The templates have to send people
straight to our page instead. Under **Authentication > Emails > Templates**:

*Reset password:*
```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Reset your password</a>
```

*Confirm signup:*
```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next=/home">Confirm your email</a>
```

`{{ .TokenHash }}` rather than `{{ .ConfirmationURL }}` is the whole point.

**Verification**

Browser-driven against the single-use stand-in: the page shows the right copy
per type, clicking lands on `/reset-password` with "Set a new password", a
second use of the same token gives `/login?error=link-expired`, and a signup
link shows its own copy. `tsc`, `lint` and `build` clean.

**Not verified:** anything against real Supabase or a real inbox — the sandbox
cannot reach either. Whether real scanners leave the new page alone can only be
confirmed by sending real mail.

---

### 2026-10-19 — A subheading under the landing headline, fading in after it types

- **Branch:** `main`
- **Requested by:** Sasha — a subheading under "Welcome to
  Podtracker" saying "Your Podcast listening diary." then "Log, rate, and review
  every podcast you listen to.", fading in once the headline has typed out.
- **Status:** Complete, verified in a browser.

**What changed**

- `HeroIntro.tsx` (new) holds the `<h1>` and the two new lines together, and the
  landing page renders it instead of the bare heading.
- `TypedText` gained an optional `onFinished`, fired once when the last
  character lands.
- `.heroSub` in `landing.module.css`: hidden, lifted 8px, fading in over 600ms
  when `HeroIntro` adds `.heroSubVisible`.

**Why it is shaped this way**

**The timing is not recreated from `speedMs` and `startDelayMs`.** That was the
obvious approach and it is wrong: `TypedText` skips the animation entirely under
`prefers-reduced-motion` and is finished on the first paint, so a caller
computing `350 + 22 × 70` would hold the subheading back nearly two seconds for
exactly the visitors who asked for no movement. The component that knows when it
finished is the one that says so.

**They live in one component** because the landing page is a Server Component
and cannot pass a callback to a client one.

`onFinished` is held in a ref inside `TypedText`. An inline arrow from the
caller is a new function on every render, so depending on it directly would fire
the callback on every render once typing was done, rather than once when it
finished.

The subheading is **not** `aria-hidden` and is hidden with `opacity`, not
`display`, so it stays in the accessibility tree and in what a crawler reads
whether or not the animation has run — it is the clearest statement on the site
of what Podtracker actually is.

Serif, like everything else on the landing page; Roboto stays reserved for
reviews. Lead line 23px in `--text`, detail 17px in `--text-muted`, so it reads
as the line under the headline rather than a second headline.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/HeroIntro.tsx` | Added |
| `src/app/TypedText.tsx` | Modified — optional `onFinished` |
| `src/app/page.tsx` | Modified — renders `HeroIntro` |
| `src/app/landing.module.css` | Modified — `.heroSub` and friends; `h1` margin 28px → 20px |

**Verified**

Driven in a real browser, asserting computed opacity rather than eyeballing a
screenshot:

| Moment | Headline | Subheading opacity |
| --- | --- | --- |
| 600ms in | `Wel` | `0` |
| After typing | `Welcome to Podtracker!` | `1` |
| Reduced motion | complete immediately | `1`, no transition |

**Follow-ups**

- **"Your Podcast listening diary." keeps its capital P — that is deliberate.**
  Flagged to Sasha as reading like a typo mid-sentence; he looked at it and
  chose to keep it (2026-10-19). **Do not "fix" it to lowercase.**
- Both lines fade together. A short stagger between them would be a nicer
  effect, but it was not asked for and this page has no other staggered motion.

### 2026-10-19 — "Link expired" on links that had not expired

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — immediately after the callback
  fix: "now it just says link expired even when it definitely has not expired".
- **Status:** Complete.

**The bug**

`/reset-password` gated on `getCurrentUser()`, which needs **two** things: a
Supabase session, and a matching `User` row in our Postgres. The endpoint the
page submits to, `/api/auth/reset-password`, asks only for the session.

So the page and the form behind it disagreed about who was allowed in. Anyone
with a valid session but no profile row saw **"Link expired"** on a link that
was fine — and the API would have accepted them.

Who has no profile row: every account created before the move off Neon, whose
profile was left behind in that database. Those are exactly the accounts most
likely to be reset-testing, because they are the ones that cannot sign in.

**Why the coupling was wrong anyway**

Setting a new password needs proof you control the inbox, which the link already
is. The profile row has no bearing on it. Requiring one was both incorrect and
actively misleading about the cause.

**What changed**

`/reset-password` now reads `supabase.auth.getUser()` directly, matching the
endpoint. It also handles Supabase being unconfigured, and the genuine
no-session case gained a line about opening the link on a different device from
the one that requested it — which is a real cause of failure with the PKCE flow
and was invisible before.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/reset-password/page.tsx` | Rewritten — session check instead of `getCurrentUser()` |

**Verification**

Against a Supabase stand-in and a database with **zero** `User` rows, which is
the exact failing condition:

| Case | Before | After |
| --- | --- | --- |
| Recovery link, session, no profile row | "Link expired" | **"Set a new password"** with the form |
| No session at all | "Link expired" | "Link expired", now naming the once-only rule, the device caveat, and a way to request another |

`tsc`, `lint` and `build` clean.

**Worth saying**

Two bugs in a row here both reported as "it returns me to login" / "it says
expired", and neither was about expiry. Both were a mismatch between what one
piece of the flow produced and what the next piece expected. The lesson for this
flow specifically: the page and the endpoint behind it must agree on what counts
as authorised, or the page will refuse people the endpoint would serve.

---

### 2026-10-19 — Password reset links bounced to login; the callback only understood half of Supabase's links

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "when i do reset password it
  just returns me back to the login", plus "make sure everything is centered and
  properly aligned cause it just looks off".
- **Status:** Complete.

**The bug**

`/auth/callback` read only `?code=`. Supabase sends emailed links in **two**
shapes, and which one you get depends on the flow and the email template:

| Shape | Flow | Verified with |
| --- | --- | --- |
| `?code=…` | PKCE | `exchangeCodeForSession` — same browser only, the verifier is in a cookie there |
| `?token_hash=…&type=recovery` | what the default templates produce | `verifyOtp` — works in any browser |

Password reset links arrived in the second shape. `code` was null, so the route
took its "no code" branch and redirected to `/login?error=missing-code`.

**And nothing read that error.** `/login` only looked at `?confirm=`. So the
whole failure surfaced as: click the link in your email, land back on the login
page, no message, no explanation. Exactly what was reported.

A note worth keeping: the `code`-only flow would have failed anyway for anyone
opening the link on a different device from the one that requested it, which is
most people checking email on a phone.

**What changed**

- **`/auth/callback` accepts both shapes.** `token_hash` + `type` goes through
  `verifyOtp`, `code` through `exchangeCodeForSession`, and a link carrying
  neither now redirects with `error=bad-link` instead of blaming a missing
  code. `type` is checked against an allow-list before being used.
- **A `recovery` link always lands on `/reset-password`**, whatever `next`
  says. Proving control of an inbox is not the same as knowing the password, so
  it should reach the form that sets a new one rather than the signed-in site.
- **`/login` renders the error**, mapping the code to a sentence plus a link to
  request a new one. The message lives in the page, not the URL — a message
  passed in a query string is a message an attacker can choose.
- Every failure path now logs to the server as well.

**Alignment**

`.authWrap h1` was left-aligned while `.authNote` and `.authSwitch` were
centred. Worst on the message screens — "Check your email", "Link expired" —
where a hard-left heading sat over centred body text. The heading is centred
now. Field labels stay left: a centred label over a full-width input is harder
to scan, not tidier.

**This diverges from Sasha's Figma** and is noted in the CSS as such. Phillip
asked for it, alongside the site-wide centring from earlier in the project.
Raise it with Sasha rather than silently reverting.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/auth/callback/route.ts` | Rewritten — handles both link shapes |
| `src/app/login/page.tsx` | Modified — maps error codes to messages |
| `src/app/login/LoginForm.tsx` | Modified — renders the banner |
| `src/app/signup/auth.module.css` | Modified — centred the auth heading |

**Verification — against a Supabase stand-in serving the recovery flow**

| Link | Result |
| --- | --- |
| `token_hash` + `type=recovery` | → `/reset-password` (was → `/login?error=missing-code`) |
| `type=signup&next=/home` | → `/home` |
| `type=signup&next=//evil.com` | → `/` — open redirect still refused |
| `type=bogus` | → `/login?error=bad-link`, never verified |
| neither code nor token_hash | → `/login?error=bad-link` |

`/login?error=link-expired` and `?error=bad-link` both render their sentence.
Screenshotted: heading centre measured at 450px on a 900px viewport, matching
the body text. `tsc`, `lint` and `build` clean.

**Context**

Resend is live — domain verified, SMTP configured in Supabase, Confirm email
switched on. The reset link failing was the first thing exercised once real
email started arriving.

---

### 2026-10-15 — The average-rating microphone ignored the rating

- **Branch:** `main`
- **Reported by:** Sasha — "the two average ratings are highly
  recommend but the microphone is still green", with a screenshot of
  `/podcast/360084272` showing a pink **Highly Recommend** label under a green
  mic.
- **Status:** Fixed, and **verified in a browser** against seeded data.

**What was wrong**

`.avgMic svg path` had a hardcoded `fill`, left over from the mock era when the
average was a fixed number:

| Page | Was | Meaning |
| --- | --- | --- |
| Show | `var(--recommend)` | always green — matched the old mock 3.6 |
| Episode | `var(--highly-recommend)` | always pink — matched the old mock 3.8 |

Nothing ever made it follow the data. When ratings went real on 2026-10-03 the
label started tracking the tier and the mic kept its mock colour, so the two
disagreed for every tier except the one each page happened to be frozen at. The
episode page was wrong in the other direction, which is why only one of them got
noticed.

**The fix**

`fill: currentColor`, with the tier class now on `.avgMic` as well as the label,
drawing on the same five tokens the distribution labels use — so the mic, the
label and the bars cannot disagree. `tierFromScore` never returns "didn't
finish", so there is deliberately no `.avgMic.didnt`. Both pages also resolve
the tier once into `averageTier` instead of an inline IIFE, since three things
need it now.

**Not changed:** the distribution bars are all `--accent-blue` on purpose — the
tier is carried by the coloured label beside each bar. That is documented in the
stylesheet and was left alone.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/podcast/[id]/page.tsx`, `.../episode/[epId]/page.tsx` | Modified — tier resolved once, class on the mic |
| `src/app/podcast/[id]/podcast.module.css`, `.../episode.module.css` | Modified — `currentColor` plus per-tier colour |

**How it was verified — the local-Postgres route, used for real**

The 2026-10-07 entry noted a local Postgres is available here and that past work
had been needlessly pessimistic about testing. First time using it on a bug:

1. `initdb` as `postgres`, `prisma migrate deploy`, seeded JRE with two
   `HIGHLY_RECOMMEND` ratings — the exact case from the screenshot.
2. Served the production build against it and loaded the real page. Apple's API
   is blocked here so the show details fall back to the placeholder, but the
   ratings block renders from the database, which is the part under test.
3. Asserted **computed styles**, not a screenshot: mic `fill` and label `color`
   both `rgb(255, 64, 217)` — `--highly-recommend`.
4. Flipped the seeded tier through `RECOMMEND`, `OK` and `DONT_RECOMMEND`,
   confirmed the mic class followed each time, then re-asserted agreement on
   `DONT_RECOMMEND`: both `rgb(255, 0, 0)`.
5. Stopped the server and removed the data directory.

**Follow-ups**

- None for this. The item from 2026-10-07 still stands: the rating summary
  queries have only been checked as arithmetic, never as SQL, and this same
  route would settle them.

### 2026-10-14 — Signup returns to login after the confirmation screen

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "once the user has been sent to
  the verify your email screen I want you to return them back to the login
  page". Asked which of three shapes he wanted; answer was no preference, so
  the literal reading was built.
- **Status:** Complete.

**What changed**

The "Check your email" screen now counts down from 8 seconds and then goes to
`/login?confirm=pending`. The countdown is visible — "Taking you to login in
5… Go now" — because a page that moves on its own with no warning reads as a
glitch.

**Clicking resend cancels it.** Being pulled to another page mid-action is the
single clearest way to make an automatic redirect feel broken, so the countdown
stops and the line becomes a plain "Back to login" link.

The login page reads `?confirm=pending` **on the server** and passes it down,
rather than `useSearchParams` in the client component, which would need its own
Suspense boundary. When set, it shows: *"Your account is made. Click the link in
your email to confirm it, then log in here."* Without that, someone arrives at a
bare login form seconds after signing up and reasonably concludes signup failed.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/signup/SignupForm.tsx` | Modified — countdown, redirect, cancel-on-resend |
| `src/app/login/page.tsx` | Modified — reads `?confirm=pending` |
| `src/app/login/LoginForm.tsx` | Modified — optional notice |

**One lint rule worth obeying rather than silencing**

The countdown started in a `useEffect` watching `awaitingEmail`, which tripped
`react-hooks/set-state-in-effect` — an effect whose only job is copying one
piece of state into another. Moved to the point `awaitingEmail` is set, which is
the same moment with one less render pass.

**Verification — in Chromium**

- heading reads "Check your email", countdown appears and ticks ✓
- lands on `/login?confirm=pending` without being touched ✓
- the login page explains why they are there ✓
- after clicking resend: countdown gone, "Back to login" shown, **still on
  `/signup` twelve seconds later** ✓

`tsc`, `lint` and `build` clean.

**Also this session, not in the repo**

A setup checklist for Resend was published as an artifact, after Phillip said
the chat instructions were hard to follow — ten steps with copy buttons for
every value, the Fastmail "do not touch these records" warning placed in the
step where the mistake would happen, and the two silent failures (redirect
allow-list, email rate limit) promoted to steps of their own.

---

### 2026-10-07 — `npm run stats`: where the site actually stands

- **Branch:** `main`
- **Requested by:** Sasha, who asked how many users the site
  has. The answer lived across three Supabase dashboard screens, and the number
  that matters most wasn't on any of them.
- **Status:** Complete, and **verified against a real Postgres** — unusually for
  this environment. See below.

**What it reports**

People (accounts, signups this week, **how many have actually done something**,
how many have written a review), what they have made (logs, reviews, show and
episode ratings, follows, lists) and social (user follows, likes, comments).

"Have done something" is the point of the thing — a signup who has never rated,
logged or followed anything has seen the site but not used it, and that
distinction is invisible in the dashboard. When it is zero the script says so in
a sentence, because it is the one number that can quietly be zero while
everything else looks healthy.

It also prints the reminder that accounts here are *profile rows*: signup writes
one before the email is confirmed, so this should equal Supabase's
Authentication → Users. A lower number means signups are breaking halfway.

**Raw `pg`, not Prisma** — the generated client is TypeScript and a `.mjs`
cannot import it. `check-db.mjs` is the same shape for the same reason, and the
TLS handling is copied from it verbatim so both behave identically on a bad
network. Every statement is a SELECT; safe against production.

**How it was verified, which is worth recording**

The usual caveat on this work is "no database here, port 5432 is blocked". That
applies to *outbound* connections. **A local Postgres is a different thing**, and
one turned out to be installed:

1. `initdb` as the `postgres` user (it refuses to run as root) on port 55432.
2. `prisma migrate deploy` against it — so the tables came from
   `prisma/migrations`, not from my assumptions about their names. This is what
   makes the hand-written SQL trustworthy; it caught two wrong guesses
   immediately (`PodcastFollow` has no `id`, `List` has no `updatedAt`).
3. Seeded three accounts — one with activity and a review, one with a review, one
   that signed up a month ago and did nothing — plus ratings, follows, a list, a
   like and a comment.
4. Ran the script. **All thirteen numbers matched the seed exactly**, including
   "2 of 3 accounts have used the site".
5. Deleted the activity rows and re-ran to exercise the zero-activity branch.
6. Stopped the server and removed the data directory.

**Files touched**

| File | Change |
| --- | --- |
| `scripts/stats.mjs` | Added |
| `package.json` | Modified — `npm run stats` |

**Follow-ups**

- **A local Postgres is available in this container and nothing here knew it.**
  Every "could not be verified against a database" note in the entries above was
  true about Supabase and unnecessarily pessimistic about testing. Anything with
  non-trivial SQL — the rating summaries, the followed-episodes query, the
  trending-reviews ordering — could be checked this way: `initdb` as `postgres`,
  `prisma migrate deploy`, seed, assert. Worth doing for the rating averages in
  particular, since those are now on every show page and have only ever been
  checked as arithmetic.

### 2026-10-07 — Any username with a space was unreachable on every profile route

- **Branch:** `main`
- **Reported by:** Sasha — "I can't lookup new users", with a
  screenshot of `/user/Palm%20Beach%20Pete` showing *No user found with username
  "Palm%20Beach%20Pete"*.
- **Status:** Fixed.

**What was wrong**

Next hands a dynamic route segment over **exactly as it appears in the URL**,
percent-escapes included. All seven `/user/[username]` routes took that string
and passed it straight to `findUnique({ where: { username } })`, so a member
called "Palm Beach Pete" was looked up as `Palm%20Beach%20Pete` and matched
nothing. The error message printing the escapes is what gave it away.

**Nothing was wrong with the links.** Search builds `/user/<username>` correctly
from `UserSearchItem.username`, and the browser escapes the space on the way out,
as it has to. The missing half was undoing that on the way in.

This hit **every** profile route — profile, reviews, lists, diary, following,
ratings, next-listening — for any username containing a space, an accent, `&`,
`+`, or anything else that escapes. It was invisible until now only because
earlier accounts had single-word usernames.

**The fix, and its second half**

`lib/routeParams.ts`, applied at all 14 param sites:

- `usernameFromParam` decodes, and **survives malformed input**.
  `decodeURIComponent` throws `URIError` on a stray `%`, so `/user/%` would have
  turned a 404 into a 500; bad input passes through untouched and simply matches
  no user, which is the same honest answer without the crash. It also trims, to
  match how signup stores the name.
- `usernameToPath` re-encodes. **Needed because of the fix itself:** now that
  `username` is decoded, the ~24 places building `` `/user/${username}/...` ``
  would have emitted paths with raw spaces. Browsers paper over that; canonical
  tags and link previews do not.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/routeParams.ts` | Added — decode/encode, import-free so it is testable and client-safe |
| `src/app/user/[username]/*` (7 routes) | Modified — decode the param; encode when building paths |
| `src/app/user/[username]/ProfileSubHeader.tsx` | Modified — encodes its five links |
| `src/app/log/LogClient.tsx` | Modified — encodes its redirect |

**Follow-ups**

- **Signup does not validate username format** — only non-empty, trimmed and
  unique. That is why "Palm Beach Pete" is a username at all. Worth deciding
  separately whether new signups should be restricted to URL-safe handles;
  **doing it now would strand accounts that already exist**, so it needs a
  display-name/handle split rather than a validation rule. Not done.
- **Verified by running it, not by reasoning.** `routeParams.ts` imports nothing,
  so it was compiled and executed against 13 cases — the exact reported string,
  round-tripping, accents, `&`, `+`, malformed `%`, and trimming — all passing.
  `tsc`, `eslint` and a production build are clean. But the database is
  unreachable from this container, so **no profile page has actually been
  rendered for a user with a space in their name.** Worth one click on the live
  site.
- `/person/[slug]` and `/list/[id]` take params too. Ids are cuids and safe;
  slugs were not audited.

### 2026-10-06 — Make signup survive a launch: the app half of custom SMTP

- **Branch:** `main`
- **Requested by:** Sasha. He is gathering ~50 users before a
  Product Hunt launch and asked me to "set up the smtp side".
- **Status:** App side complete. **The SMTP switch itself is still not done** —
  it is dashboard work only Sasha can do. `docs/supabase-smtp.md` is the runbook.

**The problem this is about**

Supabase's built-in email sender is capped at a few messages an hour and is not
meant for production. The failure mode is what makes it dangerous: the account is
created, the email is never sent, the person is told to check their inbox, and
nothing arrives. They cannot sign up again because the address is taken. **Nobody
complains, because people who can't get in don't write to you** — so a push for
50 users would lose most of them and read as disinterest rather than a mail cap.

**What changed in the app**

1. **`/login` can resend the confirmation email.** Previously a dead end: the
   resend control existed only on the signup form, so anyone who closed that tab
   had an account they could never use. The login route now returns
   `code: "email-not-confirmed"` — a marker rather than prose, so the client
   isn't string-matching a message that may be reworded. Safe to disclose:
   reaching that branch means the password was correct. Styled with `.authNote`
   and `.linkButton`, which `/forgot-password` already uses for this exact
   shape. No new design.
2. **The two rate limits no longer share a message.** Supabase caps how many
   emails a *project* may send separately from how many times a *person* may
   try, and `authErrorMessage` answered "Too many attempts" to both. That is the
   error a launch actually produces, and it blames the person for something the
   server did — sending them away retrying instead of waiting for mail that is
   coming. The mail cap now says so, and says the account is fine.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/auth.ts` | Modified — email-send cap split from per-person attempts |
| `src/app/api/auth/login/route.ts` | Modified — returns `code: "email-not-confirmed"` |
| `src/app/login/LoginForm.tsx` | Modified — resend control on that case |
| `docs/supabase-smtp.md` | Added — the dashboard runbook |

**Follow-ups**

- **The actual SMTP switch is outstanding and is the point of all this.**
  Provider, domain verification with SPF/DKIM, Supabase SMTP settings, and
  raising the email rate limit — all in `docs/supabase-smtp.md`. Until it is
  done, the ceiling is a few signups an hour no matter what the app does.
- **Verified by build only.** `tsc`, `eslint` and a production build are clean,
  and the resend control and its `email-not-confirmed` marker are confirmed
  present in the shipped client bundle. But Supabase is not reachable from this
  container, so **neither new path has been triggered**: the resend control has
  never been rendered by a real failed login, and the new rate-limit wording has
  never been produced by a real Supabase error. Both are worth one manual pass —
  sign up, don't click the link, then try to log in.
- DKIM in particular is not optional for `podtracker.studio`: a new domain with
  unauthenticated mail goes to spam, and a `.studio` has no reputation to lean on.

### 2026-10-04 — Explore's Popular episodes row was empty while its full list worked

- **Branch:** `main`
- **Reported by:** Sasha — "the explore page isn't showing top
  episodes before you click on full list".
- **Status:** Fixed, **cause inferred rather than observed** — see below.

**The symptom, and why it points where it points**

`/explore`'s Popular episodes section rendered its heading and its "See full
list →" link over an empty grid, while `/explore/trending-episodes` behind that
link was fine. Both call the same function. The section is not conditional, so
an empty array renders exactly that: a header over nothing.

`getTrendingEpisodes` put the caller's `limit` straight into Apple's URL:

| Caller | Request |
| --- | --- |
| Explore row | `.../podcasts/top/**8**/podcast-episodes.json` |
| Full list | `.../podcasts/top/**100**/podcast-episodes.json` |

The number is the *only* difference between the broken call and the working one.
Apple serves these charts at set sizes; an unusual one comes back not-ok, which
this function turns into `[]`.

**The fix is to stop varying it.** Both pages now request the documented maximum
and slice locally, so the call that works is the call that runs. It costs
nothing — small response, cached an hour, and the two pages now share one cache
entry instead of each paying for their own.

Also: the section now renders only when it has episodes, matching every other
section on the site. A future chart failure shows nothing rather than a heading
over a blank space.

**What was NOT changed, deliberately**

`popularPodcasts.ts` has the identical `top/${fetchCount}` line. It was left
alone: Popular podcasts renders on the same page from `getPopularPodcasts(8)`,
so `top/8` demonstrably works for *that* endpoint, and the difference is
endpoint-specific. Changing working code on a hunch is what CLAUDE.md warns
against. **If the episodes row is still empty after this deploy, that assumption
is the first thing to revisit.**

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/trendingEpisodes.ts` | Modified — fixed chart size, slice locally |
| `src/app/explore/page.tsx` | Modified — section hidden when the row is empty |

**IT BROKE AGAIN, same day — and the recurrence is what identified the real
cause.** The `top/8` fix above is kept (both pages issuing the same request is
still right), but it was not the problem: **a deterministic bad URL cannot work,
then fail.** Intermittent means the fragile path, not the wrong path. Two
changes, and the second is the one that made it *stay* broken:

**1. The Explore row no longer resolves episode links.** It passed
`resolveEpisodeLinks: true`; the full list behind "See full list" has always
passed `false` and has never once broken. That is the *other* difference between
them, and it is the expensive one: resolving means parsing each show's RSS feed,
`fetchPodcastFeed`'s cache is **per server instance** so every Vercel instance
starts cold, and the feeds are too large for Next's fetch cache to hold them (it
refuses them outright, 2.5–7.2MB). So every cold render parsed up to twelve
multi-megabyte feeds under a 20s budget, inside a page that is also statically
regenerated. **Cost of the fix:** a thumbnail now links to `/episode/find`,
which resolves that one show on click, instead of straight to the episode. One
feed on demand beats twelve on every render, and the link reaches the same page.

**2. A failed chart fetch is no longer cached.** This is why it stayed broken
rather than flickering. `computeTrendingEpisodes` returned `[]` on failure and
`unstable_cache` dutifully stored that for an hour as though it were an answer —
and because `/explore` is statically regenerated, the empty row then outlived
the cause by an hour or more. It now **throws**, and an error is not cached, so
the next request retries. The exported wrapper catches it, which is what keeps a
failing chart from failing a build — the risk that stopped this being fixed
yesterday. The catch also logs the status and URL, because a row rendering
nothing and a chart containing nothing look identical otherwise.

**This failure path was executed, not just reasoned about.** Apple's domain is
blocked by this container's egress proxy, so the production build *is* the test:
it logged `chart unavailable … returned 403 for …/top/100/podcast-episodes.json`
twice, completed successfully, and `/explore` then served 200 with Top podcasts
present and the Popular episodes section correctly absent.

**Follow-ups**

- **`top/8` was never confirmed or refuted.** `rss.applemarketingtools.com` is
  blocked here (403 on CONNECT, curl and WebFetch both), so Apple's real
  response was never seen. Still worth ten seconds in a browser —
  `…/top/8/podcast-episodes.json` against `…/top/100/…` — purely to know.
  Nothing depends on the answer now.
- **If the row empties a third time, the remaining suspect is the chart fetch
  itself failing from Vercel** — a rate limit or a block, not our caching. The
  log line added here names the status and URL, so the Vercel logs will say so
  directly instead of leaving it to inference.
- `getPopularPodcasts` still renders its heading over an empty grid when its own
  chart fails, the way this row used to. It works today, so it was left alone,
  but it is the same shape.

### 2026-10-03 — Turn on real community data: ratings, and the home page feed

- **Branch:** `main`
- **Requested by:** Sasha. Reviews written, accounts made,
  shows followed, things rated — "take all of the activity on the site and start
  implementing it". His order: **(1)** average rating and distribution, **(2)**
  home page showing new uploads from followed shows, **(3)** his reviews in
  trending reviews on the home page. Explicitly **not** Explore's popular users.
- **Status:** All three built. **None of it has run against a database** — see
  Follow-ups first.

**The decision that shaped everything: `HAS_COMMUNITY_DATA` was not flipped.**

One global boolean cannot say "ratings on, Explore's popular users off", which
is exactly what was asked for. Flipping it would also have published the
invented `trendingUsers` and `popularLists` constants — the trap recorded in
CLAUDE.md the day before. So each section that went live **stopped consulting
the flag and now gates on its own data**: `ratings.total > 0`,
`reviews.length > 0`, `newEpisodes.length > 0`. Better regardless — a show with
two ratings shows two ratings instead of waiting on a site-wide switch, and a
section with nothing in it renders nothing rather than an empty frame. The flag
still covers what nobody asked for yet.

**1. Average rating and distribution** (`src/lib/ratingScale.ts`,
`src/lib/ratingSummary.ts`)

- Replaces the mock blocks: 3.6 over 1,083 invented ratings on the show page,
  3.8 over 591 on the episode page. Both gone.
- **The scale was already settled and is not reinvented.** `ratingTier.ts` and
  the landing page fix it: Highly Recommend 4, Recommend 3, Ok 2, Don't
  recommend 1, **Didn't finish excluded from the average**. It still appears in
  the bars, because "a lot of people bailed" is the signal this site exists to
  surface; it is not scored, because someone who stopped after five minutes has
  not judged the show, and scoring it zero would drag an average below the worst
  opinion anyone actually held. When *every* rating is Didn't finish the average
  is `null`, never `0.0`.
- Averages read `PodcastRating`/`EpisodeRating`, never `LogEntry.tier` — the
  separation the schema already documents, so one person's three relistens count
  once.
- The average is shown with the number of ratings beside it. "3.5" reads as a
  settled verdict and is currently two people.
- Episodes are matched by walking the show's stored `Episode` rows, because
  `Episode.externalId` is the feed GUID while the route carries a hash of it, so
  SQL cannot join them. That list is only episodes someone has acted on. **It
  deliberately does not parse the feed.**

**2 and 3. The home page feed** (`src/lib/followedEpisodes.ts`,
`src/lib/trendingReviews.ts`, `src/app/home/page.tsx`)

- The page was stripped to Popular podcasts on 2026-08-18. Two sections return:
  new episodes from followed shows, and reviews ranked by likes then recency.
- **No design was invented.** `home.module.css` still carried every class from
  the original feed — `.episodeGrid`, `.hoverCard`, `.reviewsGrid`,
  `.reviewCard`, `.ratingTag` — so this is the old markup rebuilt on real
  queries, not a new layout.
- Review cards use `MediaThumbCard` for the artwork and **do not print the show
  or episode name**, per CLAUDE.md. Hovering reveals it.
- "Trending" is likes first, recency as tie-break. With almost no likes yet that
  *is* a recency list, and it becomes popularity-ranked on its own. Said plainly
  rather than faked with a score.
- Popular podcasts stays, last, as the fallback for an account that follows
  nothing — which is every new account.

**Performance — the part most likely to bite**

Feeds are 2.5–7MB and parse single-threaded; this is what took `/explore` past
400s and failed a Vercel build. Three defences, copied from `getTrendingEpisodes`
because they are already proven here: `MAX_SHOWS = 12`, a **per-show** cache
(keyed on the show, not the viewer, so a show five people follow parses once an
hour rather than five times a render), and a **10s hard deadline** — whatever has
arrived renders, because a short feed beats a hung page.

**`/home` is now `export const dynamic = "force-dynamic"`.** It already rendered
dynamically in production via `cookies()`, but only because Supabase is
configured there; without those keys `getCurrentUser()` returns null before
touching a cookie, which is why it builds static here. A feed of *your* follows
should not rest on an environment variable — served static once, the first
visitor's feed goes to everyone.

**`ratingScale.ts` is deliberately import-free.** The tier constants moved out of
`userRatings.ts`, which imports `db` and therefore `pg`, so anything reaching in
for a label dragged the database driver toward the browser bundle — the bug that
broke the production build from `search.ts` and produced `searchItem.ts`.
`userRatings.ts` re-exports them, so no existing import changed. It also made the
arithmetic runnable without a database, which is the only reason any of this
could be checked at all.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/ratingScale.ts` | Added — tiers, scores, and the pure summarise function |
| `src/lib/ratingSummary.ts` | Added — the database half, for shows and episodes |
| `src/lib/followedEpisodes.ts` | Added — new uploads from followed shows, capped, cached per show, deadlined |
| `src/lib/trendingReviews.ts` | Added — reviews by likes then recency |
| `src/lib/userRatings.ts` | Modified — tier constants moved to `ratingScale`, re-exported |
| `src/app/podcast/[id]/page.tsx` | Modified — real average and bars; mock `community` deleted |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — same |
| `src/app/podcast/[id]/podcast.module.css`, `.../episode.module.css` | Modified — `.avgBasis` |
| `src/app/home/page.tsx` | Rewritten — two real sections, force-dynamic |
| `CLAUDE.md` | Modified — `/home` row, and `HAS_COMMUNITY_DATA` rewritten as retiring section by section |

**Amendment, 2026-10-04 — the average is a colour, not a number**

Sasha saw it live: "looks good, can you just remove the number rating? instead
just do the color". So `3.6` is gone and the average renders as its tier in that
tier's colour — "Recommend" in `--recommend`, and so on.

- **Thresholds were not reinvented.** `lib/ratingTier.ts` already existed for
  exactly this mapping (≥3.5 Highly Recommend, ≥2.5 Recommend, ≥1.5 Ok, else
  Don't recommend) and is now what the pages call. It never returns "Didn't
  finish", which is correct — that tier is excluded from the average it maps.
- The colours are the same five tokens the distribution bars underneath already
  use, so the headline and the bars can't disagree. Londrina Solid comes from
  the global `.rating-label` class, the standing rule for tier labels.
- `.scoreDisplay` was 28px and sized for three characters; it now holds "Highly
  Recommend", so it drops to 20px and wraps inside the cover-width column.
- **The count stayed.** "(2 ratings)" is how many people rated, not a rating, and
  it is what keeps a one-person verdict from reading as settled. Easy to drop if
  that was meant to go too.

Checked by running `tierFromScore` against every boundary (1.0, 1.4, 1.5, 2.4,
2.5, 3.4, 3.5, 4.0) and end-to-end from tier counts through the average to the
label shown. Still no database: how it *looks* is unverified.

**Follow-ups**

- **Nothing here has touched a database.** This container cannot reach port 5432
  (`npm run check:db`). What *was* verified: `tsc`, `eslint` and a production
  build clean; **16 executed cases** over the rating arithmetic — empty, single
  rating, mixed, all-bailed, rounding, bar order — all passing, by compiling the
  import-free `ratingScale.ts` and running it; `/home` confirmed `ƒ` not `○` in
  the build output; and `/`, `/explore`, `/home`, `/login`, `/about` all 200 with
  a clean server log. **Every query is unrun.** Worth checking first: a show
  Sasha rated shows the right average and bars; the home feed lists episodes from
  shows he follows and nothing else; his reviews appear under Trending reviews.
- **The home feed's speed is unknown.** The caps and the deadline are sized from
  `getTrendingEpisodes`' numbers, not measured here. If `/home` feels slow on the
  first load after a deploy, it is the feed parse and the per-show cache is cold;
  the second load is the one to judge.
- **`MediaThumbCard` still gates its hover rating on `HAS_COMMUNITY_DATA`**, so a
  show page now prints a real average while the hover popup over the same artwork
  shows none. Inconsistent, and converting it needs an average per card at each
  call site — a real piece of work, not a flag change. Left alone.
- **Still unbuilt on the home page:** Recent activity from friends, New lists,
  Popular lists.
- **Explore untouched**, as asked.

### 2026-10-03 — Delete a review

- **Branch:** `main`
- **Requested by:** Sasha — "quickly add a delete feature for
  reviews".
- **Status:** Complete, but **not verified against a database** — see Follow-ups
  before trusting it.

**What changed**

- **`DELETE /api/log`**, taking a `logEntryId`. Requires a session, checks the
  row's own `userId` rather than anything the client sent, 403s otherwise, and
  treats an already-deleted entry as success — the `/api/lists/items` pattern,
  so a double click or a stale tab isn't an error.
- **`DeleteReviewButton`**, rendered on `/review/[id]` for the author only.
  Confirms first, then redirects to the author's reviews tab.
- Styles appended to `review.module.css`.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/api/log/route.ts` | Modified — added the `DELETE` handler |
| `src/components/DeleteReviewButton.tsx` | Added |
| `src/app/review/[id]/page.tsx` | Modified — renders the button when `viewer.id === entry.userId` |
| `src/app/review/[id]/review.module.css` | Modified — `.ownerActions` |

**Why**

**A review is a `LogEntry` carrying `reviewText`** — there is no `Review` table —
so "delete a review" had to mean one of two different things, and the choice is
the whole design of this feature:

1. **Delete the row.** The listen leaves the diary too, and comments and likes
   go with it through `onDelete: Cascade`.
2. **Clear `reviewText`.** The diary entry survives with its date and tier.

**Chose (1).** Clearing the text is an edit, not a delete, and it strands the
row: `/review/[id]` calls `notFound()` when `reviewText` is null, so the entry
would live on with no page and no way to reach it. The risk of (1) is that it
destroys more than the person meant to, which is why the confirm names the diary
entry, the comments and the likes instead of asking "are you sure".

**Ratings are deliberately not deleted.** `PodcastRating`/`EpisodeRating` is the
author's current opinion and is separate from the diary by design. Deleting one
of three relistens must not wipe a rating that describes all of them, and
ratings are changed through `/api/rate`.

**Not optimistic**, unlike Like and Follow. Those are cheap to get wrong for a
moment; a delete that only *appears* to have worked is a lie with nothing left
to click.

**Follow-ups**

- **Verify it on the live site before relying on it.** This container blocks
  outbound 5432 (`npm run check:db` confirms), so nothing touching the database
  could be exercised here. What *was* checked: `tsc`, `eslint` and a production
  build are clean, and `DELETE /api/log` returns 401 when logged out, so the
  route is wired and the auth gate fires. **The ownership check, the cascade and
  the deletion itself have never actually run.** The test is: write a review,
  open it, delete it, then confirm it is gone from `/review/[id]`, from the
  profile reviews tab and from the diary, and that the show's rating survives.
- **No delete control in the profile reviews list** — only on a review's own
  page. Each row there is a single `<Link>` wrapping the whole card, so putting
  a button inside means nested interactive elements; worth doing, but it is a
  change to that row's markup rather than a drop-in.
- **No Figma frame covers this control**, so its placement and styling are a
  guess within existing tokens: muted serif text under the review body, hovering
  to `--dont`. Flagged to Sasha the same day. Deliberately quiet rather than a
  red button, because inventing a prominent component was the bigger risk.
- **No edit.** Fixing a typo still means deleting and rewriting, which now also
  costs the review's likes and comments.

### 2026-10-02 — Correct three stale facts in CLAUDE.md, and document `HAS_COMMUNITY_DATA`

- **Branch:** `main`
- **Requested by:** Sasha, after I told him Explore was
  hardcoded and he corrected me: "explore is real the site is live". He was
  right. I had quoted CLAUDE.md's build-status table instead of reading the code.
- **Status:** Complete. Documentation only — **no behaviour changed, and
  `HAS_COMMUNITY_DATA` was not flipped.**

**What changed**

Every correction below was checked against the source first, not reasoned from
the old text:

- **`/explore` is real.** Top podcasts and Popular episodes come from
  `getPopularPodcasts` and `getTrendingEpisodes`, both live off Apple's charts,
  revalidated hourly. The hardcoded `trendingUsers` / `popularLists` /
  `curatedLists` constants are real but sit inside `{HAS_COMMUNITY_DATA && …}`,
  which is `false`, so no visitor has ever seen them. The table said "Built,
  hardcoded data", which reads as the whole page being fake.
- **The popularity source is Apple, not iTunes Search, and Spotify is dead.**
  `popularPodcasts.ts` hits `rss.applemarketingtools.com` and needs no API key.
  "Next steps" still promised Spotify charts pending credentials; those never
  arrived and Apple's charts made them unnecessary.
- **Auth is Supabase, not bcrypt.** The table still described the `/login` and
  `/signup` stack that was replaced on 2026-09-07.
- **`HAS_COMMUNITY_DATA` was not mentioned anywhere in CLAUDE.md** despite
  gating sections across Explore, podcast pages, episode pages, profiles and
  `MediaThumbCard`. Added a section on what it hides, that flipping it is
  Sasha's call, that rating and review controls must never be gated on it, and
  the trap below.

**Files touched**

| File | Change |
| --- | --- |
| `CLAUDE.md` | Modified — build-status intro and three table rows corrected, Spotify next-step replaced, `HAS_COMMUNITY_DATA` section added |

**Why**

CLAUDE.md is the first thing every session reads, so a stale line there is worse
than no line — it gets repeated with confidence. This one already cost
something: I used it to advise Sasha to delay posting in Discord communities
until "Explore is real", which would have held up his launch for a problem that
did not exist.

**The trap worth knowing:** the gated Explore blocks still contain invented
people and shows with `href="#"`. Flipping `HAS_COMMUNITY_DATA` to see how a
page looks would publish fake users with fake follower counts. Each "turn this
page on" request is really a request to put real queries behind that section
first. Recorded in CLAUDE.md so the next session doesn't learn it the hard way.

**Follow-ups**

- **Sasha drives the page-by-page switch-on** (his words, 2026-10-02): he'll
  write reviews, get others doing the same, and ask when a section has enough
  behind it. Don't pre-empt it.
- Two rows in that table were **not** verified this session and may be stale
  too: `/home` ("Feed content is mock") and `/user/[username]` (the `sasha` demo
  branch). Both are plausible but unchecked — read the code before quoting them.

### 2026-09-30 — A dead-link message on /login, shipped and then reverted same day

- **Branch:** `main`
- **Requested by:** Sasha — "make an expired-link screen that
  says 'Sorry something went wrong.. we are working to fix it' and use the same
  font and background colors that is on our site".
- **Status:** **Reverted.** Shipped in `75099e0`, removed in the commit that
  carries this entry. `/login` is byte-for-byte back to its `93d8fd2` state.

**What was built, and what is left of it**

`/login` read the `?error=` parameter that `/auth/callback` has always sent, and
showed the requested sentence above the form in a `.notice` box — `--accent-blue`,
5px radius, `.authWrap`'s PT Serif Caption. It was verified on a production
build against both callback error values, an unknown value, and a plain
`/login`, and all four behaved correctly.

**Nothing of it remains.** `login/page.tsx`, `login/LoginForm.tsx` and the
`.notice` class in `auth.module.css` were all restored from `93d8fd2`.

**Why it was reverted**

Sasha watched someone sign up, and the message appeared on a flow that **worked**
— the account was fine and they logged straight in, but the site told them
something had gone wrong. A false alarm on a successful signup is worse than the
silence it was meant to fix, so it came out the same day.

The message only ever rendered when `?error=` was present, and nothing but
`/auth/callback` sets that parameter (checked: there is no middleware, and every
other `redirect("/login")` in `src/` is bare). So the code exchange really did
fail — **the link was dead by the time the human clicked it, while the account
came out confirmed anyway.** Both known causes fit: the person clicked the link
twice, or something opened it before them. Supabase's links are one-time, and
mail scanners and inbox prefetchers follow links in email — which consumes the
code and confirms the account, so the human gets the error and a working login.
Not chased further; Sasha asked for the message gone, not for a diagnosis.

**Lesson worth keeping:** the wording was flagged as inaccurate *before* it
shipped ("we are working to fix it" describes a site fault, and an expired
one-time link is not one) and shipped anyway because it was what was asked for.
The flag was right, and the real-world failure was the predicted one. Next time
this shape of disagreement comes up, ship the accurate sentence and offer the
requested one, rather than the reverse.

**Files touched (this revert)**

| File | Change |
| --- | --- |
| `src/app/login/page.tsx` | Restored — no longer reads `searchParams` |
| `src/app/login/LoginForm.tsx` | Restored — `notice` prop gone |
| `src/app/signup/auth.module.css` | Restored — `.notice` removed |

**Follow-ups**

- **A dead confirmation link is silent again.** That is the pre-existing
  behaviour and nobody has complained about it, but it is a real gap: the link
  does nothing visible and the person is left on a login form with no
  explanation. If it is ever worth filling, the message has to distinguish a
  link that was already used (log in — you are fine) from one that truly
  expired (request a new email), because saying the wrong one is what just
  failed.
- **Confirmation links may be getting consumed before the recipient clicks
  them.** Unconfirmed, but it is the likeliest reading of what was seen. If
  signups start reporting dead links, that is the first thing to test — and
  Supabase's `token_hash` / `verifyOtp` flow is the usual fix, since it does not
  burn on a prefetch the way the PKCE `code` exchange does.

### 2026-09-30 — Every confirmation email pointed at localhost (a Supabase setting, not code)

- **Branch:** none — **nothing in this repository changed.**
- **Reported and fixed by:** Sasha, in the Supabase dashboard.
- **Status:** Fixed and confirmed. A fresh signup on the live site produced a
  working link that signed the account in.

**Recorded here even though no code changed**, because the cause is invisible
from the codebase. Anyone debugging this by reading `signup/route.ts` and
`auth/callback/route.ts` will find both correct and lose an afternoon.

**The symptom**

New accounts received a confirmation email whose link was dead. Signing in
manually afterwards worked, so the account itself was fine — only the link was
useless.

**The cause**

Supabase has its own **Site URL**, and it still held the `http://localhost:3000`
default from when the project was created. Its **Redirect URLs** allow-list
contained only `https://podtracker-six.vercel.app/**` — not the domain people
actually use.

So `signUp` correctly sent `emailRedirectTo: https://www.podtracker.studio/auth/callback?next=/home`,
Supabase found no matching entry in the allow-list, **discarded it, and fell back
to Site URL**. Every email therefore linked to the recipient's own machine.

The app was right throughout. `siteOrigin()` builds the production URL properly
from Vercel's forwarded headers.

**The fix — Authentication → URL Configuration**

- **Site URL**: `http://localhost:3000` → `https://www.podtracker.studio`
- **Redirect URLs**: added `https://www.podtracker.studio/**`

The `/**` wildcard is required; without it the `?next=` query is enough to miss
the match and fall back to Site URL again. The `vercel.app` entry was kept for
preview deployments.

Changing an org member's role from read-only to Owner was needed first — the
Site URL field renders disabled rather than erroring, which reads as a broken
page rather than a permission.

**Applies immediately.** No deploy: it changes what Supabase puts in the next
email. Links already sent stay broken.

**Related gap, still open**

`/auth/callback` redirects failures to `/login?error=link-expired`, and
**`/login` ignores that parameter entirely** — it just renders the form. So an
expired or already-used link drops someone on a login page with no explanation,
which is indistinguishable from the link doing nothing. Expired links are
permanent, not an edge case. Sasha is designing the screen for it.

---

### 2026-09-28 — Favorites on someone else's profile showed your own shows

- **Branch:** `main`
- **Reported by:** Sasha — opened another member's profile,
  pressed Favorites, and saw the podcasts *he* follows under their name.
- **Status:** Fixed. Verified for a visitor; the signed-in owner's view could
  not be exercised here — see below.

**The bug**

The profile sub-nav linked Favorites at **`/following`** — a fixed URL with no
username in it — and that page reads `getCurrentUser()`. So it always showed the
viewer's follows, whoever's profile you were on. Every neighbouring tab
(`reviews`, `lists`, `diary`) is scoped by the username in its own URL; Favorites
was the one exception.

`CLAUDE.md` recorded this as deliberate: the old `/user/[username]/favorites`
page was deleted because "Favorites and Following are the same feature — one
destination". That was true while a profile was only ever your own. Search finds
members now, so other people's profiles are reachable and the page has to know
whose it is. Raised with Sasha, who asked for the user-scoped page back.

**What changed**

- **`src/app/user/[username]/following/page.tsx`** — new, modelled on the
  reviews tab. Lists the shows *that member* follows, reusing `FollowingGrid`.
  The "Add Favorites" picker renders only on your own profile, and the chart
  that fills it is only fetched when it can be used, so a visitor never pays for
  a request they cannot act on.
- **`ProfileSubHeader`** and the profile page's own inline `ProfileSubnav` —
  there were **two** copies of this tab strip with the same two bugs. Both now
  take `isOwnProfile`.
- **Wording**, as asked: a profile that is not yours reads **Favorites ·
  Reviews · Lists**, with no "Your". Your own keeps "Your Reviews" and "Your
  lists".
- The empty state names the person on someone else's profile rather than saying
  "No Favorites...", which reads as an instruction to the wrong reader.

`/following` is untouched and still the signed-in member's own page, reached
from the main nav.

**Verified**

`tsc` clean, `eslint` clean, build compiles with the new route. Against two
seeded accounts following different shows:

| Check | Result |
| --- | --- |
| `/user/sashaknysh/following` | Joe Rogan Experience, Up First — his |
| `/user/podfan/following` | Crime Junkie — hers |
| "Add Favorites" on a profile that isn't yours | absent |
| Sub-nav links | all `/user/<name>/…`; no bare `/following` left |
| Labels as a visitor | Favorites · Reviews · Lists |

**Not verified**

The signed-in owner's view — "Your Reviews", "Your lists", and the Add Favorites
picker — was not exercised. `getCurrentUser()` returns null in this container
because it has no Supabase keys, so every request here is a signed-out visitor.
The branch is a single `isOwnProfile` boolean and the visitor half is proven,
but nobody has watched the owner half render.

---

### 2026-09-26 — The profile page died on the live site while every other page worked

- **Branch:** `main`
- **Reported by:** Sasha — signed in on a second device, used
  the live site, and the profile page returned a server error after having
  worked. Every other page was fine, and it still works on his own machine.
- **Status:** A likely cause is fixed. **Not confirmed against production** —
  see "What would actually settle it".

**Two separate findings. The first explains why nobody caught this.**

`/user/sasha` renders from `DEMO_USERNAME` constants and **never touches the
database**. Reproduced here with Postgres stopped:

| Page | DB up | DB down |
| --- | --- | --- |
| `/user/sasha` (demo) | 200 | **200** |
| `/user/<real account>` | 200 | **500** |

So Sasha's own profile cannot show this class of bug, and "it works for me" is
expected rather than reassuring. Every real account takes the other path.

Worth knowing more generally: **the profile page is the only page that needs the
database.** With Postgres stopped, `/`, `/explore`, `/login`, `/signup`,
`/about` and `/donate` all returned 200. That is exactly the reported shape —
one page broken, everything else fine — so a database problem will always look
like "the profile page is broken".

**The likely cause**

`pg` defaults `max` to **10 connections per pool**, and `db.ts` did not set it.
Every warm serverless instance on Vercel holds its own pool, so a few instances
can hold thirty or more session-mode connections between them and exhaust
Supabase's pooler. Once exhausted, new connections fail and Prisma reports
`Can't reach database server` — which surfaces as a 500 on the one page that
reads the database.

That matches "worked, then stopped": fine on one warm instance, failing once
traffic spreads across several.

**The fix**

`max: 3` and `idleTimeoutMillis: 10_000` on the adapter. Three rather than one
because the profile page issues seven queries in a `Promise.all`; a pool of one
would serialise them for no benefit. `/api/health/db` already used `max: 1` for
its single probe.

**Verified here**

`tsc` clean, `eslint` clean, build compiles. Ten concurrent profile loads all
returned 200, and `pg_stat_activity` showed **4** connections — three from the
pool, one from the psql session running the check. The cap holds.

**What would actually settle it**

This container cannot reproduce Supabase pooler exhaustion, so the fix is
reasoning plus a local connection-count check, not proof.

Open **`/api/health/db` on the live site** and read the `database.pooled` field.
If it is `false`, the `DATABASE_URL` in Vercel is the **direct** connection
string rather than the pooler — which `db.ts` already warns runs out of
connections under any real traffic, and would be the whole answer on its own.
Vercel's function logs for the failing request would also name the error.

**Follow-up the same day: the page now survives a blip**

`src/lib/dbRetry.ts` — `withDbRetry` retries work that failed *before reaching*
the database: two attempts, 150ms then 400ms. Applied to the profile page.

Only connection failures qualify. A query that reached Postgres and came back
wrong will come back wrong again, so retrying it would waste the reader's time
and hide the bug. `Can't reach database server`, `DatabaseNotReachable`,
`ECONNRESET` and friends mean no connection was available — which is what pool
exhaustion looks like, and the case where a moment later usually works.

**The mistake worth recording.** The first attempt wrapped the seven-query
`Promise.all` and nothing else — and changed nothing, because the page's *first*
touch of the database is the `db.user.findUnique` lookup above it. With Postgres
stopped the page still failed in 47ms with zero retries logged. Unit tests on
the helper passed the whole time; only running the real page against a stopped
database showed it. **Protect the first query, not the biggest one.**

| Check | Result |
| --- | --- |
| Recovers after two transient failures | PASS (3 attempts) |
| Gives up rather than looping | PASS (3 attempts, then throws) |
| Real query error not retried | PASS (1 attempt) |
| DB stopped, real page | 2 retries logged, then an honest 500 at 0.83s |
| DB healthy | 200 in 0.03-0.14s, no retries, no added latency |
| `/user/sasha` (demo) | unaffected |

**Still open**

- A failed profile is still a bare 500 rather than `DB_UNREACHABLE_MESSAGE`,
  which is wired only into signup. Offered twice; not asked for.
- Recovery *in production* is inferred from the helper's unit test plus retries
  firing against a real outage — no live blip has been observed being survived.
- Nothing else that reads the database has this protection. The profile page was
  done because it is the only page a reader can reach that needs the database.

---

### 2026-09-26 — Search finds people, not just shows and episodes

- **Branch:** `main`
- **Requested by:** Sasha — "the search bar needs to show users too".
- **Status:** Complete and verified against seeded local accounts.

**What changed**

- `src/lib/searchItem.ts` — **new.** The result types and the three display
  helpers, with no database or network imports. See the bundling note below;
  this split is load-bearing, not tidying.
- `src/lib/search.ts` — keeps the iTunes fetching, gains `searchUsers` reading
  `User` from Postgres, and re-exports the pure surface for server callers.
- `src/app/api/search/route.ts` — `?users=1` opts in.
- `src/components/useSearchResults.ts`, `SearchBox.tsx` — nav dropdown asks for
  users, renders their avatars round, and carries the four-way filter.
- `SearchScope` gained `"users"`. The add bars list their three options in their
  own `SCOPES` array, so widening the type did not widen their control.
- `src/app/search/page.tsx` — a **Users** section, separate from the catalogue
  results.
- `search.module.css`, `globals.css` — circular avatar variants.

**What was asked for, and where it ended up**

The request was a fourth tab next to "All media / Shows only / Episodes only".
That control belongs to `AddPodcastsBar` — `/log`, next-listening, list pages —
all flows that **add the picked thing to a collection**. A member cannot be
logged as an episode or added to a list, so a Users tab there would hand those
pickers results that break on click. Raised rather than built.

The first pass then shipped users with no filter at all, which was not what was
asked for either. Sasha came back: he wanted the same three-way control the log
page has, on the nav search, with Users as a fourth. That is what is there now —
**All / Shows only / Episodes only / Users** in the nav dropdown, reusing the add
bars' markup and styling so the two searches on the site behave alike.

"All" rather than "All media": the nav version also returns people, and calling
a person media would be wrong. The add bars keep their own wording, untouched.

**Users are opt-in, deliberately not a `SearchScope` value**

The add bars pass scope `"all"`. Folding users into `"all"` would have put people
in front of exactly the pickers that cannot accept them. `includeUsers` defaults
to **false**, so a forgotten flag fails by not showing users rather than by
corrupting an add.

**The bug this turned up, worth remembering**

Adding `import { db }` to `search.ts` **broke the production build**. Client
components import the display helpers from that module, so Turbopack followed
the chain `SearchBox → search.ts → db.ts → @prisma/adapter-pg → pg` and tried to
bundle a Postgres driver for the browser, which reaches for `dns` and `fs`:

> Module not found: Can't resolve 'dns'

`tsc` and `eslint` both passed first. Only `npm run build` caught it.

**The rule: a module a client component imports from must never reach the
database.** Hence `searchItem.ts`. If something pure is ever needed from
`search.ts` again, it goes in `searchItem.ts` instead.

**Verified**

`tsc` clean, `eslint` clean, production build compiles. Against three seeded
accounts on a local Postgres:

| Check | Result |
| --- | --- |
| `/api/search?q=sasha&users=1` | both matching members returned |
| `/api/search?q=sasha` (no flag — what the add bars send) | `[]`, no members |
| Handle vs display-name ranking | `@sashaknysh` above "Sasha Fan" |
| `/search?q=sasha` | "Users" section, links to `/user/[username]` |
| Nav dropdown, "phil" | Phillip N → `/user/phillipn`, avatar round |
| Nav filter renders | All / Shows only / Episodes only / Users, "All" active |
| Switching to **Users** | people only |
| Switching to **Shows only** | no people, "No matches." rather than a blank panel |
| `?scope=shows&users=1` | `[]` — a filter cannot be talked into returning people |
| JS errors | none |

**Not verified**

Media and member results have never been seen *together*: this container cannot
reach iTunes, so every catalogue result was empty. The ordering — members after
shows and episodes — is therefore untested against real mixed results, and a
member only topped the page here because nothing else matched.

### 2026-09-26 — Email confirmation: the back end was ready, the front end ignored it

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "verify a user's email once they
  create an account so people can't just use fake emails to spam accounts".
- **Status:** Code complete. **Confirmation is still switched OFF in the
  Supabase dashboard** — that toggle is the thing that actually turns this on
  and only Phillip can flip it.

**What already existed**

The signup route has computed `needsEmailConfirmation` since the Supabase
switchover, and `/auth/callback` already exchanges an emailed code for a
session. Supabase does the verifying; nothing here needed inventing.

**What was broken**

`SignupForm` ignored `needsEmailConfirmation` and ran `router.push("/home")`
regardless. With confirmation on, Supabase withholds the session until the link
is clicked — so signing up would have dropped people on `/home`, bounced them
straight back to `/login`, and explained nothing. Turning the toggle on without
this change would have looked like a broken site.

**What changed**

- **`emailRedirectTo` on `signUp`**, pointing at `/auth/callback?next=/home`.
  Without it Supabase uses the project's Site URL — `/` — which cannot complete
  a signup, because turning the code into a session needs cookie writes that
  only a Route Handler can do. The link would appear to work and leave the
  person signed out. Built from `siteOrigin(request)`, so it does not emit
  `http://` from behind Vercel's TLS termination.
- **A "Check your email" screen**, naming the address, saying why the account is
  locked, and pointing at the spam folder.
- **`POST /api/auth/resend-confirmation`**, plus a button. Without a resend, a
  confirmation email that lands in spam or expires leaves the account
  permanently unusable — the address is taken, so signing up again fails too,
  and the only way out is an administrator deleting the account. The response is
  identical whether or not the address is registered, so it cannot be used to
  test who has an account here. Rate-limited on IP **and** address, so it cannot
  be turned into a way to mail-bomb someone.

**A real bug the testing found**

Writing the profile row was outside any specific error handling, so a **P2002
unique-constraint violation was reported as "We couldn't reach our database"** —
telling someone the site is down when their username had just been taken. It is
reachable: two signups claiming one username can both pass the availability
check before either writes, and a repeat signup on an unconfirmed account
collides on the primary key. Now returns 409 with the right message; anything
that is not P2002 still throws.

Found because a test fixture returned a fixed user id and the second signup
collided — the kind of thing reading the code would not have surfaced.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/api/auth/signup/route.ts` | Modified — `emailRedirectTo`, echo the email back, handle P2002 |
| `src/app/signup/SignupForm.tsx` | Modified — confirmation screen and resend |
| `src/app/api/auth/resend-confirmation/route.ts` | Added |

**Verification — driven in a real browser**

Ran the app against a local Postgres and a stand-in Supabase that withholds the
session exactly as the real one does with confirmation on. Chromium via
Playwright:

- stays on `/signup` rather than bouncing to `/home` ✓
- heading reads "Check your email", names the address ✓
- resend button goes "Send it again" → "Sent — check your inbox", disabled ✓
- duplicate username returns **409**, not 503 ✓
- resend returns `{ok:true}` identically for registered and unregistered ✓
- the redirect sent to Supabase is
  `redirect_to=.../auth/callback?next=/home` ✓

Screenshotted and read back: renders in the existing auth styles, no new design.
`tsc`, `lint` and `build` clean.

**Not done, and it is the part that matters**

1. **Supabase > Authentication > Sign In / Providers > Email > Confirm email:
   turn ON.** Until then signup still returns a session immediately and none of
   the above is reached.
2. **Connect real SMTP** (Project Settings > Auth > SMTP). Supabase's built-in
   mailer sends a few messages an hour and is explicitly for testing — with it,
   most confirmation emails silently never arrive.
3. Not attempted: blocking disposable-email domains. Confirmation already stops
   addresses the signer-up does not control, which is what was asked for.
   Domain blocklists need maintaining and reject real people using privacy
   forwarders, so that is a policy call rather than an obvious win.

---

### 2026-09-24 — Supabase switchover completed; comma dropped from the home greeting

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio
- **Status:** Complete. **The live site is on Supabase and healthy.**

**The switchover landed**

`/api/health/db` on production, after months of this being the open item:

```json
{"env":{"DATABASE_URL":true,"NEXT_PUBLIC_SUPABASE_URL":true,
        "NEXT_PUBLIC_SUPABASE_ANON_KEY":true,"NEXT_PUBLIC_SITE_URL":true,
        "supabaseConsideredConfigured":true},
 "database":{"provider":"supabase","port":"5432","pooled":true},
 "connection":{"ok":true,"ms":175,"tables":19,"hasUserTable":true},
 "verdict":"Database reachable and the schema is present."}
```

All four read `false` an hour earlier. Neon is no longer in use.

**What the Vercel variable bug actually was**

Not quite what was recorded on 2026-09-15. `vercel env ls` now shows
`DATABASE_URL` as type **Secret** and working fine, while the three
`NEXT_PUBLIC_` ones re-added through the CLI came out as type **Config**.

So Secret is not broken in general — Secret values reach the *runtime* but not
the *build*, and `NEXT_PUBLIC_` values must be readable at build time because
they are compiled into the client bundle. That is why the symptoms split the way
they did: the database failed at runtime for its own reasons while auth failed
because the keys never made it into the build. Two faults that looked like one.

**The greeting**

`/home` said "Good to see you, Phillip!" — comma removed at Sasha's request,
via Phillip. One character, in `src/app/home/page.tsx`.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/home/page.tsx` | Modified — dropped the comma from the greeting |

**Verification**

`npx tsc --noEmit` clean · `npm run lint` clean. The greeting change is not
visually verified — the sandbox cannot open the live site.

**Outstanding, and none of it is code**

- **Reset the database password.** Two of them went through the chat transcript
  during diagnosis. Needs updating in `.env`, in Vercel, then a redeploy.
- **Delete the leftover users** in Supabase > Authentication > Users. Their
  credentials exist in Supabase but their profile rows were in Neon; against the
  new database they sign in successfully and the app treats them as strangers,
  with no way to re-register because the email is taken.
- **Keep the Neon project alive** for a few days before deleting it.
- **Untested on the live site:** creating an account, logging a podcast (the
  transaction path, which was the main risk of moving to a pooler), and leaving
  a review.

---

### 2026-09-24 — The pooler hostname cannot be derived, and guessing it costs days

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — repeated
  `password authentication failed` against a connection string that was
  provably correct in every inspectable way.
- **Status:** Tooling added. The switchover still has not completed.

**The mistake, which was mine**

Phillip could not find the connection string in Supabase's dashboard, so I
**constructed** one from his region: `aws-0-us-east-2.pooler.supabase.com`.

The shard number in that hostname — `aws-0-` versus `aws-1-` — is not
derivable from the region. Both hostnames resolve, because they are shared
endpoints, so `nslookup` cannot tell you which is yours. Connect to the wrong
one and Supavisor does not recognise the tenant, and **reports that exactly like
a bad password**.

So the error said "password authentication failed", and we reset the database
password **three times** chasing it. A shape inspection of the `.env` finally
ruled out every local cause — straight quotes, no hidden characters, correct
username, 21 alphanumeric password characters — which left only the part I had
invented.

**What changed**

`scripts/env-from-clipboard.mjs` (`npm run env:from-clipboard`). Supabase's
**Connect > ORM** tab has a copy button; this reads that block from stdin and
writes `.env` from it, so the hostname is never retyped or inferred.

It also handles two traps in that panel:

- **The labels are crossed over.** Supabase calls the *transaction* pooler
  `DATABASE_URL` and the *session* pooler `DIRECT_URL`, matching Prisma's own
  documented setup. This app needs **session** mode for `DATABASE_URL` —
  transaction mode breaks the interactive transactions in `/api/log` — so the
  script deliberately maps `DIRECT_URL` onto `DATABASE_URL` and rejects
  anything on port 6543.
- **The panel ships a `[YOUR-PASSWORD]` placeholder**, not the real password.
  Rather than asking someone to retype a secret, it carries the password across
  from the existing `.env` — the hostname was the unknown, not the password.

`?sslmode=no-verify` is appended automatically, which the live run confirmed is
required: Supabase's pooler certificate does not validate against the system
trust store.

**Files touched**

| File | Change |
| --- | --- |
| `scripts/env-from-clipboard.mjs` | Added |
| `package.json` | Modified — `env:from-clipboard` |

**Verification**

Fed blocks shaped like Supabase's real output. Confirmed it reads `aws-1` when
given `aws-1` rather than assuming anything; picks `DIRECT_URL` over
`DATABASE_URL`; rejects port 6543; appends `sslmode=no-verify`; carries the
existing password when the clipboard holds a placeholder; backs up `.env` and
preserves the Supabase keys. `npm run lint` clean.

**What this cost, worth recording**

Three password resets, two of those passwords ending up in chat, and several
evenings — all because a hostname was reconstructed from fragments instead of
copied. The diagnostics built along the way were each correct and each pointed
at the wrong layer, because the failure genuinely presented as an
authentication problem. **When a value can be copied from its source, copy it;
do not derive it.**

---

### 2026-09-24 — pg does not enable TLS, and Supabase requires it

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "go through the code, update
  what you need and lets fix it", before another attempt at the switchover.
- **Status:** Two fixes landed. The switchover was attempted and failed again —
  on the direct endpoint, not on anything fixed here. Still not done.

**The landmine**

**`pg` does not negotiate TLS unless told to, and Supabase refuses connections
without it.** Neon's driver did this on its own, so it never came up; the plain
Postgres driver that replaced it on 2026-09-11 does not. And the connection
strings Supabase hands out in the dashboard carry **no `sslmode`**, so pasting
one verbatim produces a connection that is simply rejected.

The rejection does not mention TLS. Postgres reports it as
`no pg_hba.conf entry for host ...`, which reads as a permissions or
credentials problem. Given this project has already lost two evenings to a
`P1000` that was not about the password either, that was worth finding before
the next attempt rather than during it.

**What changed**

`sslConfig()` in `src/lib/db.ts`, mirrored into `check-db.mjs`,
`setup-supabase.mjs` and `/api/health/db` so all four agree on what the app
would actually do. It enables TLS unless:

- the string already sets `sslmode` — the author has an opinion and it wins
- the host is local, where there is nothing to negotiate

**Verification stays on.** Encryption without verification stops passive
eavesdropping but not an active machine-in-the-middle, and quietly opting out of
that on a connection carrying every user record is not a default to choose on
someone's behalf. Where a certificate does not validate, the fix is
`?sslmode=no-verify` — visible in the connection string, and theirs to decide.
`check-db` now recognises TLS failures and says exactly that.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/db.ts` | Modified — `sslConfig()`, passed to the adapter |
| `scripts/check-db.mjs` | Modified — same rule; classify TLS failures |
| `scripts/setup-supabase.mjs` | Modified — same rule on the pooler test |
| `src/app/api/health/db/route.ts` | Modified — same rule |

**Verification — against a Postgres configured like Supabase**

Stood up Postgres 16 on 5433 with a self-signed certificate and `hostssl` in
`pg_hba.conf`, so it *requires* TLS exactly as Supabase does, reached through a
`*.pooler.supabase.com` hostname mapped in `/etc/hosts`:

| Configuration | Result |
| --- | --- |
| Before the fix (no TLS) | `no pg_hba.conf entry` — rejected, TLS never mentioned |
| After the fix, verification on | `self-signed certificate` — connects, names the real cause |
| After the fix, `?sslmode=no-verify` | **connected** |

So the fix is what makes a connection possible at all, and the documented escape
hatch works.

`npm run lint` clean · `npx tsc --noEmit` clean · `npm run build` compiles 42
pages.

**Then the switchover was attempted, and failed on something else again**

The run used the **direct** string and got `P1001: Can't reach database server`
— a different failure from the earlier `P1000`. Nothing answered at all, which
is the IPv6 case: `db.<ref>.supabase.co` is IPv6-only unless a project buys the
paid IPv4 add-on, and that Mac's network does not route IPv6.

The script invited this. Step 1 offered "DIRECT or SESSION POOLER", presenting
as an even choice one option that fails on most consumer networks. It now asks
for the **session pooler** outright — the same string step 3 wants — and the
failure guidance names `P1001` alongside `P1000`. Committed as `f69b2be`.

Three distinct faults have now been ruled out on the way to this switchover, all
of which presented as vague credential problems: the username/host mismatch
(`P1000`), the IPv6-only direct endpoint (`P1001`), and the TLS default above.

**The password was pasted into chat** during this exchange and needs resetting —
the third reset on this project for the same reason. Flagged to Phillip at the
time; unresolved at the time of writing.

**Unknown, and it needs the live project**

Whether Supabase's pooler certificate validates against the system trust store.
If it does, the middle row above becomes "connected" and nothing more is needed.
If it does not, `?sslmode=no-verify` goes on the end of `DATABASE_URL`. The
sandbox cannot reach `supabase.co` — the environment's network policy denies it
— so this can only be settled on the real project.

---

### 2026-09-20 — setup:supabase insisted on the direct endpoint; it should not have

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — migrations failed twice with
  `P1000: Authentication failed`, once after resetting the database password.
- **Status:** Fixed. The switchover itself still has not run successfully.

**What went wrong, and it was my script**

`setup:supabase` demanded the **direct** connection string for the migration
step and rejected the session pooler outright. That assumption was wrong, and
wrong in a way that produced a misleading error:

- Supabase serves `db.<ref>.supabase.co` over **IPv6 only** unless the project
  has the paid IPv4 add-on.
- The direct endpoint expects the username `postgres`; the pooler expects
  `postgres.<project-ref>`.
- A string carrying one host and the other's username is refused as **bad
  credentials** — `P1000` — which reads as a wrong password and sends you off
  to reset one that was never the problem. Which is exactly what happened.

Migrations do not need the direct endpoint. They need a *session*, which rules
out transaction mode on 6543 and nothing else. The session pooler on 5432
qualifies, works over IPv4, and is what Supabase now steers people toward.

**What changed**

- Step 1 accepts the **direct string or the session pooler**. Only transaction
  mode is rejected, and the message says why.
- A new guard catches the username/host mismatch *before* connecting, naming it
  as the cause rather than letting it surface as P1000 four steps later.
- The P1000 failure message now leads with the username mismatch rather than
  the password, since that is the likelier cause.
- Opening text says the same session pooler string works for both prompts —
  which is the simplest correct answer and avoids the choice entirely.

**Files touched**

| File | Change |
| --- | --- |
| `scripts/setup-supabase.mjs` | Modified — accept the session pooler for migrations; guard the username mismatch |

**Verification**

Against a real Postgres, with `/etc/hosts` mapping the Supabase hostnames
locally and a `postgres.test` role created so the pooler username path is
genuinely exercised:

- Session pooler accepted for migrations: 7 migrations applied, 19 tables,
  `User` present, `.env` written.
- Pooler host with username `postgres`: rejected, naming the mismatch.
- Transaction mode on 6543: still rejected.

`npm run lint` clean, `node --check` clean.

**Lesson worth keeping**

The original script encoded a rule I believed rather than one I had tested, and
it then *enforced* that rule against the user. A validator is only as good as
its premise, and a wrong premise is worse than no validation — it blocks the
working answer while sounding authoritative.

---

### 2026-09-19 — npm run setup:supabase — the switchover as one command

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "override everything, change the
  code to integrate supabase only as the only database, forget neon completely".
- **Status:** Complete. The database itself still has to be switched over by
  someone holding the Supabase credentials.

**The code was already there**

Worth recording, since the request assumed otherwise: `src/lib/db.ts` has used
`PrismaPg` since 2026-09-11 and both Neon packages are uninstalled. The three
files that still match "neon" are a comment in `dbError.ts`, the history note in
`db.ts`, and the `check-db` branch that warns when a leftover Neon string is
configured — all deliberate. Nothing in the app can talk to Neon specifically.

What was left was never code: create the schema in Supabase, point
`DATABASE_URL` at the pooler in two places, and clear the stale auth users.

**Why that became a script**

Five steps in a fixed order, where getting one wrong produces a failure that
looks like a different step:

- migrating through the pooler half-works
- the direct string in production exhausts connections under load
- transaction mode (6543) breaks `$transaction`
- an empty database fails signup identically to bad credentials
- Supabase's string ships with a literal `[YOUR-PASSWORD]` placeholder and the
  real password is never shown again

Walking a non-expert through that across chat is what turned a one-hour job into
a multi-day one. `scripts/setup-supabase.mjs` prompts for the two strings,
validates each against the mistake it invites, runs the migrations, tests the
pooler the way the app connects, rewrites `.env` in place, and prints the exact
Vercel commands.

It rejects: a Neon string, the pooler where the direct one is needed, the direct
one where the pooler is needed, transaction mode, a missing password, and the
unedited placeholder. Each refusal names the fix rather than the rule.

**Files touched**

| File | Change |
| --- | --- |
| `scripts/setup-supabase.mjs` | Added |
| `package.json` | Modified — `setup:supabase` script |

**A bug found by testing rather than reading**

`execSync(..., { stdio: "inherit" })` for `prisma migrate deploy` handed the
script's own stdin to the child, which drained it — so the answer to the *next*
prompt was eaten and the script exited silently after migrating. Changed to
`["ignore", "inherit", "inherit"]`: progress still visible, stdin untouched.
Reading the code would not have surfaced this.

**Verification**

Ran against a real Postgres 16, with `/etc/hosts` entries making
`db.test.supabase.co` and `aws-0-test.pooler.supabase.com` resolve locally so
the happy path took exactly the branches a real run takes:

- All four rejection branches fire with the right message.
- Migrations applied — 7 migration directories, 19 tables.
- Pooler test reported `19 tables, User present`.
- `.env` rewritten: the `DATABASE_URL` line replaced in place, the three
  Supabase keys untouched, old file preserved as `.env.backup`.

**Still outstanding, and unchanged by this**

The live site reports all four environment variables as `false`. `vercel env ls`
shows why: all four are stored with `type: Secret` rather than `Encrypted`, on
the correct project and environments. That is a separate fault from the database
choice and has to be fixed either way — remove and re-add each variable, per
environment, via the CLI.

---

### 2026-09-17 — Donations rejected by Stripe: Managed Payments wanted a tax code

- **Branch:** `main`
- **Requested by:** Sasha — first real test of the donate
  button, on his machine with a live test-mode key.
- **Status:** Complete and **verified.** A $10 test-mode donation completed on
  2026-09-17 and appears in Stripe's Transactions list as Succeeded. First money
  the site has ever moved, real or test.

**What happened**

The first real attempt returned 502 and "Couldn't reach the payment provider."
The key was fine — Stripe recognised the account and answered in test mode. The
400 was Stripe rejecting the request body:

> Invalid `line_items[0]`: the product tax code is missing. Product tax code is
> required for Managed Payments, which is enabled by default on your account.

**Managed Payments** is Stripe's merchant-of-record product. It is on by default
on this account, it calculates and remits sales tax on what it treats as a sale,
and so it requires a `tax_code` on every line item.

**The fix**

`managed_payments: { enabled: false }` on the session. A donation is not a sale
of goods, and Podtracker is not a registered charity — the donate page says so
in its own footnote — so there is no product here to assign a tax code to.
Podtracker stays the merchant of record, which is what it already was.

**This is a tax decision as much as a code one.** Turning Managed Payments back
on means picking a real product tax code and accepting Stripe's tax handling.
That belongs to whoever handles Podtracker's tax affairs. The account-wide
default lives at Stripe → Settings → Managed Payments; this change only affects
sessions this route creates.

**Why the diagnosis took a round trip**

The route deliberately shows donors a plain sentence and logs the detail to the
server. That was right, but it means the useful text only exists in the dev
server window — and the first screenshot caught the tail of the error dump,
where every field was `undefined`, rather than the `message` line at the top.
Stripe also puts the same error on a `request_log_url` in the response, which is
the fastest way to read it next time.

**Verified here**

`tsc --noEmit` clean, `eslint` clean, production build compiles. `managed_payments`
and `tax_code` were both checked against the installed SDK's types rather than
assumed — `submit_type: "donate"` was briefly suspected and cleared the same way.

**Verified end to end**

Choose an amount, reach Stripe Checkout, pay with `4242 4242 4242 4242`, return
to `/donate?donation=success`, see the thank-you line — and the $10 appears in
Stripe's **Transactions** list as Succeeded. The dashboard is what settles it:
the redirect alone proves nothing, since anyone can open that URL directly.

Two dead ends worth not repeating. **Payments analytics** showed "no payments
matching this selection" while the payment existed — it is a filtered reporting
view that lags; **Transactions** is the list to look at. And an earlier revision
of this entry claimed verification before any payment had happened, because "it
worked" was read as a completed checkout when it meant the error had gone.

**Still open**

- The **cancel** path (backing out of Checkout) has not been exercised.
- Nothing has run against a **live** key. That is a separate switch: `sk_live_`
  in Vercel's environment variables, not in a local `.env`.
- Whether opting out of Managed Payments leaves a sales-tax obligation is a
  question for whoever handles Podtracker's tax affairs. It is not settled by
  the code working.

---

### 2026-09-17 — Donations take real money: Stripe Checkout wired to /donate

- **Branch:** `main`
- **Requested by:** Sasha — set up a Stripe account and asked
  what it takes to connect it to the donation page.
- **Status:** Complete in code, **not verified against a real Stripe account.**
  See "What has not been proven" below before trusting it with live money.

**What changed**

- `src/lib/stripe.ts` — the key, an `isStripeConfigured` guard, the accepted
  amount range, and `toDonationCents`.
- `src/app/api/donate/route.ts` — creates a Checkout session, returns its URL.
- `src/app/donate/DonateForm.tsx` — posts the amount, redirects to Stripe, and
  reports the outcome on return.
- `src/app/donate/page.tsx` — the form now sits behind `<Suspense>`.
- `.env.example` — documents `STRIPE_SECRET_KEY`.
- `stripe` (22.6.2) added to dependencies.

**Decisions, and who made them**

Sasha chose **hosted Checkout over an embedded card form**, and **no database
record** of donations. Both were put to him rather than assumed:

- Hosted Checkout means no card data touches this server, and Apple Pay, Google
  Pay, 3-D Secure and receipts all arrive for free. The cost is that the donor
  briefly sees a Stripe-branded page.
- Stripe's dashboard is the record. Nothing is written here, so there is no
  webhook to maintain. **If that changes, the redirect back to the site is not
  proof of payment** — anyone can open `/donate?donation=success` directly. The
  only trustworthy signal is a `checkout.session.completed` webhook.

**No new screen was invented.** Stripe returns the donor to
`/donate?donation=success|cancelled` and the existing `.statusMsg` line reports
it, so nothing here needed a Figma frame that does not exist.

**Guards worth keeping**

- **The amount is revalidated on the server.** The client check is a courtesy to
  the person typing; the request body can say anything. $1–$10,000, converted
  with `Math.round`, because `19.99 * 100` is 1998.9999999999998 in floating
  point and Stripe rejects a non-integer.
- **The endpoint is rate limited** (10 per 10 minutes per IP). It is
  unauthenticated and every call costs a request against a paid API.
- **A missing key cannot take the site down.** `/donate` renders without
  `STRIPE_SECRET_KEY` and the button reports that donations are not switched on.
  This is the 2026-09-08 Supabase failure repeated deliberately in the opposite
  direction — that incident is why the guard exists at all.
- **The secret key is not `NEXT_PUBLIC_`** and must never become so: that prefix
  inlines a value into the JavaScript every visitor downloads, and this key can
  move money. Checkout needs no publishable key, so nothing Stripe-related
  reaches the browser.

**Verified here**

`tsc --noEmit` clean, `eslint` clean, production build compiles with `/donate`
still statically rendered. Exercised against the running server:

| Case | Result |
| --- | --- |
| `/donate` with no Stripe key | 200 — renders, does not 500 |
| `POST /api/donate`, no key | 503, "Donations aren't switched on yet" |
| amount `0`, `-5`, `10001`, `"abc"`, `null` | 400, rejected |
| amount `10`, `7.505` | passes validation, reaches Stripe |
| Stripe unreachable | 502, "Nothing has been charged" — no crash |
| 11th request in 10 minutes | 429 |
| `?donation=success` / `?donation=cancelled` | correct message, no JS errors |

**What has not been proven**

- **No real payment has ever been taken.** This container cannot reach Stripe,
  so every success path above was inferred from validation passing, not from a
  completed checkout. The first genuine test has to happen on a machine with a
  real key.
- Use a **test-mode key** (`sk_test_`) and card `4242 4242 4242 4242` first. Only
  move to `sk_live_` once a test donation appears in the dashboard.
- Currency is hard-coded USD, matching the `$` the page already showed.

---

### 2026-09-15 — /api/health/db, because the broken machine was never the one we could inspect

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — signup still returning the
  database-unreachable error on the live site.
- **Status:** Diagnostic shipped. **The underlying fault is not yet fixed** —
  this is the instrument for finding it.

**Where this stands, from live evidence**

A signup attempted directly against production returned:

```
HTTP STATUS: 503
{"error":"We couldn't reach our database, ..."}
```

and the homepage still answers with `x-nextjs-prerender: 1`, while
`/robots.txt` returns 200. Read together that is precise:

1. **The latest code is deployed** — robots.txt only exists since 2026-09-10.
2. **Supabase keys are still absent from the build** — `/` prerenders only when
   `getCurrentUser` short-circuits before reading cookies, which happens only
   when the keys are missing. Confirmed by building both ways locally.
3. **The deployment cannot reach the database**, while the same developer's
   laptop reaches it in 1.2s with 19 tables present.

Two environments, separate copies of every variable, and every diagnostic so
far ran against the healthy one.

**Why a route rather than more log-reading**

The real error goes to `console.error` and lands in Vercel's log drain. Asking
a non-expert to find a specific line in that UI has cost several round trips,
and `npm run check:db` — added three days ago for the same problem — answers
for the laptop, which is the machine that was never broken.

**`GET /api/health/db`** reports what the *running deployment* sees: whether
each environment variable is present, which provider the connection string
points at, the port, whether it is pooled, and the result of an actual
connection including table count and whether `User` exists.

**It returns no secrets** — no connection string, host, username, password or
key. Booleans, a provider name, a port, and a classified error. The most it
reveals is which host runs the database and whether it is currently up, both
inferable from the site being broken. That is the reason it is safe to leave
reachable rather than gated behind another environment variable, which would
be one more thing to misconfigure in exactly the situation it exists to
diagnose.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/api/health/db/route.ts` | Added — runtime database and env diagnostic |

**Verification — all three branches exercised against a real Postgres**

| State | Result |
| --- | --- |
| Reachable, no schema | `tables: 0, hasUserTable: false`, verdict names it |
| Reachable, migrations applied | `tables: 19, hasUserTable: true`, 8ms |
| Unreachable host | `ok: false`, cause `unreachable: nothing answered, or the port is blocked` |

`npx tsc --noEmit` clean · `npm run lint` clean · `npm run build` compiles the
route as `ƒ /api/health/db`.

**Next step, and it needs the live site**

Redeploy, then `curl https://www.podtracker.studio/api/health/db`. The `env`
block settles the open question: if `DATABASE_URL` reads `false` there while
being set in the Vercel dashboard, then **no** environment variable is reaching
the runtime, which would explain the missing Supabase keys and the 503 as one
fault rather than two.

---

### 2026-09-11 — Covers were vanishing intermittently: removed picsum.photos

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "every once in a while my
  podcasts like the covers go away".
- **Status:** Complete.

**Cause**

**71 images across 12 files were served by `picsum.photos`.** It is a free
hobby service with no availability guarantee and aggressive rate limiting. A
page carrying fifteen of them has several time out, a *different* few on each
reload — which is exactly "sometimes the covers disappear". Nothing in the app
was wrong; it was depending on a service that does not promise to answer.

Worth stating clearly, since it was the natural suspicion: **live podcast
artwork never touched picsum.** Apple's CDN serves that and is reliable. Only
mock data used picsum — demo avatars, list galleries, appearance thumbnails,
creators' hosted-show covers, and the placeholder show's own cover.

**What changed**

All 71 replaced with local files that cannot fail — 21 avatars to the existing
`/default-avatar.webp`, 50 pieces of artwork to a new
`public/placeholder-cover.svg`.

The new file is deliberately a blank grey tile with a muted microphone, built
from existing tokens only (`--page-bg-alt`, `--didnt-finish`). It invents no
design, and being visibly a placeholder is the point: artwork that looks real
hides that the data behind it is still mock. This follows the precedent already
set in `creators.ts`, where picsum portraits were replaced with a neutral
silhouette for the related reason that random strangers' faces should not be
attached to named real people.

`demoFriends` became eleven identical avatars rather than eleven distinct
random photographs — same reasoning, and they were fictional accounts.

**Files touched**

| File | Change |
| --- | --- |
| `public/placeholder-cover.svg` | Added — neutral artwork placeholder |
| 12 files under `src/` | Modified — 71 picsum URLs replaced |

**A bug introduced and caught during the change**

The scripted replacement ate part of a template literal, leaving
`\`/placeholder-cover.svg + 1}/110/110\`` in the profile page. It type-checked
and built fine — it is a valid string — so neither `tsc` nor `eslint` would
have caught it; only a targeted grep for leftovers did. Worth remembering when
scripting replacements across a codebase: a syntactically valid wrong answer is
the failure mode to look for.

**Verification**

`npx tsc --noEmit` clean · `npm run lint` clean · `npm run build` compiles.
Grepped for surviving picsum references and for mangled replacements; both
clean. **Not verified visually** — the sandbox cannot run a browser against the
live site, so how the placeholder reads at each size is unconfirmed.

**Follow-up**

The placeholder is functional, not designed. If Sasha wants a different one, it
is a single file swap.

---

### 2026-09-11 — Moved the database from Neon to Supabase Postgres

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "start the rewrite", after
  asking how hard consolidating onto Supabase would be.
- **Status:** Code complete and verified against a real Postgres. **Not yet
  pointed at a live Supabase database** — that needs a connection string only
  Phillip has.

**Why**

Supabase was already here for auth, and every Supabase project ships a Postgres
database. The app was running two database services and using one of them. One
dashboard, one connection string, one password to rotate — and the app's tables
now sit in the same database as the auth users they belong to, which is what
makes database-level access rules possible later.

**What changed**

- **`src/lib/db.ts`** — `PrismaNeon` → `PrismaPg`. Both adapters were already
  installed, so there was nothing to add; `@neondatabase/serverless` and
  `@prisma/adapter-neon` were removed. The 10s connect timeout is unchanged.
- **`scripts/check-db.mjs`** — rewritten for Supabase. It now recognises three
  wrong connection strings rather than one: a leftover Neon string, the direct
  string, and the pooler in **transaction mode on 6543**, which pools but hands
  the connection back after every statement and so breaks interactive
  transactions. Also flags the pooler's `postgres.<project-ref>` username,
  which fails exactly like a wrong password when copied wrong.
- **`.env.example`**, **`docs/deploying-to-vercel.md`**, **`CLAUDE.md`** —
  updated. Supabase's three connection strings are now tabulated with which one
  to use and why.

**The regression this introduces, recorded deliberately**

Neon was reached over a WebSocket on **port 443**, the same port as HTTPS. That
was not stylistic: on 2026-08-31 Sasha's university wifi throttled 5432 and
every page died — measured, 443 connected in 0.06s while 5432 was reset at
19.3s. **Supabase has no port-443 transport, so on a network blocking outbound
5432 this app cannot reach its database.** Written into `db.ts`, `CLAUDE.md`
and the deploy doc, because the symptom is "works everywhere except one
network" and that is otherwise a long hunt. It is the reason to reverse this
decision, if it needs reversing.

**Verification — against a real Postgres, not just a compiler**

Installed Postgres 16 in the sandbox and ran the whole thing against it:

- All **15 migrations applied cleanly** to stock Postgres.
- **Interactive `$transaction`** (the `/api/log` shape) works.
- **Array `$transaction`** (the `/api/favorites` shape) works.
- **Rollback works** — a transaction failing partway left the earlier write
  unapplied, confirmed by row count. This is the guarantee the adapter choice
  exists to protect and the thing most at risk in the move.
- **P2002 still surfaces as P2002** through the new adapter, which the likes
  race fix from 2026-09-10 depends on.
- The app's **own `src/lib/db.ts`** — not a hand-built client — drove a
  create/read/count round trip and `getPodcastCommunityStats` returned correct
  values.

`npx tsc --noEmit` clean · `npm run lint` clean · `npm run build` exit 0, 41
pages.

**What was NOT verified, and cannot be here**

The sandbox blocks outbound traffic to `supabase.co`, so **nothing was tested
against real Supabase.** Stock Postgres is a good proxy but not identical — the
pooler is the untested part, and transaction behaviour through Supavisor is
exactly where a surprise would appear. Expect to confirm by logging a podcast on
the live site.

**Follow-ups — Phillip's side**

1. Supabase → Project Settings → Database → copy the **pooler, session mode
   (5432)** string.
2. Run the migrations with the **direct** string:
   `DATABASE_URL="<direct>" npx prisma migrate deploy`
3. Set `DATABASE_URL` locally and in Vercel; redeploy.
4. `npm run check:db`, then create an account and log a podcast on the live site.
5. **Delete the existing Supabase auth users at the same time.** Starting on an
   empty database leaves credentials that exist in Supabase Auth with no profile
   row behind them — those accounts log in "successfully" and the app still
   treats them as strangers, and they cannot sign up again because the email is
   taken. This is the most likely way the move goes wrong.

Neon should be kept alive until the live site is confirmed working; rollback is
one revert and a connection string.

---

### 2026-09-10 — A one-command diagnostic for "we couldn't reach our database"

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — signup was failing with the
  database-unreachable message; "ok so whats the fix".
- **Status:** Complete. The cause on his machine is still unknown — this is the
  tool that identifies it rather than a fix for a specific cause.

**Why a script rather than a fix**

`DB_UNREACHABLE_MESSAGE` is deliberately vague for whoever is signing up, and
the real error only ever reaches a server log — Vercel's Logs tab, or the
terminal running the dev server. Neither is much use to a non-expert, and three
different faults produce the identical screen: wrong credentials, unreachable
host, and a reachable database with no schema. Guessing between them by
correspondence wastes a round trip each time.

**`npm run check:db`**

`scripts/check-db.mjs` connects **the way the app does** — `@neondatabase/serverless`
over a WebSocket on 443 — and not the way the Prisma CLI does, on 5432. That
distinction matters: a network that blocks 5432 breaks `prisma migrate` while
the app works perfectly, so a Prisma-based check can report a failure that does
not exist. This repo has been bitten by that before (2026-08-31).

It reports, in order:

1. Whether `DATABASE_URL` is set and parses, with host, user, database and
   whether a password is present — **never the password itself**. Output like
   this gets pasted into chats, which is how the last credential leaked.
2. Whether it is the pooled string, flagged as a production concern rather than
   a cause of failure.
3. Whether a connection succeeds, and if so whether the `User` table exists —
   a reachable database with no schema fails signup identically.

On failure it classifies the error and prints the fix: authentication rejected
(rotated password not propagated to both `.env` and Vercel), host unreachable,
or a missing role/database. Neon's own wording for an unreachable host is
"Received network error or non-101 status code", which means the WebSocket
upgrade never completed — matched explicitly, because nothing about that string
suggests "wrong hostname" to a reader.

**Files touched**

| File | Change |
| --- | --- |
| `scripts/check-db.mjs` | Added — connection diagnostic |
| `package.json` | Modified — added the `check:db` script |

**Verification**

Run against this sandbox, where the database is genuinely unreachable: reports
the variable correctly, masks the password, and — after a fix to the pattern —
classifies the failure as unreachable rather than falling through to
"unrecognised". The success and missing-schema branches were not exercised;
there is no reachable Postgres here.

`npm run lint` and `npx tsc --noEmit` clean.

---

### 2026-09-10 — SEO round two: structured data and a title on every page

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "do more SEO so it pops up for
  sure especially when i type in podcast".
- **Status:** Complete for everything achievable in code.

**On the actual request**

Ranking for the single word **"podcast"** is not achievable and was said so
plainly. That query returns Spotify, Apple and YouTube; no markup moves a new
site into it. Everything here serves the two queries that *are* winnable — the
brand name, and "<show or episode name> review / ratings" — and that is where
the work went.

**What was still missing after the first pass**

The earlier entry added a title template, robots.txt, a sitemap and per-show
metadata. **28 of 29 pages still had no metadata of their own**, so they all
inherited the site-wide title, and there was no structured data anywhere.

**What changed**

- **`src/components/JsonLd.tsx`** — **new.** Emits schema.org JSON-LD. Uses
  `dangerouslySetInnerHTML` because React escapes text children into HTML
  entities, which produces JSON no parser accepts — the tag renders and every
  crawler ignores it. Escapes `<` so a feed description containing
  `</script>` cannot break out of the tag; podcast titles and descriptions are
  third-party text, so that is a real input.
- **Site-wide structured data** in the root layout: `WebSite` with a
  `SearchAction` (what makes Google offer a search box inside a brand result)
  and `Organization` (ties name, logo and domain into one entity).
- **`PodcastSeries` + `BreadcrumbList`** on show pages, **`PodcastEpisode` +
  `BreadcrumbList`** on episode pages. Both skipped for the placeholder show,
  which carries invented copy — marking fiction up as fact is how a site earns
  a manual penalty.
- **A real title and description on every remaining page.** Episode pages are
  the significant one: tens of thousands of them, all previously shipping as
  "Podtracker", and "<episode title> review" is a search with almost no
  competition since the platforms do not host reviews at all. Also profiles,
  profile sub-tabs, creator pages, reviews, lists, and the two show sub-pages.
- **`noindex` on the pages that should never be in an index**: `/home`,
  `/following`, `/settings`, `/log`, `/search`, `/list/create`, the
  password-reset pages, `/genres`, `/episode/find`, `/login`, and Next
  listening. This is separate from robots.txt and both are needed: robots.txt
  asks a crawler not to *fetch* a page, but a page linked from elsewhere can
  still be indexed on the strength of the link. The tag is the guarantee.
- **`/person/[slug]` is noindex for any slug not in the creator registry.**
  Unknown slugs render a title-cased guess at a name over "No bio available
  yet". Inviting search engines to index invented biography about a real,
  named, living person is not something to ship.
- **Share images**: the root now points at `icon.png` so a shared link is not
  a blank card, and the Twitter card type dropped from `summary_large_image`
  to `summary` everywhere. The only images available — the site icon and
  podcast artwork — are square, and the wide card crops a square badly.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/JsonLd.tsx` | Added — JSON-LD emitter |
| `src/app/layout.tsx` | Modified — WebSite + Organization schema, share image, card type |
| `src/app/podcast/[id]/page.tsx` | Modified — PodcastSeries + breadcrumb |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — generateMetadata, PodcastEpisode + breadcrumb |
| `src/app/person/[slug]/page.tsx` | Modified — generateMetadata, noindex for unknown slugs |
| `src/app/user/[username]/page.tsx` | Modified — generateMetadata from the profile row |
| `src/app/review/[id]/page.tsx` | Modified — generateMetadata from the review |
| `src/app/list/[id]/page.tsx` | Modified — generateMetadata from the list |
| 5 profile sub-tabs, 2 show sub-pages | Modified — generateMetadata each |
| 16 static pages | Modified — metadata block each, `noindex` where private |

**Verification**

`npx tsc --noEmit` clean · `npm run lint` clean · `npm run build` exit 0.
Checked the built HTML rather than trusting the source: every page carries a
distinct `<title>`, the `robots` meta matches intent on each
(`index, follow` on public pages, `noindex, nofollow` on private ones), and
the JSON-LD blocks parse as valid JSON with absolute
`https://www.podtracker.studio` urls throughout.

**Follow-ups — not code**

- **Google Search Console**: verify the domain and submit `/sitemap.xml`. This
  is still the highest-value remaining item and nothing in the repo can do it.
  Bing Webmaster Tools covers Bing and DuckDuckGo.
- **`NEXT_PUBLIC_SITE_URL` must be the live domain**, or every canonical url
  and preview link points somewhere wrong.
- **A real 1200×630 share image.** `icon.png` is a 561px square standing in.
  Replacing it is a Figma export, so it needs Sasha; drop the file in and point
  the two `images` entries at it.
- **`AggregateRating` on show pages is deliberately absent.** It is the markup
  that puts star ratings in a search result and it is the obvious next win —
  but the numbers on those pages are still mock, and publishing invented
  ratings as structured data is exactly what manual penalties are for. Add it
  when `getPodcastCommunityStats` returns real counts.

---

### 2026-09-10 — Make the site findable: metadata, robots.txt, sitemap, per-show titles

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "how do i get it so it comes up
  when i look up podcasts or podtracker".
- **Status:** Complete. Nothing here makes the site rank on its own; it removes
  the reasons a crawler would skip it or index it badly.

**The honest framing, recorded so it is not re-litigated**

Ranking for **"podcasts"** is not a goal. That query belongs to Spotify, Apple
and YouTube and no amount of markup changes it. Two things are winnable and
everything below serves them: the brand search **"podtracker"**, and the long
tail of **"<show name> reviews / ratings"** on individual show pages.

**What was missing**

The whole app had one `<title>` and one description, set in the root layout.
Every one of the hundred-plus show pages shipped as "Podtracker" with the same
generic sentence, so they competed with each other and described nothing. There
was no `robots.txt`, no sitemap, no `metadataBase`, and no Open Graph tags —
so a link pasted into iMessage or Discord rendered as a bare url.

**What changed**

- **`src/lib/siteUrl.ts`** — added `staticSiteOrigin()`. The existing
  `siteOrigin(request)` needs a request; metadata, robots and the sitemap are
  produced outside one. Order is `NEXT_PUBLIC_SITE_URL` →
  `VERCEL_PROJECT_PRODUCTION_URL` → `http://localhost:3000`. The Vercel
  fallback exists so a deploy that forgets the variable still emits absolute
  urls rather than telling Google the canonical address of every page is
  localhost.
- **`src/app/layout.tsx`** — `metadataBase` (without it Next emits relative
  Open Graph urls, which scrapers ignore, so the tags exist and do nothing), a
  title template so pages read "About Podtracker · Podtracker", explicit robots
  directives including `max-image-preview: large`, and Open Graph + Twitter
  card defaults.
- **`src/app/robots.ts`** — **new.** Allows everything except paths that waste
  crawl budget: `/api/`, `/auth/`, `/settings`, `/log`, the password-reset
  pages, `/episode/find` (a lookup that redirects) and `/genres` (unlinked,
  cut from MVP). None of this is access control — all of them already have auth
  checks where they need them.
- **`src/app/sitemap.ts`** — **new.** Eight static pages plus the top 100
  podcasts from Apple's chart, so show pages are discoverable without a crawler
  having to find them through Explore. Hourly revalidate, matching the chart.
  Returns just the static list if the chart is unreachable rather than failing
  the build. Profile pages are omitted until there are real accounts.
- **`src/app/podcast/[id]/page.tsx`** — `generateMetadata`: per-show title
  ("<show> — ratings and episode reviews"), the feed description stripped of
  HTML and cut to 200 characters, canonical url, and the show's artwork as the
  preview image. Returns `{}` for the placeholder show so invented copy is
  never indexed.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/siteUrl.ts` | Modified — added `staticSiteOrigin()` |
| `src/app/layout.tsx` | Modified — metadataBase, title template, robots, Open Graph, Twitter |
| `src/app/robots.ts` | Added — `/robots.txt` |
| `src/app/sitemap.ts` | Added — `/sitemap.xml` |
| `src/app/podcast/[id]/page.tsx` | Modified — `generateMetadata` per show |

**Verification**

`npx tsc --noEmit` clean · `npm run lint` clean · `npm run build` exit 0.
Inspected the generated output: `/robots.txt` and `/sitemap.xml` both build as
static routes, and with `NEXT_PUBLIC_SITE_URL` set they carry absolute
`https://www.podtracker.studio` urls. The sitemap's podcast entries could not be
checked locally — the sandbox blocks Apple's chart host, so only the eight
static entries appeared; the fallback path is what was exercised.

**Follow-ups — none of this is code**

- **`NEXT_PUBLIC_SITE_URL` must be correct in production**, or every canonical
  url and preview link is wrong. It is currently set to a value that predates
  the custom domain.
- **Google Search Console**: verify the domain, submit `/sitemap.xml`. Nothing
  gets indexed quickly without this. Bing Webmaster Tools is the same job again
  and covers Bing plus DuckDuckGo.
- **No Open Graph image exists.** There is `icon.png` and nothing else, so
  shared links get a card with text and no picture. A 1200×630 image would fix
  it; it is a design asset, so it needs Sasha.
- Structured data (schema.org `PodcastSeries`, `Review`, `AggregateRating`) is
  the obvious next step for show pages, and is worth doing once real ratings
  exist rather than while the numbers on those pages are mock.

---

### 2026-09-10 — First Vercel build failed on /explore; bounded the feed work and cached the result

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — the Vercel deploy errored.
- **Status:** Code fix complete and verified locally. The deploy itself is
  blocked on a Vercel configuration problem the code cannot fix — see below.

**What actually failed**

```
Failed to build /explore/page: /explore (attempt 1 of 3) because it took more than 60 seconds.
... attempt 2 ... attempt 3 ...
Export encountered an error on /explore/page: /explore, exiting the build.
Error: Command "npm run build" exited with 1
```

Next gives each prerendered page 60 seconds. `/explore` calls
`getTrendingEpisodes(8)`, which parses a full RSS feed per distinct show.
The same build logged four feeds it could not put in the fetch cache — 2.5MB,
4.9MB, 6.6MB and 7.2MB — so every one of them was parsed from scratch, on a
build container running three page workers in parallel. Comfortably over 60s.

**The part that is easy to miss:** `/explore` was only being prerendered
*because the Supabase environment variables were absent from the build.*
`SiteNav` awaits `getCurrentUser`, which reads `cookies()` — but only once
Supabase is configured. With no keys it returns `null` before touching cookies,
nothing marks the route dynamic, and Next prerenders it. Verified both ways
locally:

| Build | `/explore` |
| --- | --- |
| no Supabase keys | `○` static — prerendered, subject to the 60s limit |
| keys present | `ƒ` dynamic — not prerendered at all |

So the missing keys caused the build failure. But "just add the keys" would only
move the cost from build time to *every request*, which is worse. Both are fixed
here.

**What changed**

- **A hard deadline on feed resolution** in `getTrendingEpisodes`. `MAX_FEEDS`
  bounds how many feeds are requested; nothing bounded how long they take.
  Resolution now gets 20 seconds, and whatever has resolved by then is used —
  the rest fall through to the `/episode/find` link, which is the same
  degradation an unmatched title already took. A page that renders with some
  deferred links beats a build that never finishes.
- **`unstable_cache` around the finished result.** The existing
  `parsedFeedCache` is a module-level `Map`, i.e. one cache per server
  instance, and on Vercel every cold instance starts empty. Next's fetch cache
  does not cover the gap either — it refuses anything over 2MB, which is most
  podcast feeds. Caching the *finished array* instead (a few KB of titles,
  artwork and hrefs) fits easily and, on Vercel, is shared across instances.
  Feeds are now parsed roughly once an hour per deployment rather than once per
  cold instance. This is the item the 2026-09-10 latency review flagged and
  deliberately left; the build failure made it worth doing now.

`unstable_cache` keys on its arguments, so the 8-item Explore row, the 100-item
list, other countries and the `resolveEpisodeLinks: false` variant all get
separate entries.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/trendingEpisodes.ts` | Modified — 20s resolution deadline; `getTrendingEpisodes` is now `computeTrendingEpisodes` wrapped in `unstable_cache` |

**Not done, and why**

Next 16 recommends replacing `unstable_cache` with the `use cache` directive,
which requires turning on the app-wide `cacheComponents` flag. That is a
migration with its own blast radius, not something to fold into a deploy fix.
`unstable_cache` remains supported and documented for apps without that flag.

**Verification**

`npx tsc --noEmit` clean · `npm run lint` clean · `npm run build` exit 0, both
with and without Supabase keys present.

**Not verified:** the sandbox blocks outbound requests to
`rss.applemarketingtools.com` and the feed hosts, so the chart fetch returns
empty locally and the 20s deadline is never actually exercised. The logic is
correct by inspection and the build passes; the real timing can only be
confirmed by a Vercel build.

**Follow-ups**

- **The Vercel build had no Supabase environment variables**, despite all four
  being present in the project settings — the build log shows the app's own
  "not set" warning. All four are marked **Secret**, and Vercel's sensitive
  variables are not exposed to the build step, which is exactly what
  `NEXT_PUBLIC_` values need in order to be inlined. Leading hypothesis: the
  three `NEXT_PUBLIC_*` ones must not be marked sensitive. Worth ruling out a
  spelling mismatch at the same time. Unresolved at the time of writing.
- `podtracker.studio` DNS is hosted at Fastmail and was still pointing at
  Fastmail's file storage. Records to change were handed over; not yet confirmed
  green in Vercel.
- The per-instance rate limiter is unchanged and still per-instance.

---

### 2026-09-10 — Backend audit before deployment: four logic fixes, latency measured

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — check the backend for errors or
  flaws in code logic, finalize latency, and prepare for final deployment.
- **Status:** Complete for the four fixes below. Two production-latency items
  are recorded under **Follow-ups** rather than rewritten — see the reasoning
  there.

**What changed**

- `formatCount` rendered **"1000k"** for anything from 999,500 to 999,999. The
  branch split on `n < 1_000_000`, but the rounding happens *after* the branch
  is chosen, so 999,500 entered the "k" arm and `Math.round(999.5)` came out as
  1000. The boundary is now 999,500. `999_500_000` still renders "1000M" — there
  is no billions tier and there is no plausible route to needing one.
- `POST /api/likes` **500'd on a fast double click.** It did
  `findFirst` → `create`, so two overlapping requests both saw no row and the
  loser hit the composite unique constraint. The `create` now swallows Prisma
  `P2002` specifically: "already liked" is the state the route is trying to
  reach, so a concurrent winner is success, not an error. Every other error code
  still throws.
- **Four date formatters were unpinned**, in `/review/[id]`,
  `/user/[username]/diary`, `/user/[username]/reviews` and `src/lib/search.ts`.
  Without `timeZone`, `Intl.DateTimeFormat` renders in the *server's* zone.
  Dates are stored as UTC midnight, so on a server west of UTC a diary entry
  saved for the 1st displayed as the 31st, and the same entry showed one date on
  the review page and another on the ratings tab. All four now pin `"UTC"`,
  matching the formatters that were already correct.
- Removed a dead `countedRatings` variable in `/user/[username]/page.tsx`.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/podcastStats.ts` | Modified — `formatCount` boundary 1,000,000 → 999,500 |
| `src/app/api/likes/route.ts` | Modified — tolerate P2002 on the concurrent-like race |
| `src/app/review/[id]/page.tsx` | Modified — pin the date formatter to UTC |
| `src/app/user/[username]/diary/page.tsx` | Modified — pin the date formatter to UTC |
| `src/app/user/[username]/reviews/page.tsx` | Modified — pin the date formatter to UTC |
| `src/lib/search.ts` | Modified — pin the date formatter to UTC |
| `src/app/user/[username]/page.tsx` | Modified — drop the unused `countedRatings` |

**What the latency work actually found**

Measured rather than guessed. A logging stand-in for Supabase's auth server ran
on port 4610 so every outbound auth call could be counted per page request:

- **Signed-out visitors make zero Supabase calls.** `proxy.ts` and
  `getCurrentUser` both short-circuit with no cookie present, so the common case
  for a pre-launch site costs nothing.
- **Signed-in requests make two** — one in `proxy.ts` (session refresh) and one
  in `getCurrentUser`. React `cache()` already collapses repeated
  `getCurrentUser` calls *within* a render; it cannot reach across the proxy
  boundary, which runs in a separate invocation.
- Warm page latency across nine routes: **50–175ms**. No page issues unbatched
  sequential database calls; `ensurePodcast` uses `upsert`, so there is no
  create race there.

**Why these two were left alone**

- **`parsedFeedCache` is a module-level `Map`.** On Vercel each serverless
  instance gets its own, so the documented 175s → 0.3s win holds only for repeat
  hits landing on the same warm instance. Fixing it properly means an external
  cache (Vercel KV / Redis) or persisting parsed feeds to Postgres — a real
  design decision with a cost attached, not a cleanup. Deleting the cache would
  be strictly worse, and `CLAUDE.md` is right that it is load-bearing.
- **The two `getUser()` round trips per signed-in request** could become one by
  having the proxy pass the verified user down via a request header. That trades
  a ~40ms saving for a header the app would have to trust, which is the kind of
  shortcut that turns into an auth bypass if anything upstream ever forwards a
  client-supplied header. Not worth it before there are users.

**Verification**

`npx tsc --noEmit` clean · `npm run lint` clean · `npm run build` compiles 39
pages, exit 0.

**Follow-ups**

- Per-instance `parsedFeedCache` and per-instance rate limiter on serverless —
  both degrade rather than break, both need a shared store to fix properly.
- Two `getUser()` calls per signed-in request.
- Still outstanding from earlier reviews: the rating-tier label capitalisation
  drift ("Don't recommend" vs "Don't Recommend") needs Sasha's call, since it is
  user-visible wording.
- **Before launch:** rotate the Neon database password (it was pasted in a chat),
  enable Supabase email confirmation with real SMTP, and decide whether
  production gets its own empty database.

---

### 2026-09-10 — Ready to deploy on Vercel

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — prepare the site for Vercel.
- **Status:** Complete. Nothing is deployed yet; this is the preparation.

**The blocker that would have failed the first deploy**

`package.json` had **no `postinstall`**, and the Prisma client is generated into
`src/generated/prisma`, which is gitignored. Vercel checks the repository out
fresh, so the directory is simply absent and `next build` dies with
`Module not found: Can't resolve '@/generated/prisma/client'`. It works locally
only because everyone has run `prisma generate` by hand at some point.

Added `"postinstall": "prisma generate"`. Verified the way it actually matters:
deleted `src/generated`, ran `npm install` (the hook regenerated it) and then
`npm run build` — 39 pages, exit 0. That is precisely Vercel's sequence.

**A bug that only appears in production**

`/api/auth/forgot-password` built the reset link from `new URL(request.url).origin`.
Vercel terminates TLS at the edge and forwards plain HTTP to the function, so
that can yield `http://` and, depending on the hop, an internal host. The result
would be a downgraded link in somebody's inbox that Supabase's redirect
allow-list then refuses — a password reset that fails only in production, only
for real users, and works perfectly on localhost.

`src/lib/siteUrl.ts` (new) resolves the public origin properly: explicit
`NEXT_PUBLIC_SITE_URL` first, then `x-forwarded-proto`/`x-forwarded-host`, then
the request URL as the localhost case.

**Also**

- `docs/deploying-to-vercel.md` — **new.** Environment variables, the Supabase
  dashboard settings the code cannot set, migration handling, and what behaves
  differently in production.
- `.env.example` — documents `NEXT_PUBLIC_SITE_URL`, and **drops
  `PODCAST_INDEX_API_KEY`, `PODCAST_INDEX_API_SECRET` and `SESSION_SECRET`**,
  which were read by nothing. They were finding 6 of the 2026-09-06 review and
  had already sent phillipn to copy a fake `DATABASE_URL` during setup. The file
  now lists exactly what the code reads.

**Two production decisions written down in the doc, not made here**

- **Use Neon's pooled connection string on Vercel**, not the direct one. Each
  serverless invocation can open its own connection and a plain endpoint runs
  out. The direct one is still what `prisma migrate` needs locally.
- **Migrations are deliberately not part of the build.** A migration failing
  mid-deploy leaves the schema half-applied, and `migrate deploy` through a
  pooler is unreliable. Run it by hand against the direct connection.

**Verified**

`tsc --noEmit` clean, `eslint` clean apart from the pre-existing
`countedRatings` warning, and a clean-checkout `npm install && npm run build`
compiles 39 pages.

**Follow-ups — read before going live**

- **Email confirmation is still off** in Supabase, and its built-in mailer is
  rate-limited to a handful of messages an hour. Both need changing before real
  users, or anyone who forgets a password is stuck.
- **Development and production share one database.** Existing test accounts and
  reviews become publicly visible content the moment the site is live. A
  separate, empty Neon database for production is the cleaner start.
- **The database password should be rotated** — it has been pasted into a chat.
- The rate limiter is per-instance and therefore weaker on Vercel than on one
  long-running server. Supabase's own limits are the real protection.
- The four findings from the 2026-09-06 review are still open.

### 2026-09-08 — A missing Supabase key took the whole site down; footer spacing

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — move the footer down; the
  500-on-every-page bug was found while doing it.
- **Status:** Complete.

**The bug that mattered, which nobody asked about**

Yesterday's Supabase switchover made **every page return 500 on any machine
without Supabase keys.** `getCurrentUser()` runs on every page and called
`createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY)`, which rejects empty
credentials — so a checkout without a configured `.env` rendered nothing at all,
with an error naming a library rather than the missing configuration.

`.env` is gitignored and never travels, so **this was waiting for Sasha the
moment he pulled**, and for any future clone. Found by accident: this container's
`.env` has no Supabase keys, and a screenshot for the footer work came back with
no `<footer>` in the DOM because the page had 500'd.

`getCurrentUser()` now returns null when `isSupabaseConfigured` is false — nobody
can be signed in without keys, so that is the honest answer — and warns once, by
name, that both variables are unset, that nobody can sign in, and that the rest
of the site works. Verified: `/`, `/explore`, `/donate`, `/login` and `/signup`
all return 200 with no keys present, where all five were 500 before.

**Footer**

`footer.site-footer` margin-top 40px → **72px**, padding 20px → **24px**. On
short pages the links and social marks sat close under the last section and read
as part of the content rather than the end of the page. Measured: gap from main
to footer is now 72px, footer height 61px → 69px.

**Verified**

`tsc --noEmit` clean, `eslint` clean apart from the pre-existing
`countedRatings` warning, `npm run build` compiles 39 pages.

**Follow-ups**

- The four findings from the 2026-09-06 review are still open: the diary/ratings
  timezone mismatch, `formatCount` rendering 999,500 as "1000k", the like
  check-then-act race, and the tier-label capitalisation drift.
- Supabase Auth now works end to end on phillipn's machine — signup succeeded
  once the **publishable** key (`sb_publishable_…`) replaced the legacy JWT anon
  key, which that project rejects with `401 Invalid API key`. Worth knowing
  before anyone reaches for the `eyJ…` key from the dashboard.

### 2026-09-07 — Supabase Auth is live; password reset exists for the first time

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — Supabase project created, keys
  in `.env`, "go ahead".
- **Status:** Complete in code, **partially verified against the live project**.
  Supabase and the database are both confirmed reachable from phillipn's machine
  (see "First real run" below), but **no signup has yet been observed
  succeeding**, and the password reset flow is untested end to end. This
  container's gateway 403s `supabase.co`, so none of it could be exercised here.

**What changed**

- `prisma/schema.prisma` + migration `20260907000000_supabase_auth` — dropped
  `User.passwordHash` and the whole `Session` model. `User.id` is now the
  Supabase UUID (`@id`, no default) instead of a generated cuid.
- `src/lib/auth.ts` — rewritten. `getCurrentUser()` asks Supabase who the
  request belongs to, then loads the profile by that id.
- `api/auth/{signup,login,logout}` and `api/account/password` — rewritten onto
  Supabase.
- **New:** `api/auth/forgot-password`, `api/auth/reset-password`,
  `auth/callback`, and the `/forgot-password` and `/reset-password` pages.
- `LoginForm` gained a "Forgot password?" link; `auth.module.css` gained
  `.authNote`, `.linkButton` and `.forgotRow`, built from values already there.
- `bcryptjs` and `@types/bcryptjs` removed.

**Why the seam held**

29 files call `getCurrentUser()` and 31 import from `@/lib/auth`, but they all
funnel through that one function. Keeping its signature and return shape meant
**not one of those 29 files changed.** The compiler confirmed the blast radius
was the four auth routes and nothing else.

**Decisions worth not re-litigating**

- **`getUser()`, never `getSession()`.** `getSession` reads the cookie and trusts
  it; `getUser` verifies the token with Supabase. The former would let a forged
  cookie authenticate.
- **`getCurrentUser` is wrapped in React's `cache`.** Every call is a network
  round trip to Supabase; without it, a page asking "who is signed in?" from
  several components pays for each one.
- **Signup checks the username *before* calling Supabase.** Otherwise a taken
  username after the credential was created leaves someone owning an auth
  account with no profile — unusable, and un-signup-able because the email is
  taken. Undoing that needs the service-role key, which this app deliberately
  does not hold.
- **Changing your password still requires the current one**, even though
  Supabase's `updateUser` doesn't ask. Without it, an unattended signed-in
  browser is enough to take an account. Verified by attempting a sign-in.
- **`/forgot-password` answers identically whether or not the address exists.**
  Otherwise it becomes a tool for testing which emails are registered. The
  Supabase result is deliberately ignored for the same reason.
- **`/auth/callback` validates its `next` parameter** is a path on this site and
  not `//evil.com` — an unchecked redirect target is an open redirect, and the
  link arrives by email looking entirely genuine.

**Verified here**

`tsc --noEmit` clean, `eslint` clean apart from the pre-existing
`countedRatings` warning, `npm run build` compiles 39 pages including all five
new routes. Migration applies cleanly against a local Postgres: `passwordHash`
gone, `Session` dropped.

**Behaviour during a Supabase outage** was testable because this container
cannot reach Supabase at all, and it degrades well: every page still returns
200 (the site treats you as signed out rather than breaking), signup answers in
0.33s with a clear message, and login returns **503**, not 401. That last one was
wrong on the first pass — an outage reported as 401 says "wrong password", which
is the exact confusion fixed a day earlier — so the route now distinguishes a
credential rejection from a dependency failure.

**First real run (same day) — what it proved, and one defect it exposed**

phillipn ran it against the live project. Both connections are confirmed
working, from evidence in the responses rather than assertion:

- **Supabase is reached** — the 400 came back carrying its own
  `sb-…-code-verifier` cookies, which only exist if the auth call completed.
- **The database is reached** — a later attempt returned 409 "That username is
  already taken", which required a successful query against the migrated `User`
  table.

Two failures, neither a wiring fault:

1. **`test1@example.com` was rejected by Supabase**, which refuses addresses it
   treats as unroutable. The obvious domain to test with is the one it will not
   accept.
2. **`phillipn` was already taken** by a leftover pre-migration `User` row —
   exactly the orphaned-row case predicted in Follow-ups below. Cleared with
   `echo 'DELETE FROM "User";' | npx prisma db execute --stdin`, verified to work
   before it was handed over.

**The defect this exposed, now fixed** (`f3cb019`): the first failure surfaced
as *"Something went wrong signing you in"* and nothing else. `authErrorMessage`
had no case for a rejected email, and **the raw Supabase message was logged
nowhere**, so the one piece of information that would have identified it in
seconds did not exist anywhere. A five-second diagnosis cost a round trip.

- The raw message and status now go to `console.error` in signup,
  reset-password and password-change, where a developer is already looking.
- `authErrorMessage` gained the missing cases: rejected email address, email
  already registered, and signups disabled for the project.
- The fallback no longer says "signing you in" — it is shared by signup, login
  and both password routes, and the wrong verb sends people to the wrong place.

**Lesson worth keeping:** a friendly error message that replaces the underlying
one, without logging it, is worse than no handling at all. Generalise for the
person reading the form; keep the original for whoever has to fix it.

**The first signup failure was not Supabase at all** (2026-09-07)

Hours went into a 400 that looked like Supabase refusing the signup. It wasn't.
The logged error, once it existed, was:

```
[signup] supabase rejected: 0 Cannot convert argument to a ByteString because
the character at index 15 has a value of 8226 which is greater than 255.
```

**Status `0`, not 400** — the request never left the machine. `fetch` threw while
assembling the `apikey` header because `NEXT_PUBLIC_SUPABASE_ANON_KEY` contained
U+2022 bullet characters: the key had been copied out of a masked dashboard
field rather than with the copy button.

**Why it took so long, worth remembering:**

- The Supabase client reports a local `fetch` failure as an ordinary error with
  a message, so the route's `if (error)` branch treated it as a rejection and
  returned 400. A transport failure was indistinguishable from a refusal.
- Earlier attempts *had* set `sb-…-code-verifier` cookies, which made the
  connection look proven. Those cookies are written before the request goes out.
- Every plausible cause was investigated first — a rejected `example.com`
  address, a leftover username, the email provider toggle. All wrong.

**Guard added** in `src/lib/supabase/env.ts`: both values are checked at import
for anything outside printable ASCII, and a non-conforming one throws once, by
name, saying the value was probably copied from a masked field. Verified it
fires: a key with bullets now reports
`NEXT_PUBLIC_SUPABASE_ANON_KEY contains a character that cannot go in an HTTP
header (U+2022 at index 12)`.

**The general lesson:** when a client library reports an error, check whether a
request was actually made. A status of `0` means it wasn't, and the message is
about your own process, not the server's answer.

**What remains unverified**

A signup has still not been observed *succeeding* end to end, and the password
reset flow — request the email, follow the link, set a new password — has not
been exercised at all. Everything up to Supabase accepting the credential is
now confirmed working.

**Follow-ups**

- **Old `User` rows are orphaned.** They keep cuid ids that match no Supabase
  account, so they cannot be signed into, and their usernames still occupy the
  unique constraint. The migration deliberately does **not** delete them — a
  migration that wipes every user is a landmine if it is ever run against real
  data. Clear them by hand:
  `npx prisma studio`, or `DELETE FROM "User";` (cascades to all their content).
- **Supabase dashboard needs two settings** the code cannot set: "Confirm email"
  off while testing, and the app's origin added under **Redirect URLs**, or the
  emailed reset link refuses to open.
- The in-process rate limiter was kept rather than deleted as the earlier plan
  suggested. Supabase limits its own endpoints, but these routes are still
  reachable directly and an attacker hammering them costs us the requests
  either way.
- Signup still reveals whether an email is registered — Supabase's own
  `signUp` error says so. `/forgot-password` does not.

### 2026-09-06 — Security review of the whole app, and every finding fixed

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — check the code across the app,
  verify the logic holds together, and make sure account creation doesn't let
  people take passwords or sensitive data. Then: fix everything found.
- **Status:** Complete. Five findings, all fixed.

**What the review covered**

All 15 API routes, `src/lib/auth.ts`, the props of every `"use client"`
component, and the git history.

**What was already right — do not "improve" these**

- Passwords are bcrypt only; `passwordHash` appears in four places, all correct.
- Every mutating route requires a session and scopes writes to `userId: user.id`.
  `lists/items` checks `list.userId !== user.id` and returns 403. No IDOR found.
- No raw SQL anywhere (so no injection), no `dangerouslySetInnerHTML` (no XSS
  sink).
- Session tokens are 256 bits, stored only as SHA-256.
- Cookies are `HttpOnly` + `SameSite=Lax`, `Secure` in production — which also
  covers most CSRF.
- Changing a password requires the current one **and** deletes every other
  session. Keep both.
- `.env` has never been committed; no secrets in tracked files.
- **No password hash reaches a browser.** Every Server Component that touches a
  user builds an explicit narrow object first. `SettingsForm` takes
  `{ user: User }` but defines its own six-field type.

**The five findings, and the fixes**

1. **No rate limiting — the realistic way in.** Nothing capped guesses against
   `/api/auth/login`. Added `src/lib/rateLimit.ts` and applied it to login,
   signup and change-password. Login allows 8 attempts per 15 minutes per
   IP+account, then blocks for 15 with a 429 and `Retry-After`; signup allows 5
   per hour per IP. A successful login clears the bucket so a shared office IP
   can't lock out the next person.

   **Read the file's header before trusting it.** State is in-process, so it
   resets on restart and is not shared between serverless instances — on Vercel
   an attacker spread across instances gets one bucket per instance. It raises
   the cost of brute force; it does not eliminate it. Supabase rate-limits its
   own auth endpoints, so **delete this file when that migration lands** rather
   than upgrading it.

2. **Password minimum was 6, with no other rules.** `123456` was accepted. Added
   `src/lib/passwordPolicy.ts`: minimum **10**, a banned list of the passwords
   bots try first, rejection of passwords equal to your own email or username,
   rejection of fewer than four distinct characters, and a 72-byte cap (bcrypt
   silently truncates past that, which would make two different passwords
   equivalent). One shared policy — signup and change-password each had their
   own `length < 6` before, free to drift.

   **Existing accounts are unaffected.** The rule is enforced where a password is
   *set*, not where one is *checked*, so nobody is locked out.

3. **Login leaked which emails have accounts.** `verifyPassword` only ran when
   the user existed, so an unknown email answered in milliseconds against ~300ms
   for a real one — measurable from outside, and enough to test whether an
   address has an account here. Login now always runs bcrypt, comparing against
   `TIMING_EQUALISER_HASH` when there is no user, and discards the result.

4. **bcrypt cost 10 → 12.** Measured on this machine: 77ms → 299ms. Four times
   the work for an attacker guessing offline, unnoticeable on a login. Old
   hashes still verify — bcrypt stores the cost inside the hash.

5. **Two over-fetches that made a leak one careless line away.** `getCurrentUser`
   used `include: { user: true }`, handing the full row — password hash included
   — to all 29 callers, several of which pass user data to Client Components.
   `review/[id]/page.tsx` did the same twice. All three now use explicit
   `select`. Nothing was leaking; the shape was the hazard.

   Narrowing `getCurrentUser` made the compiler prove the point: exactly **one**
   caller broke, `api/account/password`, which legitimately needs the hash. It
   now fetches it deliberately with `select: { passwordHash: true }`.

**Verified**

`tsc --noEmit`, `eslint` and `npm run build` (34 pages) all clean; the nine main
routes still return 200.

Behaviour was exercised for real, which the missing database did not prevent —
the limiter and the policy both run before any database call:

- Eleven login attempts from one IP: attempts 1–8 passed the limiter, **9, 10 and
  11 returned 429**. A different IP was unaffected.
- Signup rejected `123456` and `hunter2` on length, `password123` as a common
  password, and `aaaaaaaaaa` for too few distinct characters — each with its own
  message.
- Unit-checked: password equal to your own email is rejected, over-72-byte
  passwords are rejected, a successful login clears the bucket, and buckets are
  per-account.

**Follow-ups**

- **Signup still tells you whether an email is registered** ("An account with
  that email or username already exists"). Fixing this properly means replying
  the same either way and sending an email instead — there is no mail-sending
  backend, so it cannot be done yet. Supabase handles it. The *silent* half of
  this leak, the login timing, is fixed.
- The banned-password list is a few dozen entries, not a breach corpus. Have I
  Been Pwned's k-anonymity range API is the real version and needs no account.
- The rate limiter's in-process limitation, above.
- Other database routes (`/api/log`, `/api/rate`, `/api/favorites`, …) still lack
  the try/catch that auth got, and are unlimited. Lower risk — they need a valid
  session — but the same treatment would suit them.

### 2026-09-06 — A database outage no longer looks like a wrong password

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — carry on after the Supabase
  groundwork.
- **Status:** Complete.

**The bug, as a user experienced it**

phillipn spent a chunk of a session unable to create an account and reasonably
concluded the signup system was broken. It wasn't: his machine had no
`DATABASE_URL`. What the app told him was the problem:

1. Click Create account.
2. Wait **~30 seconds** with no feedback.
3. *"Something went wrong. Please try again."*

That message is `SignupForm.tsx`'s fallback, reached because the route threw and
returned a **500 with an empty body**, so `res.json()` yielded nothing to show.
It reads as "your details were rejected", so the natural response is to retype
the password and fail again.

**What changed**

- `src/lib/dbError.ts` — **new.** One shared message plus
  `reportDatabaseFailure(label, error)`, which logs the real error server-side
  and returns the user-safe text. Shared so login and signup cannot drift.
- `src/app/api/auth/{login,signup}/route.ts` — the work past validation is
  wrapped in `try/catch`, returning **503** (the request was fine; the
  dependency is down) with a message that says it is our side, not theirs.
- `src/lib/db.ts` — `connectionTimeoutMillis: 10_000` on the Neon pool config.
  Bounds *connecting*, not query time, so slow queries are unaffected. 10s is
  deliberately generous because Neon suspends idle databases and a cold start
  costs a few seconds; a tighter bound would turn a normal wake-up into an error.

**Measured, database unreachable**

| | Before | After |
| --- | --- | --- |
| Status | 500, empty body | 503, JSON message |
| Message | "Something went wrong. Please try again." | "We couldn't reach our database… not with what you entered" |
| Time (warm) | ~30s | **~20ms** |

The first request after a dev-server start still takes tens of seconds, but that
is route compilation plus the initial connection attempt, not this path — the
second request onward is 20ms.

**How the success path was verified without a working database**

It could not be exercised here: since `7e0a6de` the app talks to Postgres over a
Neon WebSocket, and a plain local Postgres fails outright. So instead the change
was proved to be *only* a wrapper — stripping comments, blank lines, indentation
and the added try/catch lines from both new files and diffing against the
committed versions returns **zero lines present in the old and missing from the
new**. Every `return`, status code and cookie option survives; the 409
"already exists" and 401 "incorrect password" branches still return from inside
the `try` and are unaffected.

**Verified**

`tsc --noEmit` and `eslint` clean; `npm run build` compiles, 34 pages.

**Follow-ups**

- One inaccuracy accepted knowingly: in the login route `verifyPassword` sits
  inside the `try`, so a malformed stored hash would be reported as a database
  failure. It cannot happen with bcrypt hashes this app wrote, but it becomes
  reachable if `passwordHash` ever goes nullable during the Supabase switchover.
  Revisit then.
- The other database-backed routes (`/api/log`, `/api/rate`, `/api/favorites`
  and the rest) still fail the old way. Auth was fixed first because it is where
  a stranger meets the site; the same treatment would suit the others.
- Rate limiting on login is still absent.

### 2026-09-06 — Groundwork for Supabase Auth (switch NOT made)

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — prepare the code for Supabase.
- **Status:** Groundwork complete. **The app still runs its own bcrypt + session
  auth.** Nothing Supabase-related is active, and none of it has been exercised
  against a real Supabase project, because there isn't one yet.

**Scope was narrowed deliberately, and here is why**

"Integrate Supabase" could mean auth, the database, or storage. phillipn chose
**Auth only**, keeping the database on Neon, and chose to **wipe existing
accounts** rather than migrate them.

The database option was argued against and rejected: `src/lib/db.ts` speaks
Postgres over a **WebSocket on port 443** because Sasha's university wifi
throttles 5432 (commit `7e0a6de`, five days earlier). Supabase offers 5432
direct and 6543 pooled — **neither is 443** — so moving the database there would
very likely re-break the setup he had just spent a day fixing.

**What changed**

- `@supabase/supabase-js` 2.115 and `@supabase/ssr` 0.12.6 installed.
- `src/lib/supabase/env.ts` — **new.** The two keys plus `isSupabaseConfigured`.
- `src/lib/supabase/server.ts` — **new.** Client for Server Components and Route
  Handlers.
- `src/lib/supabase/client.ts` — **new.** Client for Client Components.
- `src/proxy.ts` — **new.** Refreshes the Supabase session; passes every request
  straight through while the keys are unset.
- `.env.example` — both variables documented, with a warning that the service
  role key must never be `NEXT_PUBLIC_`.
- `docs/supabase-auth-switchover.md` — **new.** The step-by-step switchover.

**The finding that will save the next person an afternoon**

**Next 16 deprecated `middleware.ts` and renamed it to `proxy.ts`**, with the
exported function renamed from `middleware` to `proxy`
(`node_modules/next/dist/docs/.../file-conventions/proxy.md`; there is a codemod,
`npx @next/codemod@canary middleware-to-proxy .`). **Every Supabase SSR guide
currently published says to create `middleware.ts`.** Followed literally here,
the file is never invoked, sessions never refresh, and users get logged out with
nothing in the logs. This is exactly the class of breakage `AGENTS.md` warns
about, and it is why the docs in `node_modules` were read first.

Proxy also defaults to the **Node.js runtime** in v16, and setting `runtime` in
a proxy file throws.

**Why nothing was switched over**

Rewriting `auth.ts` now would break login and signup for both phillipn and Sasha
until a Supabase project exists, and CLAUDE.md is explicit that broken work
reaching a collaborator is worse than work that hasn't arrived. So the seam is
prepared and the swap is left as a small, reviewable change.

The seam is narrower than it looks: 29 files call `getCurrentUser()` and 31
import from `@/lib/auth`, but they all funnel through that one function. Keep its
signature and return shape and none of those 29 files need to change.

**Verified**

`tsc --noEmit` and `eslint` clean. `npm run build` compiles, 34 pages. With the
proxy in place and Supabase unconfigured, `/`, `/about`, `/donate`, `/explore`,
`/login`, `/signup`, `/podcast/[id]`, `/person/[slug]` and `/search` all return
200, and the dev server reports `proxy.ts: 5ms` per request — it runs, and does
nothing, as intended.

**Follow-ups**

- The switchover itself. See `docs/supabase-auth-switchover.md`.
- **Undocumented until now: a plain local Postgres no longer works.** The Neon
  WebSocket driver expects a Neon endpoint, so a local server fails with a
  WebSocket `ErrorEvent` and a 500 on every database-backed route while static
  pages render fine. Confirmed on 2026-09-06 by stashing all local changes and
  reproducing on a clean tree, so it is `7e0a6de`, not anything added here.
  Develop against a Neon branch.
- The Supabase code paths are **unverified**. They are written against the
  installed versions and this Next version's documented conventions, but no
  request has ever reached a Supabase project.

### 2026-09-02 — Mobile pass finished: no page scrolls sideways at 375px

- **Branch:** `main`
- **Requested by:** Sasha — finish the mobile work after the core five.
- **Status:** Complete. **All 15 pages verified at 375px.**

**What changed**

Breakpoints for everything the first pass left: **home** (four grids and *no*
media query at all — and it is the signed-in landing page), **list detail**,
**following**, the shared **profile sub-pages** (reviews, lists, diary), **create
list**, **settings** and **search**. Next listening and ratings already had
900px rules that were adequate.

**Two real overflow bugs, found by measuring rather than looking**

Every page rendered *fine* to the eye, but two still scrolled sideways at 375px —
403px against a 375px viewport, 28px of overflow:

- **Explore** — `.hoverCard`, a 200px hover popup on the cover art, hanging past
  the right edge. Now hidden below 720px. Hover doesn't exist on touch, so it
  was unreachable there anyway.
- **Profile** — `.profileSubnav` had `overflow-x: auto` from the first pass and
  it did nothing, because the strip was still 387px wide inside a content-sized
  `.profileRight`. **`overflow-x` has nothing to clip against without a bound**;
  `max-width: 100%` on both is what actually fixed it.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/home/home.module.css` | Added breakpoints — had none |
| `src/app/list/[id]/list.module.css` | Added breakpoints |
| `src/app/following/following.module.css` | Added breakpoints |
| `src/app/user/[username]/profileSub.module.css` | Added breakpoints |
| `src/app/list/create/createList.module.css` | Added — the `280px 1fr` form stacks |
| `src/app/settings/settings.module.css` | Added — `.fieldRow` stacks |
| `src/app/search/search.module.css` | Added — covers shrink |
| `src/app/explore/explore.module.css` | Hides `.hoverCard` on mobile |
| `src/app/user/[username]/profile.module.css` | Bounds `.profileRight` / `.profileSubnav` |

**Why**

Verified by loading each page in a **375px iframe** and comparing
`documentElement.scrollWidth` against the viewport, rather than by eye — which
is how the two 28px overflows were caught at all. Result: **15 of 15 clean**.

**Desktop re-checked at 1440px** after every change: profile header still three
columns, bottom grid still three, nav back to 100px, burger hidden.

**Also recorded here: Explore's popularity will *blend*, not switch.** Sasha
asked whether internal interaction counts can replace the iTunes chart once
there is a user base. They can — `PodcastFollow`, `LogEntry`, the rating tables
and `ListItem` are all the signal needed. But a straight switch makes discovery
*worse*: `ensurePodcast` only writes a `Podcast` row when someone interacts, so
internal ranking can only ever surface shows someone already found — **19 rows
today**. Agreed approach: a "Popular on Podtracker" section from internal
counts, alongside a "Trending" section from Apple's chart, so new shows can
still enter. Below roughly 50–100 users the internal ordering is noise.

**Follow-ups**

- Hover-only affordances stay unreachable on touch, per Sasha: the `media-thumb`
  popup with an episode's title and date, and the calendar's day tooltips. The
  Explore hover card is now explicitly hidden rather than merely unreachable.
- Landscape phones and tablets between 760px and 1100px got the breakpoints but
  no dedicated eyes-on check.


### 2026-09-02 — The five pages a new visitor sees now work on a phone

- **Branch:** `main`
- **Requested by:** Sasha — "just start doing it", small features not working on
  mobile being acceptable.
- **Status:** Core five done and verified at 375px. The rest of the site still
  isn't responsive — listed below.

**What changed**

Breakpoints for **landing, Explore, podcast, episode and profile** — the pages a
link from Instagram or TikTok actually opens.

- **Explore** — a real bug, not just a missing breakpoint. The existing 720px
  query flipped `.sectionHeaderRow` to one column but left
  `.sectionHeaderRow .sectionTitle` on `grid-column: 2`, which creates an
  *implicit* second column. That is what squeezed "See full list" into a 31px
  sliver 84px tall and pushed the title off-centre. Cover and episode grids step
  8 → 6 → 4 → 3.
- **Landing** — covers 4 → 3 → 2, features 2 → 1, hero buttons stack (side by
  side they squeeze to about 120px each), hero type 46px → 32px.
- **Podcast / episode** — the `200px 1fr` and `160px 1fr` header grids stack and
  centre; titles drop to 25px; the episode row's date moves to its own line;
  Previous/Next stack.
- **Profile** — both three-column grids stack. The avatar is ordered **first**
  via `order: -1`, so it reads identity-then-detail like every phone profile.
  The five-item sub-nav scrolls itself rather than dragging the page.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/explore/explore.module.css` | Fixed the phantom-column bug; grid breakpoints |
| `src/app/landing.module.css` | Added breakpoints |
| `src/app/podcast/[id]/podcast.module.css` | Added breakpoints |
| `src/app/podcast/[id]/episode/[epId]/episode.module.css` | Added breakpoints |
| `src/app/user/[username]/profile.module.css` | Added breakpoints |

**Why**

Measured at 375px before and after, on the live pages:

| | before | after |
| --- | --- | --- |
| Explore cover art | **30px** | 106px |
| "See full list" | 31 × 84px | 99 × 21px |
| Podcast title | ~120px column | full width, 25px type |

No page scrolls sideways at 375px. **Desktop is unchanged** — verified at
1440px: burger hidden, links a row, nav back to 100px, eight cover columns.
Every rule added sits inside a `max-width` query.

**Follow-ups**

- **Not yet responsive**: lists, following, next listening, ratings, diary,
  reviews, log, create list, settings, auth, search, the add-podcasts popup.
  Roughly one more pass of the same mechanical work.
- **Hover-only affordances are unreachable on touch** and were left alone per
  Sasha ("small features that don't work on mobile are okay"): the `media-thumb`
  popup carrying an episode's title and date, the calendar's day tooltips, and
  the remove ✕ on list tiles — that last one is at least covered by a
  `(hover: none)` rule that keeps it visible.
- The profile header measured wider than the viewport (386px against 375px)
  without the page scrolling. Renders correctly; worth a look if anything odd
  appears there.


### 2026-09-02 — The nav works on a phone

- **Branch:** `main`
- **Requested by:** Sasha — build the mobile nav, ahead of launch traffic
  arriving from Instagram and TikTok.
- **Status:** Nav complete and verified at 375px. **The rest of the site is not
  responsive** — see the finding below, which is the bigger problem.

**What changed**

- **`NavMenu`** wraps the links so they collapse behind a button below 1100px.
  Above that nothing changes at all: the button is `display: none` and the links
  are the same row they always were.
- Responsive rules for `nav.site-nav` in `globals.css` — the first the nav has
  ever had. Bar drops to 72px, logo tile to 48px, search flexes, links become a
  panel dropping out of the bar with full-width rows.
- Below 560px the **logo tile** is dropped rather than the wordmark: the
  wordmark is the brand, and the tile is a known Figma divergence anyway.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/NavMenu.tsx` | Added |
| `src/components/SiteNav.tsx` | Modified — links wrapped in `NavMenu` |
| `src/app/globals.css` | Added `.nav-burger` and two nav media queries |

**Why**

**1100px is measured, not a round number.** At 1280px the signed-in nav used
1075px of the 1169px available, so it fits a laptop and squeezes from roughly
1150px down. Picking 900px — the breakpoint other modules use — would have left
900–1150px broken.

**The menu closes on click, not on a `usePathname` effect.** Watching the path
means calling `setState` inside an effect, which `react-hooks/set-state-in-effect`
rejects and which renders twice. A click handler on the panel that closes when
the target is inside an `a` or `button` also covers Logout, which is a button.

The pill treatments (`nav-cta`, `nav-log-btn`) are flattened to plain rows in the
panel. Stacked full-width they read as slabs rather than buttons.

**Verified at 375px**: burger visible, links collapsed, nav 72px, **no
horizontal page scroll**, and opening it gives four full-width rows ~50px tall —
a real tap target.

**⚠️ The finding: the nav was the smallest part of the mobile problem**

With the nav fixed, `/explore` at 375px is still unusable, and it is not alone.
Measured on the live page:

- The podcast grid renders **eight columns of 30px each**. Cover art at 30px is
  not a cover.
- "See full list →" is squeezed to **31px wide by 84px tall** — one word per
  line, four lines.
- Its header row is a `grid` with `nowrap`, so it is 136px tall for one line of
  text.

`globals.css` has **one** media query in total besides the two just added. The
grids on Explore, the profile, the list pages and the podcast pages are fixed
column counts (`repeat(4, 1fr)`, `1fr 1fr 1fr`) with no breakpoints. The site
was built desktop-only throughout; the nav was simply the most visible symptom.

**Follow-ups**

- **Page content needs the same treatment**, and it is a bigger job than the nav
  — every grid, the profile's three-column bottom row, the list meta row, the
  review header. Worth doing before launch given the traffic will be phones.
- A dev server was started to verify this; Sasha normally runs his own.


### 2026-09-02 — Likes on reviews and lists

- **Branch:** `main`
- **Requested by:** Sasha, with two Figma frames ("How a review looks like",
  "How a list looks like"). Grey heart unliked, red once pressed — the frames
  show both side by side only to illustrate the states, not as two controls.
  **Reviews and lists only**; podcasts and episodes are rated, not liked, and he
  may add them later.
- **Status:** Built and migrated. **Needs a dev-server restart** before it can
  be click-tested — see below.

**What changed**

- **`Like` model + migration `20260902175303_add_likes`**, applied to Neon.
  Mirrors `Comment`'s either-or: nullable `logEntryId` / `listId`, exactly one
  set.
- **`/api/likes`** — `POST` / `DELETE`, one target per call.
- **`LikeButton`** — optimistic toggle with the count beside it, matching Follow
  and "Add to next listening". Signed-out visitors see the heart and count but
  can't toggle.
- Wired into **`/review/[id]`** (on the tier row, per the frame) and
  **`/list/[id]`** (under the description, between the item count and the sort
  menu).

**Files touched**

| File | Change |
| --- | --- |
| `prisma/schema.prisma` | Added `Like`; back-relations on `User`, `LogEntry`, `List` |
| `prisma/migrations/20260902175303_add_likes/` | Added |
| `src/app/api/likes/route.ts` | Added |
| `src/components/LikeButton.tsx` | Added |
| `src/app/globals.css` | Added `.like-wrap` / `.like-heart` / `.like-count` |
| `src/app/review/[id]/page.tsx`, `review.module.css` | Modified — like query, `.tierRow` |
| `src/app/list/[id]/page.tsx`, `ListDetailClient.tsx`, `list.module.css` | Modified — like query, `.descriptionCol` |

**Why**

**The two composite uniques are what make a like idempotent**, and they work
*despite* the nullable columns because Postgres treats NULLs as distinct: a
review like has `listId` NULL, so only `(userId, logEntryId)` constrains it, and
the reverse for lists. One partial index each would be tidier but Prisma can't
express those in the schema.

**`resolveTarget` rejects both-or-neither** rather than guessing, and refuses a
`isWatchlist` list — Next listening is a `List`, but it isn't published, so
there is nothing there to like.

Colours are the frames': `#F12C2C` liked, `#9E9E9E` unliked. One SVG path
recoloured by state, not two shapes, so an outline and a fill can't drift apart.
Global CSS again, because the same control sits on two pages styled from
different modules.

**Follow-ups**

- **Restart the dev server, then click both hearts.** Verified so far: the
  migration applied, `prisma generate` succeeded, `tsc` and `eslint` are clean,
  and `/api/likes` refuses without a session on both the valid-body and
  empty-body paths. Both pages currently 500 — the running server holds the
  pre-migration Prisma client, the documented gotcha in CLAUDE.md.
- **"Popular reviews" can now be a real query**, which was the point of this.
  Still gated behind `HAS_COMMUNITY_DATA` and still fabricated until someone
  writes it against `Like`.
- **Ranking window: 7 days. Decided by Sasha, 2026-09-02 — don't re-litigate.**
  "Popular reviews" and "Popular lists" rank by likes received in the **last 7
  days**, not all-time. Ordering by raw count forever pins the first popular
  review at the top permanently and nothing new can displace it; a window is
  what Letterboxd does ("Popular reviews this week"). He first suggested two
  days; seven was chosen because a short window shows an empty section on a
  quiet day while the user base is small. It is one interval to change.

  This is a `WHERE Like.createdAt > now() - interval '7 days'` on the ranking
  query — **not** a refresh cycle. Which leads to:

- **Nothing on this site needs periodic regeneration, and no page ever needs a
  code change to show new data.** Worth stating plainly because it came up: the
  app has **no caching directives at all**, and 15 pages call `getCurrentUser`,
  which reads cookies and so forces per-request rendering. Every query re-runs
  on every load. A "refresh every N days" concept has no place here; if
  database load ever justifies caching, the unit is minutes, not days.


### 2026-08-31 — The profile calendar reads real logs

- **Branch:** `main`
- **Requested by:** Sasha — build the calendar; the design and placement were
  already settled in the 2026-08-21 spec.
- **Status:** Complete.

**What changed**

- **`ProfileCalendar`** replaces `demoListenedDays` + `juneWeeks`, which were a
  hardcoded June 2026 rendered only for `DEMO_USERNAME`. It reads
  `LogEntry.listenedDate`, which has been real and written for a while.
- **The `<` and `>` buttons work.** They had no handlers at all; the demo was a
  single fixed month.
- **It fills the third column of `.bottomGrid`.** That grid is
  `1fr 1fr 1fr`, and a real profile only ever filled two — the calendar cell
  stood empty. The heading links to the full diary, matching how Ratings
  distribution and Next listening already link out.
- Markup and classes are the demo's, unchanged: `.calendar`, `.calendarGrid`,
  `.dayCell`, `.listened`, `.multi`, `.muted`, `.tooltip`,
  `.tooltipEpisodeList`. A day with one log shows its title on hover; more than
  one gets `.multi` and a `<ul>`.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/user/[username]/ProfileCalendar.tsx` | Added |
| `src/app/user/[username]/page.tsx` | Modified — full log query, entry shaping, third column |

**Why**

**Days are computed in the browser's timezone, not the server's.** The log popup
sends `selectedDate.toISOString()` from a locally chosen date, so reading it
back as UTC would shift every log to the previous day for anyone east of
Greenwich. Doing it client-side is symmetric with how the date was created. It
happens not to bite in US timezones, which is exactly why it would have gone
unnoticed.

**A second query, not a bigger one.** The existing `logEntries` is `take: 6` for
the recent strip; reusing it would have silently capped the calendar at six
days. The new query selects only date and title.

**Every entry is passed to the client and grouped there**, so the arrows are
instant rather than a round-trip per month. Fine at diary scale; the thing to
paginate if anyone ever logs tens of thousands.

**Muted cells never carry listens.** A trailing "1" from next month sits beside
this month's "1" in the same grid, so the lookup is skipped for muted cells
rather than keyed on the number alone.

**Follow-ups**

- Verified against real data: `/user/Alexkny08` renders 42 cells (6×7) with
  **3 days marked**, matching the three August logs in Postgres exactly —
  Aug 20, 26 and 31. `tsc` and `eslint` clean.
- The demo branch still has `demoListenedDays` and `juneWeeks`. Left alone:
  `/user/sasha` 404s, so that whole branch is unreachable, and deleting it is a
  separate cleanup.
- The calendar shows the current month on load with no indication that earlier
  months hold anything. If that matters, a dot on months with activity would
  need a design call.


### 2026-08-31 — Remove a podcast from a list, and from Next listening

- **Branch:** `main`
- **Requested by:** Sasha — a remove control, from three options offered: a ✕ on
  the cover revealed on hover. Wanted on Next listening too.
- **Status:** Built. **Not click-tested** — the dev server is still holding the
  pre-443 database client, so every list page 500s until it is restarted.

**What changed**

- **`DELETE /api/lists/items`**, taking a **`ListItem` id**. Every page that
  renders a tile already has it (`ListItemView.itemId`), and it names the row
  exactly — a list holding the same show twice can't lose the wrong one.
- **`RemoveListItemButton`** — a ✕ over the top-right of the cover, invisible
  until the cell is hovered, plus `:focus-visible` so it is reachable by
  keyboard and always visible under `@media (hover: none)`, where there is no
  hover to reveal it.
- Wired into **`/list/[id]`** (owner only, `isOwner` threaded through
  `ListDetailClient`) and **`/user/[username]/next-listening`** (owner only, via
  the existing `isOwnProfile`).

**Files touched**

| File | Change |
| --- | --- |
| `src/app/api/lists/items/route.ts` | Added `DELETE` |
| `src/components/RemoveListItemButton.tsx` | Added |
| `src/app/globals.css` | Added `.media-thumb-cell` / `.media-thumb-remove` |
| `src/app/list/[id]/page.tsx`, `.../ListDetailClient.tsx` | Modified — `isOwner`, the control, `media-thumb-cell` |
| `src/app/user/[username]/next-listening/page.tsx` | Modified — same control |

**Why**

**One endpoint serves both pages.** Unlike `POST`, the `DELETE` does *not*
exclude the watchlist: Next listening is a `List` too and needs the identical
control, and what matters here is ownership, not which kind of list it is. A
missing row returns `ok` rather than 404 — two clicks on the same tile
shouldn't error.

**`position` is left alone on the surviving rows.** It only has to order them,
not be contiguous, and renumbering would rewrite a curator's ranking every time
they removed something.

**The button is rendered outside the `MediaThumbCard` anchor.** A `<button>`
inside an `<a>` is invalid markup, and the click would follow the link as well
as remove. That is why the cell — not the card — is the positioning context,
which is also why the styles are in `globals.css`: the cell is styled from a
different CSS module on each of the two pages, so the hover that reveals the
button can't live in either.

`z-index: 101` clears the hover popup's `100`. Without it the popup, which opens
upward over the cover, would sit over the button on the way to it.

**Follow-ups**

- **Restart the dev server, then click one.** Verified so far: `tsc` and
  `eslint` clean, and `DELETE` returns `Not logged in.` without a session — the
  auth guard fires before anything is read. The owner path and the 403 for
  someone else's list are unverified.
- No confirmation step, per Sasha — removal is immediate.
- The `getCurrentUser` try/catch is **still** outstanding, and is why the
  unrestarted server shows a 500 rather than a degraded page.


### 2026-08-31 — Postgres over port 443, so restrictive wifi doesn't break the app

- **Branch:** `main`
- **Requested by:** Sasha — he's on his university's *guest* wifi (the student
  one isn't working for him) and asked to move to port 443 "unless that ruins
  something".
- **Status:** Complete. Driver verified against the live database; the app needs
  a dev-server restart to pick it up.

**What changed**

`src/lib/db.ts` swaps `@prisma/adapter-pg` + `pg` for `@prisma/adapter-neon` +
`@neondatabase/serverless`, which tunnels the Postgres protocol over a WebSocket
to Neon's proxy on **443** instead of connecting to 5432.

**The measurement that justified it** — same host, same minute:

| Port | Result |
| --- | --- |
| 443 | connect **0.06s**, TLS 0.16s |
| 5432 | TCP handshake **7.7s**, then `ECONNRESET` at **19.3s** — six attempts, all identical |

Identical DNS, identical path. The guest network allows 443 and throttles 5432.
**This corrects the previous entry's conclusion**: that one recorded a Neon
idle-suspend, because at the time the database really did answer in 580ms once
warm. The port comparison is the test that separates the two, and it wasn't run
then. Both diagnoses were right about their own moment; this is the durable
cause.

After the swap: **connected in 2282ms over 443, on the same wifi**, and an
explicit `begin`/`commit` round-trip succeeded.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/db.ts` | Rewritten — Neon WebSocket adapter |
| `package.json`, `package-lock.json` | Added `@prisma/adapter-neon`, `@neondatabase/serverless` |

**Why**

**It must be the WebSocket `Pool`, not the HTTP `neon()` driver.** The HTTP one
cannot do interactive transactions, and `/api/log` and `/api/favorites` both use
`db.$transaction` — a log that wrote the diary entry but silently dropped the
rating is exactly the class of quiet wrong this codebase avoids. `poolQueryViaFetch`
is pinned to `false` so nothing silently downgrades that path later.

`PrismaNeon` takes the pool **config**, not a constructed `Pool`; passing an
instance type-errors, which is what the first attempt did.

**Two things this does not fix**

1. **`prisma migrate` and `prisma studio` still use 5432.** They go through
   `prisma.config.ts` and Prisma's own engine, which the driver adapter does not
   touch. On a network that blocks 5432 the app runs but migrations don't — so
   schema changes need a different network.
2. **A dev server already running keeps the old client.** `globalForPrisma.prisma`
   survives hot reloads by design, so `src/lib/db.ts` changing isn't enough:
   `/user/[username]` still 500'd until restart. Close and reopen `run-dev.bat`.

**Follow-ups**

- **App-level verification is still pending Sasha's restart.** Verified so far:
  the driver connects and transacts over 443 against the live database, `tsc`
  and `eslint` are clean.
- `@prisma/adapter-pg` and `pg` are still in `package.json`. Left in deliberately
  — nothing imports them now, but removing them is a separate change and `pg` is
  what the diagnostic scripts in this log used.
- The `getCurrentUser` try/catch from the previous entry is **still not done**,
  and is what turned this into a whole-site crash rather than a degraded page.


### 2026-08-31 — Neon idle-suspend crashes every page (diagnosis; fix NOT applied)

- **Branch:** `main`
- **Requested by:** Sasha — localhost showed a Next runtime error page. He asked
  whether being on guest wifi was the cause.
- **Status:** Diagnosed only. **No source change made**; a fix is proposed and
  awaiting his decision.

**The symptom**

```
Runtime PrismaClientKnownRequestError — Server
Invalid `db.session.findUnique()` invocation
Server has closed the connection.
  src/lib/auth.ts (45:36)  getCurrentUser
  src/app/page.tsx (19:16) LandingPage
```

**What it was: the Neon compute had gone to sleep**, and the wake-up was
timing out. Four consecutive connection attempts died with `read ECONNRESET`
after ~19.3s each — suspiciously identical, which is what made it look
deliberate rather than flaky. Minutes later the same connection string
succeeded in 580ms.

**It was not the guest wifi**, though that was a reasonable guess and worth
ruling out properly:

| Check | Result |
| --- | --- |
| TCP to Neon on **5432** and 443 | both connect |
| DNS for the DB host | resolves to a real AWS us-east-2 EC2 address; no captive-portal hijack |
| `sslmode=verify-full` (what `.env` uses) | 580ms once awake — cert path fine, so no TLS interception |
| `sslmode=require` / `rejectUnauthorized: false` | ~450ms; **no better than verify-full**, so certificate checking was never the problem |

Comparing the TLS modes is what settled it: if a middlebox were intercepting,
`require` would have worked while `verify-full` failed. Both behaved the same,
so the cause was upstream, not in the path.

**The real bug this exposed — worth fixing, not yet fixed**

`getCurrentUser` in `src/lib/auth.ts` has **no error handling**, and nearly
every page calls it. So a database blip does not degrade the site, it takes
down all of it — including the landing page, whose content barely needs the
database.

`getViewerPodcastState` already gets this right, and says so in its own comment:
*"Never throws: a database blip should leave the controls at their default, not
take down a page whose content came from the API."* `getCurrentUser` should
match.

Proposed: wrap the session lookup in `try/catch` and return `null` on a database
error. **Trade-off, which is why it wasn't done unilaterally:** during an outage
a signed-in user would render as signed-out rather than seeing a crash page.
That is a visible behaviour change, so it is Sasha's call.

**Files touched**

None. Three throwaway diagnostic scripts (`scratch-dbping*.mjs`,
`scratch-tlstest.mjs`) were written at the repo root so they could resolve
`node_modules`, then deleted.

**Follow-ups**

- **Decide on the `getCurrentUser` try/catch.** Until then, a sleeping database
  means a full-page runtime error on every route.
- If this recurs, the tell is `ECONNRESET` with a *consistent* multi-second
  delay. Ping the database directly before suspecting the network — and note
  that TCP reachability and an HTTPS check against the Neon host prove nothing,
  because Postgres is a separate port and a separate handshake.
- Related: [[database-is-shared-neon]] — this is the same cloud instance the
  collaborator uses, so a suspend affects both of you.


### 2026-08-28 — The full trending list links to episodes, by resolving on click

- **Branch:** `main`
- **Requested by:** Sasha — every link on the full trending page must go to the
  episode, not the show.
- **Status:** Complete.

**What changed**

- **`/episode/find?show=&title=`** — a page that renders nothing. It parses that
  one show's feed, matches the title, and redirects to the episode.
- **`getTrendingEpisodes` points unresolved entries at it** instead of the show
  page. Entries it *did* resolve at render time keep their real episode URL.
- `normalise` is exported as `normaliseEpisodeTitle`, so the resolver matches by
  the identical rule — a title that resolves at render must resolve on click.
- Dropped `TrendingEpisode.linksToEpisode`. Nothing read it, and after this its
  meaning was ambiguous: every entry reaches an episode now, just via two
  different routes.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/episode/find/page.tsx` | Added — resolve one episode, redirect |
| `src/lib/trendingEpisodes.ts` | Modified — deferred hrefs; exported normaliser; removed dead flag |
| `src/app/explore/trending-episodes/page.tsx` | Modified — comment now describes what it does |

**Why not just raise `MAX_FEEDS`**

Both CLAUDE.md and this log say don't, and the measurements are why: 100 entries
span ~40 shows, each a full RSS parse (~3.5s, single-threaded so they queue),
timing out past 280s. That constraint hasn't changed.

**Two shortcuts were re-tested and still fail.** The chart's `url` carries
`?i=<episode track id>`, so a batched
`lookup?id=<ids>&entity=podcastEpisode` looked promising — it returns
**resultCount 0**, for both the chart `id` field and the `?i=` value. The
episode *search* endpoint does return `episodeGuid`, but that needs one search
per entry, which is the same fan-out problem wearing a different hat.

So the cost was inverted rather than reduced: **one feed for the episode someone
actually opened**, instead of forty for a page they may only scroll past. It
also removes the concurrent-feed burst that made every trending link 404
yesterday.

The tradeoff is a redirect hop on click — 0.5–5.4s cold depending on feed size,
**418ms warm**, since `fetchPodcastFeed` caches the parse for an hour. Real
episode URLs would be better for sharing and indexing; that is the price of not
parsing forty feeds up front.

**Follow-ups**

- Verified: the page renders in **1.2s** with **100 of 100** entries pointing at
  an episode and **zero** plain show links. Six followed through to real episode
  pages. An unmatched title redirects to the show page (200, not a 404) and a
  junk show id 404s.
- Explore's 8-item row is unchanged — it still resolves at render and carries
  real episode URLs.


### 2026-08-27 — Trending episodes 404'd: a hiccup was being reported as "no such episode"

- **Branch:** `main`
- **Requested by:** Sasha — "the trending episodes have to actually lead to
  episodes".
- **Status:** Complete.

**What was wrong**

Every episode link on Explore 404'd. **The links were correct.** Checked
directly against the feeds: `5452adaffabf` is episode index **0** of The Daily,
`e9d6f1df404d` index 0 of Pardon My Take, `25c5d4847a26` index 0 of Up First.
The same URLs returned 200 minutes later with no code change.

`getEpisodeDetail` returned `EpisodeDetail | null`, and the page turned every
null into `notFound()`. That conflated two different things:

- **no episode has this key** — a dead link, correctly a 404
- **iTunes or the feed host didn't answer just now** — transient, and a 404
  tells the reader an episode that exists does not

Explore resolves up to twelve feeds concurrently to build that row, and the
burst was enough to make the next lookup fail. So the links Explore had *just*
produced were dead by the time anyone clicked one — the failure was most likely
where it hurt most. The 404s came back in ~150ms, far too fast to have fetched
anything, which is what gave it away.

This was the tradeoff recorded in yesterday's entry ("a feed being temporarily
unreachable also comes back null, and so 404s") as acceptable. It wasn't.

**What changed**

- **`getEpisodeDetail` returns a three-way `EpisodeLookup`** — `ok`,
  `not-found`, `unavailable` — instead of a nullable. Only a feed that was read
  successfully and contains no match is `not-found`.
- **The page 404s on `not-found` and throws on `unavailable`**, so an outage
  renders an error rather than claiming the episode doesn't exist. A wrong 404
  is worse than an error page: it is what a search engine deindexes on.
- **Two retries, ~250ms then ~600ms**, on the lookup and the feed fetch. Scoped
  to this path deliberately — the podcast page degrades to a placeholder and the
  list pages never touch a feed, so nowhere else turns a hiccup into a wrong
  answer.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/episodeDetail.ts` | Modified — `EpisodeLookup`, `withRetry`, three-way return |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — 404 only on `not-found` |

**Why not just retry and keep the nullable?**

Retrying makes the failure rarer; it cannot make it impossible. As long as
"unreachable" and "absent" share a return value, an outage will eventually be
reported as a dead episode. The retry is the reliability fix; the three-way
result is the correctness one, and only the second is load-bearing.

**Follow-ups**

- Verified: **all 8** trending episode links on Explore return 200 and one
  renders as the real episode ("A Historic Settlement Over Social Media
  Addiction", The Daily, Aug 27, 28m). A deliberately bogus key still 404s, so
  dead links are still visible. Spot-checked the full episode list and several
  show pages — all 200.
- `getPodcastDetail` still answers an unreachable API with its "Modern Wisdom"
  placeholder, the same class of lie this entry removes for episodes. Nothing
  links to it any more, but it is worth the same treatment.


### 2026-08-27 — Contact us opens a mail draft; the footer has no dead links left

- **Branch:** `main`
- **Requested by:** Sasha — "fix contact us, just add our email".
- **Status:** Complete.

**What changed**

- **`Contact us` → `mailto:podtracker13@gmail.com`.** It was the last
  `href="#"` in the footer.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/SiteFooter.tsx` | Modified — Contact us is a mailto |

**Why**

A `mailto`, not a contact form: nothing on this site can send mail, and a form
that silently went nowhere is worse than no form. It stays a plain `<a>` —
eslint's `no-html-link-for-pages` only objects to raw anchors pointing at
*routes*, and `next/link` has no business wrapping a `mailto`.

No `target="_blank"`, unlike the social marks. A `mailto` hands off to the mail
client rather than navigating, so a new tab would open and be left blank.

**The footer is now fully wired.** `document.querySelectorAll('footer a[href="#"]')`
returns **0** — About Us → `/about`, Contact us → the mailbox, Donate →
`/donate`, and the four social marks → the real accounts.

**Follow-ups**

- None for the footer. Remaining `href="#"` links elsewhere are the mock
  "Popular lists" and "See more" rows on Explore and the podcast/episode pages,
  all of which sit behind `HAS_COMMUNITY_DATA` and don't render.


### 2026-08-27 — Real social marks in the footer, linked to the accounts

- **Branch:** `main`
- **Requested by:** Sasha — swap the footer placeholders for Facebook, X,
  Instagram and TikTok, "as real as possible, just slightly grayer", then link
  them to the accounts.
- **Status:** Complete.

**What changed**

- **Four brand marks** as SVG icon components in `icons.tsx`: `FacebookIcon`,
  `XIcon`, `InstagramIcon`, `TikTokIcon`. Single paths on a 24×24 grid so they
  sit at the same optical weight beside each other, rendered at 18px (X at 17 —
  its mark is optically wider, and 18 made it read larger than the rest).
- **They were the letters `f`, `𝕏`, `▶` and `d`** — text stand-ins, and one of
  them was YouTube, which isn't on Sasha's list.
- **Linked to the real accounts**, opening in a new tab with
  `rel="noopener noreferrer"`.

| | |
| --- | --- |
| Facebook | `facebook.com/profile.php?id=61593536326155` |
| X | `x.com/PodTracker_13` |
| Instagram | `instagram.com/podtracker_13/` |
| TikTok | `tiktok.com/@podtracker_13` |

**Files touched**

| File | Change |
| --- | --- |
| `src/components/icons.tsx` | Added the four brand marks |
| `src/components/SiteFooter.tsx` | Modified — `SOCIALS` list drives the row; real hrefs |
| `src/app/globals.css` | Modified — `.footer-social a` carries the colour, not text styling |

**Why**

**"Slightly grayer" is done with `currentColor`, not baked into the icons.**
Every mark inherits its colour from `.footer-social a`, which is
`var(--text-muted)` — `#555555`, an **existing token**, so no new colour enters
the palette. They darken to `var(--text)` on hover, which the letters already
did. Brand colours were deliberately not used: Sasha wants them recognisable but
sitting back.

The row is driven by a `SOCIALS` array rather than four hand-written anchors, so
adding a fifth network or changing a URL is one line and can't get out of step
with its `aria-label`.

`aria-label` carries the network name on each link. A glyph announces nothing to
a screen reader, and the letters it replaced were no better.

**New tab**, unlike every other link on the site: these leave Podtracker
entirely, and a footer link that navigates away from the app loses whatever the
user was doing. Say so if you'd rather they open in place.

**Follow-ups**

- Verified all four render as SVGs at `rgb(85,85,85)` with the right hrefs,
  `target="_blank"` and `rel="noopener noreferrer"`, and confirmed visually in
  the footer.
- `Contact us` is still `href="#"` — the last placeholder in the footer.


### 2026-08-27 — About Us is its own page, and still part of the landing page

- **Branch:** `main`
- **Requested by:** Sasha — About Us is just the "What is Podtracker?" section,
  not the whole landing page. Make it a page of its own **as well as** part of
  the landing page.
- **Status:** Complete. Closes the limitation the previous entry left open.

**What changed**

- **`WhatIsPodtracker` extracted** to `src/app/WhatIsPodtracker.tsx` — the
  intro box and the four feature tiles, with the `features` array that only it
  used. It imports `landing.module.css`, so the styles stay in one place rather
  than being copied.
- **`/about`** renders that section alone, with `SiteNav` and `SiteFooter` like
  every other page. The landing page is the one page without a nav, and this
  isn't the landing page.
- **The landing page renders the same component** in the same slot. One source
  of truth, so the two cannot drift.
- **Footer `About Us` → `/about`**, replacing the `/#what-is-podtracker` anchor
  added earlier today.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/WhatIsPodtracker.tsx` | Added — the shared section |
| `src/app/about/page.tsx` | Added |
| `src/app/about/about.module.css` | Added — vertical padding only |
| `src/app/page.tsx` | Modified — renders the component; `features` moved out |
| `src/components/SiteFooter.tsx` | Modified — About Us → `/about` |

**Why**

**This is the fix for yesterday's limitation.** The anchor version only worked
signed out, because `/` redirects a signed-in user to `/home` and a fragment
never reaches the server, so that redirect could not be taught to make an
exception. A route anyone can open was the only option that works for both, and
it is what Sasha chose.

The section needed no layout wrapper: `.whatIsBox` and `.featuresGrid` already
carry their own `max-width` and `margin: 0 auto`, so `about.module.css` supplies
nothing but the vertical padding the landing page's neighbouring sections used
to give it.

`headingAs` defaults to `h2` and `/about` passes `h1`. On the landing page the
title is one section heading among four; on `/about` it is the page's only
heading, and a page with no `h1` is a real accessibility gap. Styling is
identical either way — `.sectionTitle` does the work.

`id="what-is-podtracker"` stays on the section. It is harmless on `/about` and
still anchors the landing page, so an existing `/#what-is-podtracker` link
carries on working.

**Follow-ups**

- Verified: `/about` renders the heading as `H1`, all four tiles, nav and footer
  present, and the footer's About Us resolves to `/about`. The landing page
  still shows all four sections in order with the section as `H2` and four
  tiles, so the extraction changed nothing there.
- `Contact us` and the four social links are still `href="#"`, as Sasha said
  he'd handle those.


### 2026-08-27 — Footer About Us points at "What is Podtracker?"

- **Branch:** `main`
- **Requested by:** Sasha — About Us in the footer should take you to the
  landing page's "What is Podtracker?" section, and Donate should do the same
  kind of thing.
- **Status:** Complete, with one limitation that needs a decision — see below.

**What changed**

- **`About Us` → `/#what-is-podtracker`.** It was `href="#"` and did nothing.
  The landing section carries that `id` now.
- **`Donate` already worked** (`/donate`, added with the donation page in
  `fdaa71d`) and is unchanged. It is also in the nav as of `e46922c`.
- Both are `next/link` rather than `<a>` now — eslint's
  `no-html-link-for-pages` rejects a raw anchor to a real route, and it is
  right to: client-side navigation is the point of having a router. `Contact us`
  and the four social links stay raw `<a href="#">`; they are placeholders
  Sasha said he would handle.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/SiteFooter.tsx` | Modified — About Us anchors to the landing section; both real links use `next/link` |
| `src/app/page.tsx` | Modified — `id="what-is-podtracker"` on the What-is section |

**Why**

Verified by clicking, not just by reading the href: from `/donate`, About Us
navigates to `/` and lands with the section's top at viewport `0`
(`scrollY: 903`). Hash scrolling across a client-side navigation is the part
that could plausibly have failed, so it was worth exercising.

**⚠️ It only works for signed-out visitors.** `src/app/page.tsx` opens with
`if (user) redirect("/home")`, so a signed-in user clicking About Us is bounced
to `/home` and never sees the section. **A fragment is never sent to the
server**, so that redirect has no way to know an exception is wanted — this is
not fixable inside the redirect.

The options, none taken because the page's design is Sasha's call:

1. An `/about` route rendering the same section, extracted into a shared
   component so there is one source of truth. Works for everyone.
2. Let `/` render for signed-in users instead of redirecting. Changes the
   signed-in home experience, so almost certainly wrong.
3. Leave it. The footer link is dead weight for signed-in users.

**Follow-ups**

- Pick one of the three above. Option 1 is the only one that actually works for
  everybody.
- `Contact us` and the four social links are still `href="#"`, as Sasha said
  he'd handle those.


### 2026-08-27 — Donate reachable from the nav, not just the footer

- **Branch:** `main`
- **Requested by:** Sasha — "make a section for it in the top right so that a
  user can just click to access it directly", about the `/donate` page pulled in
  from the collaborator's `fdaa71d`.
- **Status:** Complete.

**What changed**

- **A `Donate` link, last in `.nav-links`**, so it is the rightmost item in the
  nav. Added to **both** branches of `SiteNav` — signed in it follows Logout,
  signed out it follows Explore. A donation link that only appears once you have
  an account would defeat the point.
- The footer link stays. Its own comment said "move it if Sasha wants it more
  prominent"; having both is normal for a donate link, and the footer is where
  people look for it on other pages.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/SiteNav.tsx` | Modified — `Donate` at the end of both branches |

**Why**

Rendered as a **plain nav link**, identical to Home / Following / Explore. No
Figma frame covers a Donate nav item, so nothing was invented — no pill, no
accent colour. Say so if it should stand out; `.nav-cta` and `.nav-log-btn` are
the existing treatments for a nav item that should.

No `active` state was wired for it. The nav's `active` prop covers the three
main sections, and adding a fourth would mean editing the collaborator's
`donate/page.tsx` for a bold weight nobody asked for.

**Measured, because the nav has no responsive handling at all** — it is one flex
row, `gap: 24px`, no wrapping and no media query anywhere in `globals.css`. At
1280px the signed-in nav (the crowded branch) now uses **1075px of 1169px
available**, so it fits with ~94px to spare, and `nav.scrollWidth` does not
exceed `clientWidth`. Height is still 100px, per the design note.

**Follow-ups**

- **The nav will overflow below roughly 1200px**, and did before this too — one
  more item makes it slightly worse. There is no media query for `.site-nav`,
  so at narrow widths items squeeze rather than wrap or collapse. Worth a
  decision before launch; a mobile nav is a design question, not a code one.
- Verified logged out only, since the signed-in branch needs a session. The
  signed-in nav was measured by simulating it in the DOM and restoring it.


### 2026-08-27 — Donation page

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — a donation page styled like the
  rest of the site, well spaced, with $1 / $5 / $10 / $25 / $50 / $100 and a
  custom amount.
- **Status:** Complete as a page. **It does not take payments** — see below.

**What changed**

- `src/app/donate/page.tsx` — **new.** `/donate`. SiteNav + centred column +
  SiteFooter, the same shell as every other page.
- `src/app/donate/DonateForm.tsx` — **new.** Client component holding the
  selected amount.
- `src/app/donate/donate.module.css` — **new.**
- `src/components/SiteFooter.tsx` — a "Donate" link beside About Us / Contact
  us, so the page is reachable at all.

**No Figma frame covers this page, so nothing was invented**

Every value is lifted from `settings.module.css`, this app's existing centred
form page: the same 720px column, the same `padding: 40px 24px 80px`, the same
40px centred heading, the same field and status-message treatments. Colours are
documented tokens only — `--btn-primary-blue` for the selected amount and the
call to action, plus `--border`, `--text-muted`, `--hr`. **Raise the layout with
Sasha rather than treating it as settled.**

Six presets sit in a 3-column grid — two clean rows, so none is orphaned on a
half-empty row — with "Custom amount" spanning all three beneath.

**It deliberately does not pretend to take money**

No payment provider is wired up. Submitting shows, in the existing status-message
style: *"Payments aren't connected yet, so nothing has been charged."* A button
that silently does nothing reads as a broken checkout, and one that looked like
it charged would be worse. Connecting Stripe is separate work.

**Accessibility**

Real `<input type="radio">` elements, visually hidden with the same technique as
`.typedSrOnly` in `landing.module.css`, with the styled boxes as their labels —
so arrow-key navigation between amounts works and screen readers announce a
radio group. Focus stays visible via `:focus-visible` on the box, since the
input itself is hidden.

**Verified**

`/donate` returns 200; `tsc --noEmit` and `eslint` clean. Exercised in Chromium:
preset selection updates the button ("Donate $25"), Custom reveals the input and
keeps the button disabled until the value is valid, `7.5` renders as `$7.50`,
`0` and `999999` both disable it, submitting shows the not-connected message,
and ArrowRight from $1 moves to $5. Column centred at 720px with symmetrical
24px gutters; the page's own content causes no horizontal overflow at 1440,
1024, 768 or 390px.

**Follow-ups**

- **Payments are not connected.** The page captures an intent and nothing else.
- **Pre-existing, not caused by this page:** every page rendering `SiteNav`
  overflows horizontally below ~768px — `nav-links` by 20px at 768px, and
  `nav-search-wrap` by 398px at 390px. Reproduced identically on `/explore` and
  `/podcast/[id]`; the nav has no breakpoints at all. Left alone because the
  responsive design is Sasha's call, but the site is currently unusable on a
  phone.
- The copy ("built and run by a small team", and the not-a-charity line) is
  placeholder and needs checking before launch — the charity line especially, as
  it is a factual claim about the business.
- The link went in the footer because that leaves the nav untouched; move it if
  it should be more prominent.
### 2026-08-26 — The log/review popup carries a rating

- **Branch:** `main`
- **Requested by:** Sasha — put the rating right under the date in the review
  popup. Already rated: show it, adjustable from a dropdown. Not rated: "Add
  rating" in black PT Serif Caption, same dropdown.
- **Status:** Complete.

**What changed**

- **A rating row in `LogReviewPopup`, directly under the date.** Unrated it
  reads **"Add rating"** in `var(--text)` and `--font-display` (PT Serif
  Caption), exactly as asked. Once set it becomes the tier in its own colour,
  in the Londrina face `.rating-label` gives every tier label on the site. The
  same menu opens either way.
- **`GET /api/rate?externalId=&episodeKey=`** — the viewer's current rating, so
  the popup opens showing a rating already given.
- **Submitting saves both.** `/api/log` already accepted a `tier` and wrote the
  `LogEntry` snapshot plus an upserted current rating in one transaction, so no
  second request was needed — the popup just stopped sending `null`.
- **"No rating"** appears in the menu once a tier is picked. Logging without
  judging is explicitly allowed, so a rating chosen by accident has to be
  removable before submitting.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/LogReviewPopup.tsx` | Modified — rating row, tier menu, sends `tier` |
| `src/app/api/rate/route.ts` | Added `GET` — current rating, read-only |
| `src/components/RatingWidget.tsx` | Modified — "Didn't Finish" added; colour/class moved onto the tier list |
| `src/lib/viewerState.ts` | Modified — `DIDNT_FINISH` maps to a tier key instead of null |
| `src/app/podcast/[id]/podcast.module.css`, `src/app/podcast/[id]/episode/[epId]/episode.module.css` | Modified — `.micBtn.ratedDidnt` |

**Why**

**The `GET` deliberately does not call `ensurePodcast` / `ensureEpisode`.** Those
materialise rows and exist for writes; calling them here would create a
`Podcast` row every time someone merely opened the popup. A show that was never
rated has no row, which is simply `tier: null`. Verified: hitting the endpoint
with a nonexistent id left the table at 19 podcasts and created nothing.

**The rating is fetched, not passed in.** Only the podcast page loads one
server-side (`viewerState.tier`), in the UI-key shape rather than the enum, the
episode page loads none, and `/log` picks its target in the browser. One path
avoids three shapes drifting apart. The cost is that the row reads "Add rating"
for the length of a local fetch before showing an existing rating.

**"Didn't Finish" is now settable, in both controls** (Sasha, asked for straight
after seeing the first version). It was in the enum, the landing page's "Ratings
explained" legend and the profile's rating distribution, but **nothing on the
site could set it**, so it was an unreachable tier. Added to `RatingWidget` and
to the popup together — one without the other would mean a rating you can set in
one place and not the other.

Three things had to move with it, none obvious from the list itself:

- `.micBtn.ratedDidnt` in **both** `podcast.module.css` and
  `episode.module.css`, or a "Didn't Finish" rating leaves the mic uncoloured.
- `viewerState.API_TO_TIER`, which mapped four tiers and fell through to `null`
  — so an existing `DIDNT_FINISH` rating would have rendered the mic as unrated.
- `RatingWidget`'s colours, which were two nested ternary chains ending in
  "…otherwise highly-recommend". A fifth tier would have silently come out pink.
  Colour and CSS class now live on the tier list itself.

**Follow-ups**

- Verified logged out on the podcast page: the popup opens, the rating row sits
  under the date, unrated renders `rgb(17,17,17)` in `PT Serif Caption`, picking
  a tier switches it to that tier's colour in Londrina via `.rating-label`, and
  "No rating" returns it. Both menus list all five tiers at exactly the design
  system's values, and the mic fill follows `--didnt-finish`. **Not** verified:
  that submitting persists the tier — that needs a session.


### 2026-08-26 — "+ Log podcast" works: search, pick, review popup

- **Branch:** `main`
- **Requested by:** Sasha — the nav's Log podcast button does nothing useful.
  Send the user to a search bar, then show the same popup writing a review
  opens. **Corrected mid-task:** the first build used the nav's search bar; he
  asked for the Next listening one instead, so that both shows and episodes are
  reachable.
- **Status:** Complete.

**What changed**

- **`/log`** — new page. Login-gated (a log belongs to a user), a heading, and
  a search bar. Picking a result opens the review popup.
- **The nav button points at `/log`** instead of `/explore`. It used to dump you
  on Explore to go find a show and log from its own page.
- **`LogReviewPopup` extracted from `ReviewWidget`.** Sasha asked for *the same*
  screen, so it is literally the same component rather than one built to match.
  `ReviewWidget` is now just the button that opens it, and lost its unused
  `styles` prop (which was the long-standing eslint warning).
- **The search is `AddPodcastsBar` — the Next listening bar — in a new pick
  mode.** Given an `onSelect`, it hands the chosen item back instead of posting
  it anywhere; without one it behaves exactly as it does on Next listening and
  on a list page. It also takes a `placeholder` now.

**Why the nav's search bar was the wrong one.** The first attempt used
`SearchBox`, which was the literal reading of "copy it from the nav bar". But
the nav search only surfaces episodes once a query reaches past a show's name —
type "joe rogan" and you get the show with no way to reach its episodes, because
it has no scope control. The Next listening bar carries All media / Shows only /
Episodes only, so both kinds are always reachable, which is what "both shows and
episodes" needs. `SearchBox` was reverted to exactly what it was.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/log/page.tsx` | Added — login-gated shell |
| `src/app/log/LogClient.tsx` | Added — search → popup |
| `src/app/log/log.module.css` | Added |
| `src/components/LogReviewPopup.tsx` | Added — the popup, extracted verbatim |
| `src/components/ReviewWidget.tsx` | Rewritten as the button; `styles` prop dropped |
| `src/components/AddPodcastsBar.tsx` | Modified — optional `onSelect` pick mode and `placeholder` |
| `src/components/SiteNav.tsx` | Modified — Log podcast → `/log` |
| `src/app/podcast/[id]/page.tsx`, `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — dropped the `styles` prop from `ReviewWidget` |

**Why**

**Shows and episodes are both loggable.** Picking an episode logs the episode;
picking a show logs the show. `/api/log` already accepted either, so the whole
cost was choosing a search bar whose scope control makes both reachable —
logging *which episode* is the point of a diary.

**After a successful save the page goes to the user's diary.** Not specified.
The popup's own behaviour is to close, which on a podcast page leaves you where
you were, but here would leave you staring at an empty search box as though
nothing had been saved. The diary is the canonical list of logs, so it shows the
entry just written.

**Follow-ups**

- **Not click-tested logged in** — `/log` redirects to `/login` without a
  session, and `AddPodcastsBar` only renders for an owner, so neither could be
  seen logged out. Verified instead: the page compiles and redirects, the
  podcast page's "Add Log / Review" still opens the popup after the extraction
  (date, Change date, Submit all present, clicked), `/api/search?scope=episodes`
  returns JRE's episodes for "joe rogan" — the thing the scope control exists to
  reach — and the Next listening and list pages still render with the modified
  bar. `tsc` clean, `eslint` down to one pre-existing warning.
- The popup still captures **no rating** — logs written from it store
  `tier: null`. Unchanged behaviour, and Sasha's rule is that a rating isn't
  required to log, but it means the log flow can't set one.


### 2026-08-26 — INCIDENT: every dynamic route 404'd (my fault, no code damage)

- **Branch:** `main`
- **Status:** Resolved. No source change was involved either way.

**What happened**

Static routes (`/`, `/explore`, `/login`) kept serving 200 while **every
dynamic route 404'd** — `/podcast/[id]`, `/user/[username]`, `/list/[id]`,
`/review/[id]`, including pages that had rendered minutes earlier and pages
containing no `notFound()` call at all.

**Cause: three `next dev` servers running against one `.next` directory.** The
original dev server had been running since 12:09. Chasing what looked like a
dead database connection, I ran `preview_start` twice more, which launched two
further `next dev` processes **in the same project directory** (ports 55994 and
50936). Turbopack's build output is not safe to share — they wiped each other's
route manifests. `.next/server/` and `app-paths-manifest.json` were simply gone,
which is exactly "static routes work, dynamic ones 404".

The `.next/_events_<pid>.json` files are the tell: three of them, two stamped
18:48, one per concurrently running server.

**The misdiagnosis that led there.** DB-backed pages started 404ing while the
database itself verified healthy from a script, so I read it as the dev server
holding dead Neon connections. It was already the manifest corruption; the
correlation with "DB-backed" was really "dynamic route".

**Fix**

Killed all three Next processes, deleted `.next` (gitignored build output),
started one server. Verified afterwards: `/podcast/360084272`,
`/user/Alexkny08`, `/list/…`, `/review/…` all 200; `/following` redirects to
`/login`; real episode pages 200 and an unresolvable key still 404s, so the
previous commit's behaviour is intact.

**No code was damaged.** `git status` was clean throughout — every source change
this session was already committed and pushed, and `tsc` and `eslint` were clean
before, during and after.

**Rule to keep**

**Never start a second dev server in this project.** If port 3000 is taken, that
server *is* this project's server — reuse it, or kill it and start one. Do not
work around a busy port with `autoPort` or a second instance; two Next dev
processes sharing `.next` corrupt each other. If pages start 404ing for no
reason, count `.next/_events_*.json` before debugging anything else.

**Follow-ups**

- The dev server was restarted from scratch, so the first hit on each route
  recompiles and is slow (`/explore` took 13.6s cold). Normal.


### 2026-08-26 — Unresolvable episodes 404 instead of faking one

- **Branch:** `main`
- **Requested by:** Sasha — 404 rather than the placeholder, and audit the site
  for anything clickable that lands on a placeholder.
- **Status:** Complete.

**What changed**

- **`getEpisodeDetail` returns `EpisodeDetail | null`** and the episode page
  calls `notFound()`. `placeholder()` — the fabricated "Inside Modern Politics
  – Ezra Klein" episode — is deleted, along with `EpisodeDetail.isLive`, which
  existed only to flag it.
- Null now comes back for all four unresolvable cases: a non-numeric show id
  (legacy slugs), a show with no feed, an unparseable feed, and a key matching
  nothing in the feed.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/episodeDetail.ts` | Modified — returns null, `placeholder()` and `isLive` deleted |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — `notFound()` on null |

**Why**

Verified: `/podcast/1322200189/episode/89db86107635` (real) → 200;
`/podcast/1322200189/episode/<cuid>`, `/podcast/modern-wisdom/episode/1109`
and the old `/podcast/the-joe-rogan-experience/episode/1109` → **404**, and the
string "Ezra Klein" no longer appears in any of them.

**The one thing lost:** a feed being temporarily unreachable also 404s, so an
outage reads as "no such episode". Accepted deliberately — the alternative was
inventing an episode, and a 500 is no more useful to a reader. `getEpisodeList`
still degrades to an empty list rather than 404ing, since a show with a broken
feed is still a real show.

**Site audit — anything clickable that lands on a placeholder**

Footer links (About Us, Contact us, socials) excluded at Sasha's request.

*Reachable today — 2:*

1. **`/podcast/[id]` "All episodes →"** (`page.tsx:212`) is `href="#"` and
   always renders. It duplicates the "Full episode list" button above it, which
   works — so the fix is to point it at `/podcast/${podcast.id}/episodes` or
   drop it.
2. **The profile's external link** (`user/[username]/page.tsx:339`) renders the
   user's `externalLink` text inside `href="#"`. Neither account has one set
   today, so nothing shows; it appears the moment anyone saves one in Settings.

*Not reachable by clicking, but present:*

3. **`podcastDetail.placeholderDetail()`** is the show-level twin of the
   episode one just removed: any `/podcast/<non-numeric-id>` renders a
   fabricated "Modern Wisdom" page by Chris Williamson. Nothing links to that
   shape any more — Similar podcasts was removed 2026-08-20 — so it is only
   reachable by typing a URL. Same argument for 404ing it; left alone because
   it is Sasha's call.
4. **`/person/[slug]`** is entirely mock (`lib/creators.ts`) and its links point
   at legacy slugs (`/podcast/modern-wisdom`, `/podcast/rewatchables`, …) which
   land on the show placeholder above. Nothing links into person pages.
5. **The `sasha` demo branch** in `/user/[username]` is dead code — `/user/sasha`
   404s, because `sasha` is not a database user, so the branch and its `href="#"`
   and `/podcast/modern-wisdom` links never execute.

*Gated behind `HAS_COMMUNITY_DATA` — inert now, live dead-ends the day it flips:*

- Explore: two "See more →" links
- Podcast page: "MORE" on a review, the Popular Lists cards, "See all reviews",
  "See all lists"
- Episode page: "MORE" on a review, the Popular Lists cards, two "See More"
  buttons

Verified clean: `/`, `/home`, `/explore`, `/genres` have no non-footer dead
links. `/home` is 50 lines now — the mock feed and its demo branch are gone, so
CLAUDE.md's "Feed content is mock" note is stale.

**Follow-ups**

- Items 1 and 2 above are Sasha's to fix; 3 is a decision.
- **The dev server on port 3000 lost its database connection mid-session** —
  every DB-backed page started 404ing while the database itself was verified
  healthy from a script. It belongs to another chat session and could not be
  restarted from here; starting one on another port worked but the browser pane
  refuses to navigate to non-3000 localhost ports. So the audit's DB-backed
  pages (`/user/…`, `/list/…`, `/review/…`) were checked by reading the code
  rather than clicking. Restarting the dev server clears it.


### 2026-08-26 — Logged episodes linked to the Ezra Klein placeholder

- **Branch:** `main`
- **Requested by:** Sasha — the second thing he logged opened "the Ezra Klein
  thing" instead of the episode. Asked whether that was a mistake. It was.
- **Status:** Complete.

**What changed**

**Four pages built episode routes out of database cuids.** The route is
`/podcast/<iTunes id>/episode/<hashed feed guid>`; these passed
`LogEntry.episodeId` or `Episode.id` — a cuid — as the episode segment. That
matches no episode in any feed, and `getEpisodeDetail` answers an unmatched key
with `placeholder()`, which is **"Inside Modern Politics – Ezra Klein"**. So the
link didn't error. It rendered a different, plausible-looking episode.

- `src/app/review/[id]/page.tsx` — `${entry.episodeId}`
- `src/app/user/[username]/diary/page.tsx` — `${entry.episodeId}`, and
  `${entry.podcastId ?? entry.episode?.podcastId}` for the show, also a cuid
- `src/lib/userRatings.ts` — `${r.episode.id}`, so every rated episode on the
  ratings page had it too
- `src/app/user/[username]/page.tsx` — a different failure: it hashed the guid
  correctly but read the show from `entry.podcast`, which is **null on an
  episode log**, and its query didn't include `episode.podcast`. `href` came out
  null, so the listening card silently stopped being a link at all.

**`episodeHref(showExternalId, episodeGuid)` in `src/lib/episodeKey.ts`** now
builds it in one place. Four sites getting the same thing wrong independently is
the argument for it. It falls back to the show page when the guid is missing and
returns null when there is no show, so callers handle "nothing to link to"
explicitly instead of emitting `/podcast/undefined/...`.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/episodeKey.ts` | Added `episodeHref` |
| `src/app/review/[id]/page.tsx` | Modified — uses `episodeHref` |
| `src/app/user/[username]/diary/page.tsx` | Modified — includes `episode.podcast`; uses `episodeHref`; renders unlinked when there is no route |
| `src/app/user/[username]/page.tsx` | Modified — includes `episode.podcast`; show id falls back to the episode's show |
| `src/lib/userRatings.ts` | Modified — uses `episodeHref` |

**Why**

Verified against the real log entry. `Alexkny08` logged Crime Junkie's
"MYSTERIOUS DEATH OF: Alyssa Romine-Olson":

- before: `/podcast/1322200189/episode/cmtaeh5t9000eg0y28ywj3pox` → placeholder
- after: `/podcast/1322200189/episode/89db86107635` → the real episode, August
  24 2026, 56m, real description

`/review/cmtaeh5wh000fg0y252m2znee` now points its cover and title at that
route.

**Follow-up worth a decision: `placeholder()` in `episodeDetail.ts` is what hid
all of this.** It exists so the legacy hardcoded slugs still linked from
"Similar podcasts" render something instead of 500ing, and it is deliberate and
documented. But it answers *any* unrecognised episode key with a fabricated
Ezra Klein episode, so a broken link looks like a working one — four of them
survived in the codebase because nothing ever failed visibly. A 404 for a key
that matches nothing in a live feed would have surfaced these immediately.
Not changed here, because it is load-bearing for those legacy links and
narrowing it is Sasha's call.

**Follow-ups**

- The placeholder-vs-404 decision above.
- The ratings page fix (`userRatings.ts`) was verified by the same key
  arithmetic as the others but not opened in a browser — it needs a session.
- No per-show favourite remove control, unchanged from the previous entry.


### 2026-08-26 — Following shows what you follow, and Add Favorites writes

- **Branch:** `main`
- **Requested by:** Sasha — shows he follows weren't appearing on `/following`;
  the shows in the Add Favorites popup should actually be added, and picking one
  should auto-follow it.
- **Status:** Complete.

**What changed**

- **`/following` reads `PodcastFollow`.** It used to branch on
  `db.favorite.count()` and then render `FollowingGrid`, which was **twelve
  hardcoded shows**. Both halves were wrong at once: the branch asked about
  favourites, and the populated state showed shows the user had nothing to do
  with. Confirmed against the database — Sasha followed three shows and had
  zero favourites, so the page showed "No Favorites…" no matter what he
  followed.
- **`FollowingGrid` takes its shows as a prop** and only lays them out. "See
  More" now appears only when there are more than eight.
- **The Add Favorites popup writes.** Its cards were `<button>`s with no
  `onClick`. They post to `/api/favorites`; the panel stays open so several can
  be picked, added covers dim and take a tick, and closing refreshes the page
  behind so what was just added is there.
- **Favouriting follows.** `/api/favorites` now writes `Favorite` **and**
  `PodcastFollow` in one transaction. DELETE removes both.
- **`/api/favorites` takes an `externalId`.** It used to take a database
  `podcastId`, which no client ever has — the browser only ever sees iTunes ids
   — so it was uncallable from anywhere. It runs `ensurePodcast` itself now,
  exactly like `/api/follow`.
- **The picker stays reachable when the grid is populated**, mirroring "Create
  list" on the profile's lists tab. Without it, adding one show removed the only
  way to add a second.
- `CLAUDE.md` updated: the `/following` row in Build status, the "Following
  empty state can't render" note, the two "favorites code is unused" gaps, the
  "Add to list / Add to next listening never worked" gap, and the now-done
  "Wire `/following` to the favorite table" next step.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/following/page.tsx` | Modified — reads `PodcastFollow`, branches on it, keeps the picker reachable |
| `src/app/following/FollowingGrid.tsx` | Modified — takes `shows`; the twelve hardcoded shows are gone |
| `src/app/following/following.module.css` | Modified — `.addRow` |
| `src/app/api/favorites/route.ts` | Modified — `externalId` + `ensurePodcast`; favourite and follow together |
| `src/components/AddPodcastsPopup.tsx` | Modified — cards add, with tick / busy / error states |
| `src/components/addPodcastsPopup.module.css` | Modified — `.addedBadge`, `.addingBadge`, `.error` |
| `src/components/AddPodcastsButton.tsx` | Modified — refreshes the page on close |
| `CLAUDE.md` | Modified — statements this made false |

**Why**

**`/following` lists follows, not favourites.** CLAUDE.md's next-step said to
wire it to the `favorite` table; Sasha's instruction here supersedes that, and
it is the reading that makes his three asks consistent — a show followed from a
podcast page has to appear, and a show added through Add Favorites has to appear
too, which is why favouriting follows. The `Favorite` row is still written, so
"things I picked as favourites" stays separable from "everything I follow" if
that distinction is ever wanted; nothing reads it today.

DELETE removes the follow as well as the favourite. Removing only the favourite
would leave the show sitting on the one page either row feeds, which reads as
the button not working.

The popup does not close on a pick. The point of a 48-cover grid is choosing
several, so the panel stays and the picked covers mark themselves instead.

**Follow-ups**

- **Not click-tested logged in.** Verified without a session: `/following`
  still redirects to `/login`, `/api/favorites` 401s, and the page's query and
  mapping were run against the real database — `Alexkny08` gets one card
  (The Joe Rogan Experience), `alexanderknysh` gets two (The Daily, JRE), all
  with covers and valid hrefs. All twelve ids in Apple's chart resolve through
  the iTunes lookup `ensurePodcast` uses, so every popup card can be added.
- **No per-show remove.** `AddFavoriteButton.tsx` / `FavoriteCard.tsx` still
  hold that logic unused. Unfollowing from a podcast page takes a show off
  `/following`, but leaves any `Favorite` row behind — the only asymmetry left.
- The popup's shows are Apple's top 48. There is no search in it, so anything
  outside the chart has to be followed from its own page.


### 2026-08-26 — "Add to list" works: a dropdown picker, not a page

- **Branch:** `main`
- **Requested by:** Sasha — make "Add to list" open a dropdown of the user's
  lists, each looking like the Popular Lists row in his Figma. Explicitly **not**
  a new page: "don't make it open a new tab, rather a dropdown menu with the
  same list type as the search bar".
- **Status:** Complete.

**What changed**

- **`AddToListButton`** replaces the handler-less `<button>` on both the
  podcast page and the episode page. It opens a dropdown of the viewer's own
  lists; picking one POSTs to `/api/lists/items`. Click-away and Escape close
  it, the same as the search and "Add podcasts…" menus.
- **Each row is the Figma's list row** — circular avatar, title over author
  name, and an overlapping stack of the first four covers with a `+N` when
  there are more. `addToList.module.css` mirrors `.listCard` / `.listGallery`
  from `podcast.module.css` so the same list reads the same wherever it appears.
- **`GET /api/lists`** returns the viewer's lists shaped for that row. It
  excludes `isWatchlist`, so Next listening never appears as something to add
  to — it has its own button immediately to the right.
- Three states beyond the list itself: `Loading…`, a **log-in link** when there
  is no session (the endpoint answers `{ loggedIn: false }` rather than 401,
  because not being signed in isn't an error here), and **"No lists yet.
  Create one."** when the user has none. A "Create a new list" row sits at the
  bottom when they do.
- After a successful add the cached lists are dropped, so the next open
  refetches rather than showing a cover stack and count from before the add.

**Files touched**

| File | Change |
| --- | --- |
| `src/components/AddToListButton.tsx` | Added — the picker |
| `src/components/addToList.module.css` | Added — dropdown and row styles |
| `src/app/api/lists/route.ts` | Added `GET` — the viewer's lists with covers |
| `src/app/podcast/[id]/page.tsx` | Modified — uses the picker; dropped the now-unused `PlusIcon` import |
| `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — same, passing `episodeKey` |

**Why**

`owner` is returned **once at the top level**, not repeated on every list row.
`User.avatarUrl` holds a base64 data URI — Sasha's is ~91KB — so putting it on
each row would have multiplied the response by the number of lists for no
reason. The lists are always the viewer's own, so one owner is all there is.

The lists are fetched on **first open**, not on mount. Most visitors never press
this button, and when they do the lists need to be current rather than as of
page load.

There is no "already in this list" marking on the rows. It would mean resolving
`externalId` (and, for an episode, the hashed guid) to a stored row on every
open, and the POST already answers `alreadyThere`, which the picker reports as
"Already in <list>." Worth adding if it turns out people click blind.

**Follow-ups**

- **Not click-tested logged in** — the picker was exercised logged out (opens
  on both pages, offers the log-in link, closes on Escape) and `GET /api/lists`
  returns `{ loggedIn: false, lists: [] }`. The row rendering was checked
  against the real data behind it: `shows I listen to` has six items, **all six
  with real cover URLs**, and its owner resolves to "Sasha". Signing in and
  adding one thing would confirm the last step.
- **A list still can't be emptied.** No remove control on `/list/[id]`, the
  same as Next listening.
- Rows show the owner's own name on every line, which is right for a picker of
  your own lists but would need rethinking if lists ever become collaborative.


### 2026-08-26 — All media menu on the list page, and the write path VERIFIED

- **Branch:** `main`
- **Requested by:** Sasha — put the All media / Shows only / Episodes only
  menu on the list page itself, defaulting to All media.
- **Status:** Complete.

**What changed**

- **`/list/[id]` got the `FilterMenu`** — the same component as Next listening
  and the ratings page, `param="media"`, defaulting to "All media" and opening
  to Shows only / Episodes only. Selection lives in the query string, so a
  filtered list is a linkable URL.
- `.addRow` became `.controlsRow`: a three-column grid with the filter on the
  left and the "Add podcasts…" bar centred, matching Next listening's control
  row. Anyone can filter; only the owner sees the bar.
- `ListDetailClient` takes `totalCount` alongside the already-filtered `items`,
  so an empty grid can say **"Nothing matches that filter."** rather than
  "Nothing in this list yet." The count reflects the filter, as on Next
  listening.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/list/[id]/page.tsx` | Modified — reads `?media=`, filters by kind, renders `FilterMenu` |
| `src/app/list/[id]/ListDetailClient.tsx` | Modified — `totalCount` prop, filter-aware empty message |
| `src/app/list/[id]/list.module.css` | Modified — `.addRow` → `.controlsRow` + `.addSlot` |

**Why**

The filter menu went in the control row rather than the count/description/sort
row below it, so that row keeps the three-column layout the Figma gives it.
That also puts the filter in the same place it sits on Next listening.

Filtering happens on the server, from the query string, rather than in
`ListDetailClient` state — it costs nothing (the items are already loaded) and
it makes a filtered view shareable, which is the same reasoning `FilterMenu`
was built on for the profile's rating distribution.

**The two previous entries' open follow-up is now closed.** Sasha created
`shows I listen to` while this was being built, and it is in Postgres:
description set, five shows added through the Create List form, and
**`#909 - Bill Burr` — a 2017 episode — appended at position 6 through the
"Add podcasts…" bar on the list page**. That single row proves the whole chain
end to end: the new iTunes episode search found it, `ensureEpisode` matched its
guid against JRE's feed, and the `ListItem` write succeeded. Nothing in the
write path is unverified any more.

**Follow-ups**

- **"Add to list" on the podcast and episode pages is still a handler-less
  `<button>`.** `/api/lists/items` is what it should call, with a list picker
  in front of it — and that picker must exclude `isWatchlist` lists.
- **A list still can't be emptied.** No remove control on `/list/[id]`, same as
  Next listening. The trash icons on the Create List page only edit client
  state before submit.
- The nav search and `/search` page still have no scope control — they get
  episodes via the progressive rule only.


### 2026-08-26 — Search finds episodes, so lists can hold them

- **Branch:** `main`
- **Requested by:** Sasha — lists can't hold episodes because search only
  returns shows. His rule: results stay shows until the query reaches past a
  show's name ("joe rogan" gives the show, "joe rogan bill burr" gives the
  episodes), plus a Shows only / Episodes only control on the add bars.
- **Status:** Complete, except the logged-in click-through — see Follow-ups.

**What changed**

- **`searchEpisodes` in `podcastApi.ts`** — iTunes
  `search?media=podcast&entity=podcastEpisode`. **This is not the dead end the
  2026-08-21 entry warns about.** That one was `lookup?entity=podcastEpisode`
  on *chart* episode ids, which returns resultCount 0. `search` is a different
  endpoint and works.
- **The reason it works at all:** every result carries `collectionId` (the
  show's iTunes id) and `episodeGuid` — **and that guid is byte-identical to the
  one in the show's own RSS feed**. Verified: JRE #2542 is
  `d0eed536-9b6e-11f1-91e1-87ba07d621a5` from both, and
  `episodeKeyFromGuid` on it gives `0f850eb2cb4a`, the same key already stored
  in Postgres from the feed path. So a search result routes straight to
  `/podcast/[id]/episode/[epId]` and `ensureEpisode` finds it with **no feed
  parsing and nothing to reconcile**.
- **`SearchItem` is now a union** of `PodcastSearchItem | EpisodeSearchItem`.
  Both keep `id` / `title` / `cover`, and `hrefForSearchItem` and
  `subtitleForSearchItem` handle both, so the nav typeahead and `/search`
  gained episodes **without either file changing**.
- **`queryReachesPastShowName` is the show-then-episodes rule.** Apple's *show*
  search won't make the distinction — it returns The Joe Rogan Experience for
  "joe rogan bill burr" just as happily as for "joe rogan" — so the split is
  decided here: if any meaningful word in the query is absent from the top
  show's name, the episode search runs. Filler words ("the", "podcast",
  "show"…) don't count. No show match at all also means episodes, since they're
  the only thing left to offer.
- **Scope control** on both add bars and the Create List dropdown: All media /
  Shows only / Episodes only, forcing either kind. It sits inside the dropdown,
  above the results — see Why.
- Episodes are addable to lists and Next listening; `/api/lists`,
  `/api/lists/items` and `/api/next-listening` already took `episodeKey`, so
  only the clients needed to send it. `/api/lists` now returns `failedIndex`
  so the form can name an item it couldn't resolve.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/podcastApi.ts` | Added `ItunesEpisodeResult` and `searchEpisodes` |
| `src/lib/search.ts` | Rewritten — `SearchItem` union, `SearchScope`, `queryReachesPastShowName`, episode href/subtitle |
| `src/app/api/search/route.ts` | Modified — accepts `scope` |
| `src/components/useSearchResults.ts` | Modified — `scope` argument |
| `src/components/AddPodcastsBar.tsx` | Modified — scope control, episode results, adds by show id + episodeKey |
| `src/components/addPodcastsBar.module.css` | Modified — `.scopeRow`, `.scopeButton`, `.scopeActive`, `.noResults` |
| `src/app/list/create/CreateListClient.tsx` | Modified — scope control, episode items, names the item that failed to resolve |
| `src/app/list/create/createList.module.css` | Modified — same scope-control styles |
| `src/app/api/lists/route.ts` | Modified — returns `failedIndex` on an unresolvable episode |

**Why**

The alternative was scoping episode search *within* a matched show — take
"joe rogan", find JRE, then search its feed for "bill burr". It was rejected
once the iTunes endpoint proved out: it needs no feed parse (JRE's feed is
2,743 episodes and ~3.5s to parse cold), and it finds episodes across shows,
which the scoped version can't. "huberman sleep" returning Huberman Lab's sleep
episodes only works because the search is global.

The two searches run **sequentially, not in parallel**, because the residual
check needs the top show first. That means the episode call is skipped entirely
for a plain show query — the common case — at the cost of one extra round trip
when episodes are wanted. Both are cached by Next for an hour.

One show slot is kept when episodes take over, so a query naming a show never
makes the show itself unreachable. Two slots were tried first and ate too many
episode rows out of a six-row dropdown.

The scope control sits **inside the dropdown**, not beside the input, because
the Next listening page already carries an "All media" `FilterMenu` chip in that
same row — filtering the grid, not the search — and two near-identical chips
side by side would read as one control.

**Follow-ups**

- **Not click-tested logged in:** adding an episode through the "Add podcasts…"
  bar or the Create List form. Verified logged out: `/api/search` across all
  three scopes, the show-then-episode rule on Sasha's own examples, the nav
  typeahead returning episodes, `/search` rendering them, and a searched
  episode link opening a real episode page (`#1575 - Bill Burr`, Dec 7 2020)
  for an episode that was never in the database.
- **Truncated feeds are a theoretical failure, not an observed one.** A show
  can drop old episodes from its RSS while Apple still indexes them, and
  `ensureEpisode` would then refuse. Checked JRE (2,743 in feed, back to 2009),
  Monday Morning Podcast (1,414), Huberman Lab (435) and The Daily (**58**,
  back only to Oct 2021): across every search tried, **zero** results were
  missing from their feed — Apple appears not to index what the feed no longer
  carries. The Daily's search results were all from the last two days. If it
  does happen, the create form now names the title to remove.
- **Adding an episode is slower than adding a show.** `ensureEpisode` fetches
  and parses the show's whole feed, ~3.5s cold for JRE. Creating a list with
  several episodes from different shows resolves them one at a time. Worth
  watching if list creation starts feeling slow.
- The nav search and `/search` page have **no** scope control — they got
  episodes but not the toggle. Add one if the progressive rule proves too
  blunt there.


### 2026-08-26 — Lists are real: the Joe Rogan mockup is gone

- **Branch:** `main`
- **Requested by:** Sasha — lists must stop landing on the Joe Rogan mockup;
  make a list work like Next listening (same "Add podcasts…" bar), with the
  Create List page as the first step when you press add list.
- **Status:** Complete, except the logged-in click-through — see Follow-ups.

**What changed**

- **`/list/[id]` renders from Postgres.** It used to serve one hardcoded mock,
  the "Joe Rogan- MMA Show" list, for *every* id — which is why creating a list
  appeared to work and then dropped you on somebody else's. An id that isn't a
  real list now 404s. `src/lib/jreMmaShowEpisodes.json` (590 lines of curated
  mock) is deleted.
- **Creating a list actually creates one.** `CreateListClient.handleSubmit` was
  a comment saying "no backend wired up yet" followed by
  `router.push("/list/joe-rogan-mma-show")`. It now POSTs the whole form to the
  new `/api/lists` and lands on the list it just made.
- **The owner gets the "Add podcasts…" bar on their own list**, so adding to a
  list after creating it means opening the list — the same gesture as Next
  listening. `AddPodcastsBar` took `endpoint` / `extraBody` / `collectionName`
  props for this; its default is unchanged, so Next listening's call site
  didn't move.
- **One shared item mapper.** `toListItemViews` in the new `src/lib/lists.ts`
  shapes `ListItem` rows for both a curated list and Next listening, so the
  hashed-guid episode-route gotcha only has to be right once. `appendListItem`
  likewise now backs both `/api/lists/items` and `/api/next-listening`.
- **Two bugs the above exposed, fixed:** the profile's Your lists tab queried
  `db.list.findMany({ where: { userId } })` with no `isWatchlist` filter, so
  Next listening showed there as a list the user made — the exact thing the
  schema comment says must never happen. And its per-list count read
  "N episodes" for lists that are mostly whole shows.
- **The mock "Popular Lists" cards** on Explore and the podcast/episode pages
  pointed at the deleted mockup; they are `href="#"` now. All three sit behind
  `HAS_COMMUNITY_DATA`, which is `false`, so nothing visible changed.

**Files touched**

| File | Change |
| --- | --- |
| `src/lib/lists.ts` | Added — `toListItemViews`, `getListForView`, `appendListItem` |
| `src/lib/nextListening.ts` | Modified — reuses `toListItemViews`; `NextListeningItem` is now an alias of `ListItemView` |
| `src/lib/jreMmaShowEpisodes.json` | Deleted — the mock list's data |
| `src/app/api/lists/route.ts` | Added — POST creates a list with its items |
| `src/app/api/lists/items/route.ts` | Added — POST adds one show/episode to an existing list |
| `src/app/api/next-listening/route.ts` | Modified — its inline dedupe-and-append is now `appendListItem` |
| `src/app/list/[id]/page.tsx` | Modified — real data, 404 on unknown id, watchlist redirect, owner's add bar |
| `src/app/list/[id]/ListDetailClient.tsx` | Modified — takes `ListItemView[]`; date sorts cope with undated shows |
| `src/app/list/[id]/list.module.css` | Modified — `.addRow`, `.empty` |
| `src/app/list/create/page.tsx` | Modified — redirects to `/login` when logged out |
| `src/app/list/create/CreateListClient.tsx` | Modified — real submit, saving/error states, trash icon |
| `src/app/list/create/createList.module.css` | Modified — `.error`, trash button alignment |
| `src/components/AddPodcastsBar.tsx` | Modified — `endpoint` / `extraBody` / `collectionName` props |
| `src/components/icons.tsx` | Modified — added `TrashIcon` |
| `src/app/user/[username]/lists/page.tsx` | Modified — excludes `isWatchlist`; count reads "podcasts" |
| `src/app/explore/page.tsx`, `src/app/podcast/[id]/page.tsx`, `src/app/podcast/[id]/episode/[epId]/page.tsx` | Modified — mock list cards no longer link to the deleted mockup |

**Why**

The Create List page collects everything and submits once, rather than creating
an empty list and appending to it, because that is what Sasha's frame shows —
title, description, ranked, a stack of added titles, one "Create List" button.
`/api/lists` therefore resolves every item through `ensurePodcast` /
`ensureEpisode` **before** creating the `List` row: a lookup that fails leaves
nothing behind instead of a half-built list, and the failure is reported rather
than silently dropping an entry the user watched themselves add.

The add bar was generalised rather than copied. Next listening's version had
already been debugged — the 250ms debounce and the sequence-number supersede
that stops a slow early response overwriting a fast later one — and a second
copy would have drifted.

`ListItemView.publishedAt` is null for shows on purpose. Only episodes have a
release date; giving a show its `createdAt` would silently mislabel "Earliest
first" as a release-date sort. Undated items keep list order and sit after the
dated ones in both directions, which is more honest than pretending a show is
either the oldest or the newest thing in the list.

"Average rating" was dropped from the sort menu. It sorted `Math.random()`
values on the mock, and there is no aggregated score on a list item to replace
them with. It never rendered anyway — `HAS_COMMUNITY_DATA` hides it — so
nothing visible changed, and leaving it would have meant a dead option the day
that flag flips.

Placement note: the add bar sits on its own centred row between the byline and
the count/description/sort row, so that row keeps the three-column layout the
Figma gives it. There is no frame for a list page *with* an add bar — the
reference Sasha gave was "just like in next listening".

**Follow-ups**

- **The logged-in write path is not click-tested.** Verified without a session:
  `/list/[id]` renders real rows with real hrefs, ranked numbering, both date
  sorts, the watchlist redirect, 404 on an unknown id, `/list/create` →
  `/login`, and both new endpoints returning 401. Verified with a temporary
  `List` seeded straight into Postgres and then deleted. **Not** verified:
  submitting the Create List form and adding through the bar on a real list.
  Sasha needs to sign in and do that once.
- **Only shows can be added from the Create List page**, because `/api/search`
  returns shows. `/api/lists/items` already accepts an `episodeKey`, so the
  "Add to list" button on an episode page is the missing half, not the API.
- **"Add to list" on the podcast and episode pages is still a handler-less
  `<button>`.** `/api/lists/items` is what it should call, with a list picker
  in front of it — and that picker must exclude `isWatchlist` lists.
- **A list can't be emptied.** There is no remove control on `/list/[id]`, the
  same as Next listening. The trash icons on the Create List page only edit
  client state before submit.
- **A list needs at least one title to be created** — the Create List button
  stays disabled until then, which is what the page already did. Worth a
  decision now that adding later from the list page works.


### 2026-08-26 — Next listening: built, and the placement decision REVERSED

**This supersedes the earlier spec entry that says the standalone route is "not
to be built".** That entry is now wrong; read this one instead.

Sasha changed the placement three times. Final answer, and what's in the code:

- The **profile** shows a plain stacked-cover thumbnail, like any other list.
  Both the heading and the gallery link through. **No search bar on it.**
- **`/user/[username]/next-listening`** is the list page: "Next Listening…"
  heading, the All media `FilterMenu` (same component as the ratings page, per
  "make it exactly like that"), the "Add podcasts…" bar for the owner, an item
  count, and a `MediaThumbCard` grid so covers hover.

**Storage:** `List` with `isWatchlist: true`, one per user, created on first
add — migration `add_list_is_watchlist`. It reuses `ListItem` and everything
that already understands list items. **It must stay excluded wherever real
lists are shown** (the add-to-list popup, the profile's Your lists tab) or it
appears as a list the user made.

**The "Add podcasts…" bar** reuses `/api/search` rather than adding a second
search. Debounced 250ms, and requests are superseded by sequence number so a
slow early response can't overwrite a fast later one — that flicker is easy to
ship by accident.

**VERIFIED 2026-08-26.** Sasha signed in and added items; confirmed directly
against Postgres. Two watchlists exist (one per account he uses), carrying
"#2542 - Steve Hilton" (episode), "The Joe Rogan Experience", "The Rest Is
History" and "Modern Wisdom". Search, add, ensurePodcast/ensureEpisode and the
ListItem write all work end to end.

Note: one watchlist per user means an item added from one login will not appear
under the other. That is correct behaviour, but it looks like data loss.

**Still not built** from the original spec: the calendar tab (should read
`LogEntry.listenedDate`, which is real data already being written), and wiring
the "Add to next listening +" button on podcast and episode pages — it is still
a handler-less `<button>`, though `/api/next-listening` exists and works.

### 2026-08-21 — SPEC (not built): real trending episodes on Explore

Replaces the hardcoded `popularEpisodes` array in `src/app/explore/page.tsx` —
eight invented episodes shown to everyone. Sasha wants it done in **one pass**,
linking to real episode pages rather than shipping the cheap version first.

**The source: Apple's Trending Episodes chart. Free, no key, already verified.**

```
https://rss.applemarketingtools.com/api/v2/us/podcasts/top/{n}/podcast-episodes.json
```

`feed.title` is literally "Trending Episodes". Same host and shape as the shows
chart already used by `getPopularPodcasts`, so extend that file rather than
starting a new one. Per-result fields: `id`, `name`, `artistName`, `kind`,
`artworkUrl100`, `genres`, `url`.

**Spotify is NOT the source, despite being the obvious guess.**
`api.spotify.com/v1/charts/podcasts` returns **410 Gone** — the Web API has no
charts endpoint at all. Spotify's podcast charts are a web page only. Don't
spend time on it even after the credentials arrive.

**The problem to solve: the chart gives no show id and no feed guid.**

Episode routes are `/podcast/{iTunesShowId}/episode/{hashedFeedGuid}`, and a
chart result has neither directly. Two things were tried and failed:

- Batched `lookup?id=<episodeIds>&entity=podcastEpisode` → **resultCount 0**.
  Chart episode ids are not resolvable through the lookup endpoint. Don't retry.
- There is no show-id field on the result.

**What does work, and is the build:**

1. **Parse the show id out of `url`.** Format:
   `podcasts.apple.com/us/podcast/<slug>/id360084272?i=1000784635823` — the
   `id<digits>` segment is the iTunes show id.
2. **Fetch that show's feed** via the existing `fetchPodcastFeed`, which is
   cached for an hour. 25 trending episodes come from roughly 12–15 distinct
   shows, so this is a dozen cached fetches, not 25.
3. **Match the episode by title.** The chart's `name` is the feed's episode
   title (verified: `#2543 - MrBallen` appears verbatim in the JRE feed). Then
   `episodeKeyFromGuid(match.guid)` gives the route key.
4. **Fall back to the show page** when a title doesn't match — do not drop the
   entry and do not guess. Title matching will fail occasionally across millions
   of feeds; a working show link is the correct degradation.

**Estimated ~1h15 total.** The naive version (links to shows only) is ~30 min,
but Sasha explicitly chose to do it properly in one pass.

**Also worth doing in the same pass:** Explore's "See full list" beside Popular
episodes is still `href="#"` — it had no source until now. Point it at a full
trending-episodes page, mirroring `/explore/top-podcasts`.

### 2026-08-21 — SPEC (not built): Next listening page, calendar tab, add-to-list wiring

Sasha's spec, with Figma frames for both the profile placement and the full page.

**1. Storage — decide this first, it blocks everything else.**
Next listening is one fixed collection per user. It must be distinguishable from
a real user list, or it will appear inside the add-to-list popup as if it were
one. Two options:
- **Add `isWatchlist Boolean @default(false)` to `List`** — correct and
  explicit; popup filters on `where: { isWatchlist: false }`. Costs a small
  migration, same shape as the two already applied.
- **Reserve a title** (e.g. "Next listening") and filter on the string — no
  migration, but a magic string nothing in the schema explains.

Claude recommended the flag. **Sasha has not confirmed** — he was asked once
before and the conversation moved on. Don't guess.

**2. Where it lives — REVISED by Sasha 2026-08-21.** **No separate tab or page.**
Next listening is a panel **on the profile page, below the recent logs**. He
changed his mind after the spec was first written; the standalone
`/user/[username]/next-listening` route in the original Figma frame is **not to
be built**. Everything below describes what that panel contains, in place.

Consequence: it is not in the profile sub-nav (Profile / Favorites / Your
Reviews / Your lists / Full diary stays as-is), and the "All media" menu now
filters a panel rather than a page — `FilterMenu` writes to the query string, so
selecting a filter will re-render the whole profile page. That is acceptable but
worth knowing; if it feels heavy, that menu is the one piece that may need a
local-state variant instead.

The panel contains, per the second Figma frame:
- Heading "Next Listening…"
- An **"Add podcasts…" bar that behaves like the site search** — type a podcast,
  pick it, it is added to the list. Search is already live against iTunes
  (`src/lib/search.ts`), so reuse that rather than writing a second search.
- An **"All media" menu copied exactly from the ratings page** — reuse
  `components/FilterMenu.tsx`, which already reads its selection from the query
  string. Sasha said "make it exactly like that", so do not fork it.
- A count ("4 podcasts") and a grid of covers.
- Grid should use `MediaThumbCard` for the hover popup, consistent with the
  ratings grid — title, plus date for episodes, no average rating while
  `HAS_COMMUNITY_DATA` is false.

**3. The calendar tab** — separate from the above. Both the Next listening panel and the
**calendar tab**. Both already exist on the profile as *demo-only* markup
(`demoNextListening`, `demoListenedDays`, `juneWeeks` in
`src/app/user/[username]/page.tsx`) rendered only for `DEMO_USERNAME`. Those are
hardcoded and need pointing at real data — the calendar in particular should
read `LogEntry.listenedDate`, which is real and already being written.

**4. Wire the button.** "Add to next listening +" on the podcast and episode
pages is currently a plain `<button>` with no handler — it was deliberately
unhooked from the Add podcasts popup on 2026-08-18 because Sasha was
redesigning it. It should now add the item directly, like Follow: optimistic
label flip, POST, revert on failure. Needs `ensurePodcast` / `ensureEpisode` on
the way in, same as every other write.

**Order:** storage decision → endpoint → button wiring (smallest, proves the
path) → the profile panel → the calendar. No standalone page.

### 2026-08-20 — Removed Similar podcasts; it returns as "listeners also follow"

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — asked whether iTunes exposes
  similar podcasts, to be wired up if so and **removed entirely if not**.
- **Status:** Removed. Comes back from Podtracker's own data later.

**iTunes has no similar-podcast data. Verified directly, don't re-investigate.**

- The lookup response has **zero** related / similar / recommended fields.
- There is no `similarPodcast` entity — that request returns compressed junk,
  not a valid response.
- Apple's "You might also like" exists on their web pages but is not in the
  public API. Spotify's API doesn't expose it either.

**The obvious fallback also doesn't work.** The charts endpoint accepts
`?genre=` but **does not actually filter on it**: asking for genre `1303`
(Comedy) returned The Daily (News), Crime Junkie and Dateline (True Crime) —
the general chart, unfiltered. So "top shows in the same genre" is not
available from it.

**What was there:** five hardcoded shows with `picsum` placeholder images,
identical on every podcast page — a Joe Rogan page recommended the same five as
every other. Same class of problem as the fabricated episode list and the
random creator photos.

**A middle option was offered and declined:** genre-matched via
`searchPodcasts` on the show's own genre name, which would work since the
lookup does return real genres. Sasha rejected it as dressing up a weak signal
as a recommendation, consistent with cutting rather than faking (banners,
people profiles, Where to listen).

**How to build it properly, when there are users:** *listeners of this also
follow…*, computed from `PodcastFollow` / `Favorite` overlap. Genuinely better
than anything Apple offers and it is the Letterboxd model. Sasha's rough
threshold for switching to own-data signals elsewhere is ~100 users.

**Side effect:** this removed the last links to the legacy `jre` / `huberman` /
`doac` slugs, which fell through to the Modern Wisdom placeholder. Nothing in
the app now links to a non-numeric podcast id. The placeholder path in
`getPodcastDetail` still exists as a safety net for typed URLs.

`MediaThumbCard` and `tierFromScore` imports dropped with it; the podcast pages
now report zero lint warnings.

### 2026-08-20 — SPEC (not built): real reviews, then comments on reviews and lists

Sasha's next request, in his order: **make reviews publishable and readable, so
that when he writes his first review after logging in it works — with a comment
section under it.** Comments go under **all reviews and lists**. Figma exists
(`How a review looks like`): a "Comments" heading, rows of avatar + username +
text + MORE, then "Add comment" with an `Enter comment…` textarea and a blue
Submit pill.

**Do these in order. Comments cannot come first.**

**1. Reviews: the write half already works, the read half does not exist.**
`/api/log` stores `reviewText` on a `LogEntry` today — a review written now
genuinely persists. But **nothing reads it**. `/review/[id]` renders a hardcoded
array (JohnJam, Vito Corleone, Phillip Neiman) and never touches the database,
so a real review would sit in Postgres while the page shows fiction. Needed:
- `/review/[id]` loads a `LogEntry` by id instead of the mock array
- Popular reviews sections query real entries rather than their hardcoded lists
- The profile's recent activity shows the viewer's own

Note `ReviewWidget` has **no tier control**, so reviews written through it store
`tier: null`. Valid per Sasha's rule that rating is optional; adding one is a
design decision, not a bug to fix silently.

**2. Comments: needs a new table, so a migration.** Shape it like `LogEntry` —
nullable `logEntryId` and nullable `listId`, exactly one set, enforced in the
application layer:

```prisma
model Comment {
  id         String   @id @default(cuid())
  userId     String
  logEntryId String?  // comment on a review
  listId     String?  // comment on a list
  text       String
  createdAt  DateTime @default(now())
}
```

Then `POST /api/comments`, and a `Comments` component used by both the review
and list pages.

**Why this order.** A comment is a foreign key to the thing it is on. Reviews
and lists are both **entirely mock today** — `/review/[id]` and `/list/[id]`
have no database access at all — so a comment built now would attach to a string
in a source file. Build the read path first and comments attach to ids that
still exist tomorrow.

**Lists are further behind than reviews.** Reviews only need a read path; lists
have neither a create nor a read path wired. Comments on lists therefore land
after comments on reviews.

### 2026-08-18 — NEXT SESSION'S GOAL: 5,000+ shows reachable, with real episode pages

Sasha's goal for the next session, which he intends to spend entirely on this:
**every podcast reachable on the site, each with its full episode list and a
working page for every episode.**

He first said "at least 5,000", then clarified that was only because he assumed
that was the ceiling. **There is no ceiling** — the iTunes Search API is queried
live per request, so the reachable set is Apple's entire catalogue, millions of
shows. Don't build to a target number; there is nothing to count.

**Read this before starting: the goal is right, but "added to the site" should
not mean a bulk import.** Three separate things get conflated:

1. **Browsing a show already works for any iTunes id**, with no database row.
   `/podcast/360084272` renders live from iTunes + RSS today. Nothing needs
   pre-loading for a show to be viewable.
2. **Database rows are created on demand** by `ensurePodcast` the first time
   anyone follows, rates or logs a show. Pre-loading 5,000 rows nobody has
   touched would just be a large table with nothing attached to it.
3. **What actually blocks the goal is that two things are fake**, and they are
   the real work:
   - **Search is a static file.** `src/lib/search.ts` reads `searchData.ts`, a
     hand-written index. It never calls iTunes, so only shows written into that
     file are findable. **This is why it feels like podcasts must be added one
     by one.** Replacing it with a live iTunes Search call makes the entire
     catalogue reachable — far more than 5,000 — and the static file is deleted.
   - **Explore and the landing page use eight hardcoded `SEED_TERMS`** in
     `popularPodcasts.ts`. Real shows, fetched live, but a fixed list that
     reflects no popularity. Replace with the verified charts endpoint:
     `https://rss.applemarketingtools.com/api/v2/{country}/podcasts/top/{n}/podcasts.json`
     — max 100 per call, parameterised by country and `?genre=`.

**The genuinely missing piece is the episode page.** It still renders
`getMockEpisode`, so every episode shows the same invented Ezra Klein content
and its `epId` is not a real key. That is what "a page for every episode" needs,
and it is also the prerequisite for episode-level rating, logging and Next
listening — all of which correctly 404 today because `ensureEpisode` cannot
resolve a mock id. **Do this one first**; the others are smaller.

The full episode list page (`/podcast/[id]/episodes`) should be checked too — it
is believed to be hardcoded.

Order that respects the dependencies: episode page on real data → search live →
Explore/landing on the charts.

### 2026-08-18 — SPEC (not built): "Next listening" panel on the profile

- **Requested by:** sashak@podtracker.studio, end of session. Specified fully;
  no code written. Recorded so the next session builds it rather than
  re-deriving it.
- **Status:** Not started.

**What it is**

A panel on the **profile page, to the right of the diary**, headed **"Next
listening"**. That is the name throughout — an earlier message said "watchlist"
and Sasha corrected it: Next listening everywhere, in UI and in code.

Modelled on the **Create List page's "Add title…" control** — the search box
that finds an episode and adds it. But:

- **No Title or Description fields.** Those exist because a list is named; this
  collection is fixed and per-user, so they are meaningless here.
- Added episodes render as a **gallery of covers**, not a titled list.

**Data model — no migration needed**

A single fixed collection per user, not a general list, and it must never appear
among the user's real lists. Either one `List` row per user created on first
add, or its own small table. **Do not** add an `isWatchlist` flag to `List` —
that was discussed and then made unnecessary by this simpler shape.

**How the two buttons behave** (same session)

- **"Add to next listening"** — direct, no popup. Click and it is added, exactly
  like Follow, and should survive a refresh via `lib/viewerState.ts` the way the
  Follow button now does.
- **"Add to list"** — opens a popup listing **your** lists to choose from, like
  Spotify adding a song to a playlist. With no lists yet it shows an empty
  state; give it a route through to Create list, because a popup offering
  nothing and no exit is a dead end. The modal shell already exists
  (`AddPodcastsPopup`) and can be reused with different contents.

Both are currently plain, handler-less `<button>`s on the podcast and episode
pages — the Add podcasts popup was unhooked from them on Sasha's instruction
because he was redesigning what they should do. This entry is that redesign.

**Prerequisite worth knowing**

Adding an *episode* to anything goes through `ensureEpisode`, which resolves a
hashed guid against the show's feed. The **episode page is still mock**
(`getMockEpisode`), so its `epId` is not a real key and episode-level writes
404. Show-level writes work. Either point that page at real data first, or
expect Next listening to work only where a real episode key is available.

### 2026-08-18 — Centred the two people strips; dropped the fake creator photos

- **Branch:** `main`
- **Requested by:** phillipn@podtracker.studio — "center everything", and replace
  the placeholder creator/podcast images with real ones.
- **Status:** Centring complete. Photos **partially** complete — one real
  creator photo exists and is now used; the rest cannot be sourced from here.

**Centring: there was exactly one real problem, and this is what it was**

Measured every page in Chromium at 1440px. **Every page's content column was
already centred** — `.main` has `margin: 0 auto` everywhere, and left/right gaps
were symmetrical on all eight pages checked. Nothing needed centring at the page
level, which is why the earlier answers to this request kept saying so.

The thing actually reading as off-centre was narrower: `.creatorsList` and its
twin `.featuredPeopleList` are `max-width: 560px` boxes inside a 960px column,
with no horizontal margin — so they sat hard left with a **376px gap** on their
right. They were the *only* two stranded elements in the whole app. Both now
carry `margin: 0 auto`; gaps are 200px/200px. A re-audit of all eight pages
reports zero stranded elements.

The episode page's copy was fixed too, deliberately: the two are the same
component, and fixing one would have made them diverge.

**Photos: what changed and what could not**

- **All 18 creator portraits were random `picsum.photos` images** — an unrelated
  stranger's face under a named, real, living person's name. That is worse than
  no photo, because it is convincing enough that nobody spots it. They now fall
  back to `/default-avatar.webp`, the neutral silhouette already in this repo.
- **Chris Williamson now has a real photograph**, reusing
  `/explore/trending-chris-williamson.jpg` — Sasha added it for the Trending
  users strip on Explore, and the registry points at that file rather than
  shipping a second copy. It is the only real creator photo in the repo.
- **The Tim Dillon Show cover** now uses `/explore/ep-tim-dillon.jpg` instead of
  a placeholder.
- `public/creators/README.md` — **new.** Documents the drop-in convention
  (`public/creators/<slug>.jpg` → set `avatarUrl`), and carries the licensing
  warning, because these are photographs of real people and a press photo or a
  search-engine result is not usable just because it is public.

**Why the other 17 photos are still blank, and why that is not laziness**

There is no source available that is both reachable and lawful. This container's
gateway 403s every image host, so nothing can be fetched. More importantly,
photographs of public figures are somebody's copyright; Wikipedia is not a way
round it, because its images are licensed per-file, some are non-free, and the
summary API returns no licence or author for them at all. Supplying these needs a
human with licensed files. The plumbing is done — each one is a one-line change
once a file exists.

**Six show covers are still placeholders** — Modern Wisdom, The Ezra Klein Show,
Huberman Lab, The Tucker Carlson Show, The Rewatchables, The Game. No real
artwork for them exists in `public/`. The right long-term fix is the iTunes
artwork the app already fetches for podcast pages, which needs each show's iTunes
id; those cannot be looked up from here, and guessing them would put the wrong
show's art on a page.

**Verified**

Automated centring audit across `/`, `/explore`, `/following`, `/podcast/[id]`,
`/person/[slug]`, the episode page, `/search` and `/login`: all columns centred,
zero stranded boxes. `tsc --noEmit` and `eslint` clean. Creators strip renders at
200px/200px with the real Chris Williamson photo.

**Follow-ups**

- 17 creator photos and 6 show covers need licensed files. See
  `public/creators/README.md`.
- Everything still open from the entry below — unverified bios, the unattributed
  Joe Rogan text, and legacy slugs rendering the Modern Wisdom placeholder.
- The "Creator" heading stays left-aligned while its box is now centred, which is
  consistent with every other heading on the page but does mean heading and box
  no longer share an edge. The alternative is a full-width box matching Recent
  episodes. Not changed — phillipn asked for centred.

### 2026-08-18 — Creator pages wired up: a shared registry, and a Creators strip on the podcast page

- **Branch:** `claude/website-setup-local-4ydg75`
- **Requested by:** phillipn@podtracker.studio — wanted a page per creator
  outlining their life story, the creators listed below the show on the podcast
  page, and a "more on the creator" link through to that page. Supplied a
  reference screenshot of the layout.
- **Status:** Complete for the feature as described. The biography copy is
  **unverified** — see Follow-ups, this matters.

**The starting point was better than it looked**

`/person/[slug]` already existed and already matched the supplied reference
almost exactly — photo and bio in a left column, name top-right, "Hosted show",
"Appearances as a guest", sort controls. It was properly styled. The actual gap
was that **nothing in the app linked to it**: a repo-wide search for `/person/`
found exactly one link, the episode page's "Featured people" strip. Only three
people were defined, one of which (`joe-rogan`) was unreachable except by typing
the URL.

So this was a wiring job, not a page build.

**What changed**

- `src/lib/creators.ts` — **new.** A curated registry of 18 creators, the single
  source of truth for who presents a show. Both the podcast page and the creator
  page read it, so adding one entry lights up both.
- `src/app/podcast/[id]/page.tsx` — a Creators strip directly below the show
  header, each row linking to `/person/[slug]` with a "More on the creator →"
  affordance. Heading is "Creator" or "Creators" depending on count.
- `src/app/podcast/[id]/podcast.module.css` — the `.creator*` rules.
- `src/app/person/[slug]/page.tsx` — now reads name/photo/bio/hostedShow from the
  registry instead of its own local record. Guest appearances stay local mock
  data, because no public API supplies them.

**Why the registry is hand-curated and not derived from the API**

This is the important decision. iTunes gives every podcast an `artistName`, and
using it to look a person up would have been one line. It is also the single
most dangerous thing this feature could do: `artistName` is free text and is
frequently an organisation — this repo's own seed list contains "Up First NPR"
and "The New York Times". A company name resolves to a perfectly well-formed
biography, so the failure is silent and confident: a corporate history rendered
under a person's headshot, with no error anywhere to catch it.

So a name only becomes a creator because a human put it in the registry.
`getCreatorsForPodcast` consults an explicit id→slugs map first, and only then
falls back to the show's author name — and that fallback requires an exact hit
in the curated registry, so an unknown name yields **nothing** rather than a
wrong person. Verified: `"NPR"`, `"The New York Times"` and `"Pardon My Take"`
all return `[]`.

The host/show pairings come from `prisma/seed.mts` and the `hosts` fields in
`src/app/following/FollowingGrid.tsx` — the two places in this repo that already
record who presents what.

**Two real defects were found by review and fixed before commit**

1. **Prototype-chain crash.** `PODCAST_CREATORS[podcastId]` indexed a plain
   object literal with an unsanitised URL segment, so `/podcast/constructor`,
   `/podcast/toString`, `/podcast/__proto__` etc. returned a truthy non-array and
   threw `mapped.map is not a function`. There is no `error.tsx` anywhere under
   `src/app`, so that was a 500 on URLs that previously rendered the placeholder
   page. Fixed with `Object.hasOwn` guards on all three lookups. Those routes now
   return 200 again.
2. **Hover contrast.** The strip copies the episode page's Featured-people rules
   verbatim, including `:hover .role { color: #93c5fd }`. Against this row's
   `#f5f8ff` hover background that measures **1.70:1**, where WCAG AA wants 4.5:1
   at 12px — the role line vanished at the moment the user pointed at it. That
   one rule is deliberately dropped, leaving `var(--text-muted)` (~7:1). It is the
   only place the strip departs from the episode idiom. **`episode.module.css`
   has the identical failure and wants the same fix — not touched, it is Sasha's
   page to change.**

Also fixed: the registry listed only Bill Simmons for The Rewatchables while
`FollowingGrid` records three hosts, so the strip printed the singular "Creator"
and asserted he was the whole answer. Sean Fennessey and Chris Ryan added.

**Verified**

`tsc --noEmit` clean, `eslint` clean, `npm run build` compiles all 28 routes.
All 18 creator pages return 200, plus the unknown-slug fallback. Round trip
exercised in Chromium: podcast → creator row → creator page → hosted show →
back. Multi-creator (`matt-shane`, `rewatchables`), single-creator and
no-creator resolution all confirmed, and no nested `<a>` in the rendered output.

**Follow-ups**

- **The biographies are unverified editorial copy about real, named, living
  people, and should be reviewed before launch.** The review pass that was
  checking exactly this died on a session limit — ten of its verification agents
  never ran — so no independent check of the factual claims completed. They were
  written conservatively and confined to professional facts, but that is not the
  same as having been checked.
- **The `joe-rogan` bio appears to be Wikipedia's article opening**, carried over
  unchanged from the original person page. It predates this change, but it is now
  in a new file and still carries no attribution. Wikipedia text is CC BY-SA:
  reusing it obliges a credit link to the article, a named and linked licence,
  and an indication that it was modified. Either attribute it or replace it.
- **A Wikipedia-backed bio layer was scoped but deliberately not built.** It would
  scale to any creator, but it puts CC BY-SA text on the product and needs a
  visible attribution line that appears in no Figma frame. That is a call for
  Sasha and phillipn, not one to make silently. The design is in the session
  notes: curated slug→article-title map (never a free-text search), accept only
  `type === "standard"`, a mandatory User-Agent or Wikimedia 403s, and **do not**
  display Wikipedia photos — the summary endpoint returns no licence for them.
- **The strip can contradict the rest of the page.** `getPodcastDetail` renders
  the "Modern Wisdom" placeholder for any non-numeric id, so `/podcast/crime-junkie`
  shows Modern Wisdom's title, author and episodes while the new strip correctly
  names Ashley Flowers for the URL you asked for. The root cause is the
  pre-existing placeholder, not the strip, and the real fix is mapping the legacy
  slugs to real iTunes ids — which needs a machine with egress to look them up.
  Guessing ids would reintroduce exactly the wrong-show risk this design avoids.
- Every `hostedShow.href` points at a non-numeric slug, so all of them currently
  land on that same placeholder. Same fix as above.
- `bombcast` and `the-op` have recorded hosts in `FollowingGrid` but no registry
  entries; they degrade correctly to no strip.
### 2026-08-18 — Following page shows the real empty state

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — ship the right-hand Figma frame.
- **Status:** Complete.

**This closes a gap flagged in an earlier entry.** `/following` rendered a
hardcoded `FollowingGrid` of eight shows, so the "No Favorites…" state Sasha had
designed *could never appear no matter what a user did*. Gating on a flag would
have been wrong — this isn't community data, it's the viewer's own list, and a
brand-new user will have an empty one even after launch.

So the page now reads real data: `db.favorite.count()` for the signed-in user.
Zero renders the empty state; anything else renders the grid. It reports zero
today because nothing can create a favourite until the write layer lands, and it
will start filling in on its own afterwards with no change here.

- `/following` now **requires a login** — "Your shows!" is inherently personal.
  Logged out it 307s to `/login`.
- `FollowingGrid` is kept for the populated branch, still on mock data.
- **"Add Favorites" points at `/explore`** as an interim. Sasha is designing a
  find-shows popup to replace it; a button that did nothing seemed worse than one
  that reaches somewhere real. Swap the `href` when the popup exists.

**Verified:** logged out → HTTP 307. Signed in → heading "Your shows!", "No
Favorites...", "Add Favorites" with the plus icon, both in PT Serif Caption, and
no trace of the eight mock shows. `tsc --noEmit` and `eslint` clean.

### 2026-08-18 — Explore stops after Popular episodes (no-users design)

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — the Explore page still showed the
  full with-users layout; he wants the right-hand Figma frame for now.
- **Status:** Complete.

**What changed**

`Trending users`, `Popular lists` and `Curated lists` are now behind
`HAS_COMMUNITY_DATA`, along with the dividers that separated them. The page runs
hero → Top podcasts of today → Popular episodes → footer.

All three rank things that cannot exist without a user base — follower counts,
user-made lists, top-rated shows — so they are gated rather than fed placeholder
data. Flipping the shared flag restores all three at once, in order.

**What they contain, for whoever turns them back on**

- **Trending users** — circular avatars with name and follower count, "See more
  →". Names and follower counts are Roboto, the deliberate exception to this
  page's PT Serif Caption.
- **Popular lists** — author avatar and name, list title, 3-up cover filmstrip
  with a `+N` badge.
- **Curated lists** — three wide cards, title overlaid in white: Top rated shows,
  Top rated episodes, Most popular shows.

**Verified:** headings render exactly `Discover more podcasts!` → `Top podcasts
of today` → `Popular episodes`; all three gated sections absent; footer intact;
exactly one divider, so no trailing separators are left behind. `tsc --noEmit`
and `eslint` clean.

### 2026-08-17 — Podcast page defaults to the no-users design; Listens/Likes are real

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — the podcast page should open in the
  no-users state (his Figma Frames 11 + 13) since there is no user base, but must
  keep rating and reviewing; the full episode list must stay in **both** states;
  and Listens/Likes should read zero now and move as people use the site.
- **Status:** Complete

**What changed**

- `src/app/podcast/[id]/page.tsx` — added `HAS_COMMUNITY_DATA = false`. With it
  false the page renders the no-users design; flipping the one line restores the
  with-users design (Frames 4 + 6). Gated behind it: the consensus average +
  mic, the ratings distribution, Friends' activity, the "Top rated episodes"
  link, Popular reviews, and Popular Lists.
- `src/lib/podcastStats.ts` — **new.** `getPodcastCommunityStats` counts
  `LogEntry` (listens) and `Favorite` (likes) for a podcast. `formatCount`
  renders 0 → "0", 1_500 → "1.5k", 980_000 → "980k", 2_400_000 → "2.4M".
- The Listens/Likes stats now use those counts instead of the hardcoded "980k" /
  "405k".

**Two things deliberately NOT gated**

- **Rate and Log/Add review stay in both states.** Gating them would make the
  first rating impossible to create — the state could never end. Never put them
  behind `HAS_COMMUNITY_DATA`.
- **"Full episode list" stays in both states.** Sasha's reasoning: the episode
  list comes from the API, so it is real data that exists with zero users. Only
  "Top rated episodes" is gated, because ranking needs ratings.

**Why Listens/Likes read 0, and why that is correct**

They are the community's numbers, not the show's — no podcast API exposes them.
They now come from this app's database and are genuinely zero because nobody has
used the site yet. They climb on their own; nothing needs changing later.

**The caveat that matters:** the lookup goes through `Podcast.externalId`, but
**nothing in the codebase ever writes a `Podcast` row** (verified — no
`podcast.create` or `podcast.upsert` anywhere in `src/`), and the podcast pages
route on **iTunes** ids while `externalId` is commented as a *Podcast Index* id.
So no page currently has a local record to match, and every call returns zeros
via the not-found path rather than by counting. The query is correct and will
light up the moment podcasts are persisted under the id the route uses — but
**that id-scheme mismatch is unresolved and needs a decision**, either persisting
podcasts keyed by iTunes id or adding a dedicated `itunesId` column.

`getPodcastCommunityStats` never throws; a database outage degrades to zeros
rather than 500ing a page whose show data came from the API and renders fine.

**Verified**

`/podcast/360084272` renders Episodes 2,737 (API), Listens 0, Likes 0 (database).
Full episode list present, Top rated absent, Rate and Log/Add review both
present, and all six community sections gone. `tsc --noEmit` and `eslint` clean.

**Follow-ups**

- The id-scheme mismatch above.
- `community.avgScore`, `distribution`, `friendsActivity`, `reviews` and `lists`
  constants are retained, unused while the flag is false. They are the with-users
  design's data and should not be deleted.
- The episode page's `height: 100vh` banner (previous entry) is still open.

### 2026-08-17 — Logo added to the nav, on the blue rather than on a black tile

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio
- **Status:** Complete.

**What changed**

`SiteNav` now renders `/logo.png` at 88×88 as the first item, left of the
wordmark. No tile behind it — the PNG is transparent (86.4% of its pixels), so it
sits directly on the nav blue.

**Why not the black tile the Figma shows**

Built it that way first and it looked wrong, so the backdrops were measured. The
logo contains a very dark element (charcoal `#333333` headphones) and a light one
(green `#8BC53D` thumb), and **no flat backdrop serves both**:

| Backdrop | headphones | green thumb | red thumb |
| --- | --- | --- | --- |
| Black (the Figma's tile) | **1.66** | 10.15 | 4.22 |
| Nav blue `#C3DBFF` | 8.96 | **1.47** | 3.53 |
| White | 12.63 | **2.07** | 4.98 |
| Page grey | 10.22 | **1.67** | 4.03 |

3:1 is the usual floor for a graphic to be distinguishable. On black the
headphones — the main shape — measured **1.66:1** and effectively disappeared,
leaving a black square with a coloured squiggle. Sasha's call was to drop the
tile and put it straight on the blue, where the headphones hit **8.96:1** and
carry the same weight as the wordmark. The green thumb washes out at that size;
that's the accepted trade.

**Do not "fix" this by re-adding a tile.** Any flat backdrop fails one element or
the other. The real fix is to the artwork: darken the green (toward the brand's
`#28BA60`) so it survives on light, or lighten the headphones so they survive on
dark. That's Sasha's to decide, and it also affects the favicon.

**Still outstanding on the asset itself** — `public/logo.png` is 561×561 but the
artwork occupies only 375×325, so **38.7% of the canvas is empty padding** and the
mark renders ~40% smaller than its box. Edge transitions average 3.5px against
1–2px for a clean vector export, so it was upscaled or lossily recompressed at
some point. Sasha is sourcing a better original; cropping the padding is the
cheap win in the meantime.

### 2026-08-17 — Search results page brought in line with the rest of the site

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — sent the search-results Figma and
  asked that it match the site's nav, font and background.
- **Status:** Complete.

**What changed**

One line: `font-family: var(--font-display)` on `.main` in
`src/app/search/search.module.css`. Result titles and subtitles were rendering
in Roboto because only the two `<h2>`s picked up the global serif rule.

Nothing else needed touching. The page already used the shared `SiteNav` and
`SiteFooter`, `--text`/`--text-muted`, and inherited the page background, and its
markup already matched the design: "Showing results for …", a **Top result**
block with large cover + title + subtitle, then **Other results** rows.

**Deliberately did NOT copy the mockup's nav.** The Figma still shows the old
white bar with the "Podcast Website" wordmark and a Genres link. The live nav is
the current one — `#C3DBFF`, 100px, "Podtracker", no Genres — which is what
"match the rest of the site" means here. The mockup's nav is stale, not a spec.

**Verified**

`/search?q=Tucker Carlson`: page background `rgba(158,158,158,0.25)`, nav
`rgb(195,219,255)` at 100px with no Genres, all 11 text elements PT Serif
Caption, zero ratings displayed. HTTP 200, `tsc --noEmit` clean.

**Follow-ups**

- Search runs on the mock `src/lib/search` data, not the iTunes layer the
  podcast page uses. Covers are placeholder photos rather than real artwork.
- At viewports narrower than ~960px the page scrolls horizontally, driven by the
  nav rather than this page. Pre-existing and site-wide — the app has no
  responsive breakpoints at all, which phillipn also flagged on 08-16.

### 2026-08-17 — Account Settings: the Authentication tab is real

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — sent the Edit profile Figma and
  asked whether the page had been updated, and if not to build it to match.
- **Status:** Complete and working end to end.

**The Display tab already matched** Frame 1 — heading, tabs, avatar with the plus
overlay, Username/Email, Display name/Links, Bio. Untouched.

**The Authentication tab was a placeholder** reading "haven't been designed yet".
Frame 2 designs it, so it is now a real Change password form: Current Password,
New Password, Confirm New Password, stacked in a centred 320px column.

**This one actually persists**, unlike the podcast write layer — auth already runs
on bcrypt plus Postgres sessions, so nothing was deferred.

- `src/app/api/account/password/route.ts` — **new.** Verifies the current
  password with `verifyPassword`, enforces the same 6-character minimum as
  signup, rejects a no-op change, then writes a fresh bcrypt hash.
- **It also signs out every other session.** If the password was changed because
  someone else knew it, leaving their session alive would defeat the point. The
  current session is kept so the user isn't kicked out of the page.
- `hashToken` is now **exported** from `src/lib/auth.ts`. The route needs it to
  identify the current session; the first draft duplicated the function, which
  would silently drift if the hashing ever changed.
- The form clears all three fields on success rather than leaving the new
  password sitting in the DOM.

**Verified:** `/settings` 307-redirects when logged out; `POST
/api/account/password` returns 401 unauthenticated. Signed in, the tab renders
"Change password" with exactly the three labels from the frame, all three inputs
`type="password"`. `tsc --noEmit` and `eslint` clean.

### 2026-08-17 — Logo in the nav, on the blue rather than on a black tile

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio
- **Status:** Complete

`SiteNav` now renders `public/logo.png` before the wordmark, 88px square.

**Why there is no black tile, despite the Figma showing one.** Built as designed
first, and the charcoal headphones disappeared. Measured contrast of the logo's
three parts against each candidate backdrop:

| Backdrop | headphones `#333333` | green thumb `#8BC53D` | red thumb `#DC1B1B` |
| --- | --- | --- | --- |
| Black tile (Figma) | **1.66** | 10.15 | 4.22 |
| Nav blue `#C3DBFF` | 8.96 | **1.47** | 3.53 |
| White | 12.63 | **2.07** | 4.98 |
| Page grey | 10.22 | **1.67** | 4.03 |

3:1 is the usual floor for a graphic to be distinguishable. **Every flat backdrop
fails something** — the artwork contains both a very dark element and a light one.
Sasha chose the blue (headphones read at ~9:1); the green thumb washes out, which
he accepted. Fixing it properly means editing the artwork — darkening the green
toward the brand's `#28BA60` would let the whole mark work on light backgrounds.

The PNG is already transparent (86.4% of pixels, corner alpha 0), so no asset
change was needed. Nav padding stayed symmetric — an earlier flush-left variant
for the tile was reverted with it.

**Still true of the asset:** 38.7% of its canvas is transparent padding, so it
renders ~40% smaller than its box, and edge transitions average 3.5px against
1–2px for a clean vector. A better original is still outstanding.

### 2026-08-17 — No average ratings anywhere; the flag is now one shared constant

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — remove the average rating from
  episode hover cards and make sure no show or episode displays one anywhere,
  since none exist yet. He plans to flip this back on shortly after he and his
  partner publish and start logging.
- **Status:** Complete.

**One switch for the whole site**

`src/lib/community.ts` — **new**, exporting a single `HAS_COMMUNITY_DATA`. The
podcast and episode pages each had their own copy of this constant, which meant
turning the site on later would have been a multi-file hunt. There is now
**exactly one definition**; flipping that one line reveals every gated section
at once.

**Where the average rating was removed**

| Place | How |
| --- | --- |
| `MediaThumbCard` hover popup | Gated inside the component, so **every** consumer is covered at once — list pages, Similar podcasts, anywhere else it gets used later. Callers may keep passing `rating`; it just doesn't render. |
| `/explore` — podcast covers and episode thumbs | Both inline `hoverCardRating` rows gated |
| `/home` — episode grid | Inline `hoverCardRating` row gated |
| `/list/[id]` — "Average rating" **sort option** | Filtered out of the dropdown; sorting by a rating nothing has is meaningless |
| Podcast + episode pages — consensus score and distribution | Already gated (earlier entries), now via the shared flag |

Hover popups still show **title and date** — only the score and tier label are
suppressed, so the hover feature keeps working.

**Verified**

`/explore`: 0 rating rows, 0 scores, 0 tier labels, with all 16 hover titles and
dates intact. `/list/joe-rogan-mma-show`: sort options are now List order /
Earliest first / Newest first, 0 `media-thumb-score` and 0 `media-thumb-tier`
elements, 100 titles intact. All four pages HTTP 200, `tsc --noEmit` clean.
`eslint` reports 3 pre-existing warnings in files not touched here.

### 2026-08-17 — Episode page ships the no-users design; banner removed entirely

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — sent both Figma variants and said
  the right-hand (no-users) one ships now. Also decided episode pages get **no
  banner at all**.
- **Status:** Complete.

**The banner is gone, deliberately**

Sasha's reasoning: "podcasts arent as artistic obv as films or shows, so I don't
really think they're necassary for now." The markup in `page.tsx` and the
`.banner` / `.banner img` / `.bannerOverlay` rules in `episode.module.css` were
**deleted, not hidden**, with a comment left in the stylesheet so nobody
reinstates one. `bannerUrl` is out of the mock data too.

This also closes the defect flagged in the 2026-08-16 entry: the banner was
`height: 100vh`, which pushed the episode `<h1>` to y≈1066 and entirely below the
fold. Measured after removal: **title top is now 166px**, well above the fold.

Removing it was safe because `.episodeInfoRow` uses `margin-top: 40px` — a
*positive* offset — rather than the negative pull-up the podcast page uses. No
overlap bug of the kind fixed on 08-16.

**He has NOT decided about the podcast page banner.** Leave that one alone.

**What the flag gates**

`HAS_COMMUNITY_DATA = false`, same pattern as the podcast page. Hidden: average
rating, ratings distribution, Popular reviews, Popular Lists. Kept in both
variants: header, description, Where to listen, Rate, Log/Add review, Add to
list, Previous/Next episode, and **Featured people** — host and guest are show
data, not community data, so they belong in both.

**Verified**

Rendered `/podcast/360084272/episode/1114`: no element matching `[class*=banner]`
in the DOM, all four community sections absent, all seven keepers present, title
above the fold. `tsc --noEmit` and `eslint` clean.

**Follow-ups**

- The episode page is still entirely mock data — it does not use the iTunes/RSS
  layer the podcast page now has.
- Episode ids are still the feed position (`1`, `2`, …). This blocks episode
  ratings entirely: a rating attached to "position 3" points at a different
  episode as soon as a new one publishes. **Fix identity before building the
  write layer.**

### 2026-08-17 — Podcast page ships the no-users design; Listens/Likes made real

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — the podcast page should show his
  no-users Figma variant by default since there is no user base, but rating and
  reviewing must stay available. Also asked that Listens/Likes reflect actual
  user activity rather than hardcoded numbers.
- **Status:** Complete for the page. The write layer that would make those
  numbers move is **deliberately deferred** — see below.

**What changed**

- `HAS_COMMUNITY_DATA = false` in `src/app/podcast/[id]/page.tsx` gates
  everything that needs a user base: average/consensus rating, ratings
  distribution, Friends' activity, Top rated episodes, Popular reviews, Popular
  Lists. Flipping the one constant restores the with-users design.
- `src/lib/podcastStats.ts` — **new.** `getPodcastCommunityStats` counts
  `LogEntry` (Listens) and `Favorite` (Likes) for a podcast; `formatCount`
  renders `0` / `950` / `1.5k` / `980k` / `2.4M`. Never throws — a database
  outage degrades to zeros rather than 500ing a page whose show data came from
  the API and renders fine.
- The page now shows those real counts instead of the hardcoded `980k` / `405k`.

**Two things Sasha was explicit about — do not "tidy" these**

- **Rate and Log/Add review are never gated** on `HAS_COMMUNITY_DATA`. They are
  how the first data ever gets created, so they appear in both variants.
- **Full episode list stays in both variants.** The episode list comes from the
  API and exists regardless of users. Only *Top rated* is gated, since ranking
  episodes requires ratings.

**The counts will read 0 until the write layer exists, and that is deferred**

Investigating this surfaced that **no user action on the site persists at all**:

- `FollowButton`, `RatingWidget`, and `ReviewWidget` are `useState` only, with
  zero network calls. Click Follow or write a review, refresh, it's gone.
- The only write endpoints are `account`, `auth/*`, and `favorites`. There is
  nothing for ratings, reviews, logs, or follows.
- `/api/favorites` would itself fail — it writes a `Favorite` whose `podcastId`
  is a foreign key to a `Podcast` row, and nothing anywhere creates one.
- Podcast pages route on iTunes ids while `Podcast.externalId` is documented as
  a Podcast Index id, so no page can match a local record regardless.

Sasha's call was to build the whole write layer as **one batch later** rather
than piecemeal. That's the right sequencing: they share one prerequisite
(persisting the podcast row) and a log, rating, and review all hang off the same
record, so doing them separately means touching the same code three times.

`getPodcastCommunityStats` is the read half and is already correct — when writes
land the numbers move with no change to it. **Do not rewrite it.**

**When that batch happens — no schema migration is needed.** `PodcastRating`,
`LogEntry`, `PodcastFollow` and `Favorite` all exist, and `Podcast.externalId`
is already an optional unique string that can hold the iTunes id. The work is:
upsert a `Podcast` row on first interaction (this alone unbreaks favoriting),
add follow/rate/log routes, wire the three widgets.

**Follow-ups**

- **Rate vs Log — answered by Sasha 2026-08-17.** *Rate* is the tier alone: it
  counts toward averages and the distribution but creates no diary entry (for
  rating something you heard a while ago). *Log* is a rating **plus** a diary
  entry with the date you listened, and optionally a review. So a log writes two
  records — a `LogEntry` and an upserted rating — while a rate writes one.
  **This supersedes the comment above `model LogEntry` in `prisma/schema.prisma`**,
  which currently claims LogEntry is "decoupled from Rating… no rating". Fix that
  comment when building, and note `ReviewWidget` captures only a date and text
  today, so it needs a tier control added.
- **The diary is a time capsule — decided by Sasha 2026-08-17.** A diary entry
  must always show the rating as it was *when logged*; re-rating later must never
  change an old entry, because the point of the diary is understanding what you
  thought at the time. This means **`LogEntry` needs a `tier` column** — the only
  schema migration in the write-layer batch.
  **Consequence:** there are then two sources of rating truth — the current
  rating (one per user per item) and the historical log tier (many per item).
  **Averages and the distribution bars must read the current rating, never the
  logs**, or someone who relistens and logs three times counts three times and
  skews the distribution.
- **Show ratings vs episode ratings — decided by Sasha 2026-08-17.** They are
  separate and independent, "just like IMDb": rating a show is its own act, not
  an average of your episode ratings. The schema already models this with two
  tables (`PodcastRating`, `EpisodeRating`) — don't collapse one into the other.
  He plans to surface them as two separate sections on the profile later.
- `Add to list` and `Add to next listening` remain handler-less buttons, and are
  absent from these Figma frames entirely. Left alone — Sasha is building those
  flows himself.
- The episode page's `height: 100vh` banner from the previous entry is still
  open, still a design decision.

### 2026-08-16 — Podcast page title no longer renders on top of the banner

- **Branch:** `claude/website-setup-local-4ydg75`
- **Requested by:** phillipn@podtracker.studio — reported the podcast page looked
  "really weird", with the podcast name too close to the banner.
- **Status:** Complete for the podcast page. A worse, separate banner problem on
  the **episode** page was found and deliberately left alone — see Follow-ups.

**What changed**

`.podcastRight` in `src/app/podcast/[id]/podcast.module.css` went from
`padding-top: 64px` to `104px`.

**Why**

Arithmetic bug, not a taste call. `.podcastInfo` carries `margin-top: -80px` so
the block rides up over the banner and the cover art overlaps it. The right-hand
column then has to push the title back *down* by at least that same 80px. It only
pushed 64px — 16px short — so the `<h1>` rendered inside the banner's dark
gradient. Measured at 1440px: the title box started at y=444 against a banner
bottom edge of y=420, i.e. a **gap of −16px**. The visible result was the banner
edge slicing through the middle of the letterforms, with near-black title text
sitting on the dark half of the gradient.

80px would land the title exactly on the seam, so the value is 80 + 24 = 104,
where 24px is the spacing step already used throughout this stylesheet. Gap is
now +24px.

The title still sits beside the cover art as designed — cover spans y=340–520,
title y=444–507 — so the overlap composition is preserved, the heading just
clears the banner.

**Files touched**

| File | Change |
| --- | --- |
| `src/app/podcast/[id]/podcast.module.css` | Modified — `.podcastRight` padding-top 64px → 104px, with a comment recording the 80px constraint |
| `docs/change-log.md` | Modified — this entry |

**Verified**

Measured the rendered `banner-bottom → h1-top` gap in Chromium at 1920, 1440,
1280, 1024, 768 and 390px: **24px at every width**. The file contains no media
queries, so there is no breakpoint for the value to collide with. `tsc --noEmit`
clean.

**Follow-ups**

- **The episode page banner is `height: 100vh`** in
  `src/app/podcast/[id]/episode/[epId]/episode.module.css`, where the podcast
  page's is `320px`. At a 1440×900 viewport this makes the banner 900px tall and
  pushes the episode `<h1>` to y=1066 — **entirely below the fold**, so the page
  opens as a full screen of artwork with no title visible until you scroll. This
  is a real defect but the replacement height is a design decision, so it was
  flagged rather than picked. Matching the podcast page at 320px is the obvious
  candidate.
- The podcast page has **no responsive breakpoints at all** — the header grid
  stays `200px 1fr` down to 390px. Pre-existing, untouched here.
- The wider question phillipn opened — that the content column width changes
  between pages (1120 / 1040 / 960) and that the nav and footer are full-bleed
  while content is not — is still undecided and was not touched. Every page's
  `.main` already has `margin: 0 auto`; nothing is off-centre.

### 2026-08-14 — Typing caret changed from vertical bar to horizontal underscore

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — wanted the blinking caret on the
  landing page hero to be horizontal rather than a vertical line.
- **Status:** Complete

**What changed**

`.typedCaret` in `src/app/landing.module.css` went from `width: 2px; height:
0.95em` (vertical bar) to `width: 0.5em; height: 3px` (underscore), with
`vertical-align: baseline` so it sits on the text baseline instead of straddling
it. Sized in `em` so it scales with the heading — at the hero's 46px that is a
23px-wide, 3px-tall bar. `.typedCaretBlinking` composes `.typedCaret`, so the
1.06s blink and the `prefers-reduced-motion` opt-out are unchanged.

**Also verified this session** — the iTunes work from the previous entry, run for
the first time on a machine with **open egress** (the authoring container had
`itunes.apple.com` blocked, and that entry flagged the first open-egress run as
the real test):

- `itunes.apple.com` reachable: HTTP 200.
- `/podcast/360084272` renders genuinely live data — "The Joe Rogan Experience",
  2,736 episodes, `2009–`, genres, description, and recent episodes including
  **#2539 dated August 13 2026**, i.e. the day before this run. Not the fallback.
- `/`, `/podcast/1434243584`, `/podcast/jre` (legacy slug → placeholder
  fallback), `/explore`, `/following` all HTTP 200.
- `tsc --noEmit` clean.

So the field-name risk that entry raised — that a fixture could mask a real-API
mismatch — did not materialise.

**Follow-ups**

- None for the caret. The follow-ups in the iTunes entry below still stand.

### 2026-08-14 — Podcast pages now render live iTunes + RSS data

- **Branch:** `claude/page-update-earlier-changes-6nvxia`
- **Requested by:** phillipn@podtracker.studio — wanted the site connected to a
  real podcast API (iTunes and/or Spotify) so it shows real shows, with the
  podcast page keeping its existing layout when you click through to one.
- **Status:** Complete for iTunes. **Spotify was not built** — see below.

**Why iTunes only**

The iTunes Search API needs no signup, key, or token, so it works the moment
anyone clones this repo. Spotify's Web API requires a client id and secret, and
`CLAUDE.md` already records that those credentials aren't available yet. Adding
a Spotify path now would mean shipping a code path nobody can run or test. The
iTunes layer is where a Spotify one would slot in later — `getPodcastDetail`
is the only thing the page calls.

**What changed**

- `src/lib/podcastApi.ts` — added `lookupPodcast(itunesId)` (the iTunes Lookup
  endpoint) and replaced the unused `fetchFeedEpisodes` with `fetchPodcastFeed`,
  which returns the feed's description and *all* its episodes rather than a
  slice, so the episode count and start year are real rather than guessed.
  Both now go through `fetch` with `next: { revalidate: 3600 }`.
- `src/lib/podcastDetail.ts` — **new.** Assembles what the podcast page needs
  from iTunes (identity, artwork, genres) plus the show's own RSS feed
  (description, episodes). Never throws.
- `src/app/podcast/[id]/page.tsx` — `getMockPodcast` is gone; the page awaits
  `getPodcastDetail(id)`. **The layout and markup are untouched.**

**The split that matters: show data vs community data**

Only the show's own facts come from the API. Ratings, the distribution bars,
listens, likes, friends' activity, reviews and lists are *this app's* data, and
there is no user base generating them — they stay mock, now grouped in a
`community` constant at the top of the page so the boundary is obvious. Don't
"finish the job" by inventing an API source for them; there isn't one.

**Why `fetch` instead of rss-parser's `parseURL`**

`parseURL` uses its own HTTP client, which bypasses Next's cache entirely. The
feed XML is now fetched with `fetch` and handed to `parseString`, so a busy
page makes one request an hour instead of one per visitor.

**Fallbacks — all deliberate**

`getPodcastDetail` never throws. A non-numeric id (the legacy `jre`,
`huberman`, … slugs still hardcoded in the Similar podcasts strip), a failed
lookup, or an unknown id all fall back to the built-in placeholder, so those
links keep landing on a rendered page. A podcast that resolves but whose feed
is unreachable still renders the iTunes half. Verified: with iTunes blocked
entirely, `/podcast/360084272` returns 200 with the placeholder rather than a
500.

**Verified**

`tsc --noEmit` clean, `eslint` clean, `npm run build` compiles.

Because this container's egress policy **blocks `itunes.apple.com` (403 at the
proxy)**, the API could not be exercised against Apple directly. Instead a local
fixture server served iTunes-shaped JSON and a real-shaped RSS feed, with the
new `ITUNES_API_BASE` env var pointing the client at it. Against that, the page
rendered live values end to end: title "The Joe Rogan Experience", author, years
`2009–` derived from the oldest feed item, episode count from the feed, genres
joined from the `genres` array, the feed's description, and four episodes with
formatted dates. Clicking a landing-page tile navigates to
`/podcast/360084272` and renders it.

**This means the field names are only as trustworthy as the existing code** —
the fixture mirrors what `searchPodcasts` already assumed, so a real-API
mismatch in `lookup`-only fields would not have been caught here. First run on
a machine with open egress is the real test.

**Known divergence to raise with Sasha, not fix**

The design has a wide banner behind the podcast header. No public podcast API
returns one, so the square cover art is being stretched across it, which reads
as a heavy zoomed crop. Options are a blur, a gradient, or a designed default —
that's a design call, so it's flagged rather than picked.

**Follow-ups**

- `/explore` and the episode pages are still hardcoded.
- Episode links use the item's position in the feed (`1`, `2`, …) rather than
  its guid, because guids are arbitrary strings and frequently URLs. Positions
  shift when a new episode publishes. The episode page is entirely mock, so
  nothing reads the value yet, but it needs a stable key before it does.
- `ITUNES_API_BASE` is undocumented in `.env.example`; it exists for testing.

### 2026-08-14 — Typewriter effect on the landing page hero heading

- **Branch:** `claude/page-update-earlier-changes-6nvxia`
- **Requested by:** phillipn@podtracker.studio — asked for the "Welcome to
  Podtracker!" heading to type itself out and then be left with a flashing
  typing bar at the end.
- **Status:** Complete

**What changed**

- Added `src/app/TypedText.tsx`, a client component that types a string one
  character at a time and leaves a caret at the end. Co-located in the route
  folder, following `AppearancesGrid.tsx` / `FollowingGrid.tsx`.
- `src/app/page.tsx` wraps the `<h1>` text in it. The string still lives in
  `page.tsx`; the component is generic and takes `text`, `speedMs` (default 70)
  and `startDelayMs` (default 350).
- Styles went into `landing.module.css` next to the existing `.hero h1` rules
  rather than a new stylesheet — `src/components/` has no CSS-module convention
  of its own (the two components that need one import a page's module).

**Files touched**

| File | Change |
| --- | --- |
| `src/app/TypedText.tsx` | Added — the typing client component |
| `src/app/page.tsx` | Modified — hero `<h1>` renders `<TypedText>` |
| `src/app/landing.module.css` | Modified — `.typed*` classes and the caret keyframes |
| `docs/change-log.md` | Modified — this entry |

**Why it is built this way**

The caret is **solid while typing and only blinks once the text is finished**,
which is how a real cursor behaves — a caret that blinks while characters are
still arriving reads as two competing animations.

The heading reserves its final width up front, via a `visibility: hidden` copy
of the full string sitting in the layout with the typed text absolutely
positioned over it. Without that, a centre-aligned 46px heading slides
sideways on every keystroke. `white-space: pre-wrap` keeps the trailing space
of a half-typed word from collapsing while still allowing the heading to wrap
on narrow screens.

**A bug worth knowing about if you touch this again**

The first version reserved the width of the *text only*, so when the last
character landed the caret had nowhere to go and **wrapped onto a second line**
under the heading, pushing the hero taller. It is only visible in the finished
state, so it survived a mid-animation check. The hidden copy now carries a
caret of its own, so the reservation always includes it. Verified at 1440px and
390px: heading height is identical before and after typing (69px / 138px), and
the caret's bottom edge stays within the last text line.

**Accessibility**

The animation is decorative and `aria-hidden`; a visually-hidden copy of the
full string carries the accessible name. Playwright's aria snapshot reports
`heading "Welcome to Podtracker!" [level=1]` — announced once, not per
character. `prefers-reduced-motion: reduce` skips the animation entirely
(full text immediately, `animation: none` on the caret), read via
`useSyncExternalStore` rather than `useState` + effect, because
`react-hooks/set-state-in-effect` is an **error** in this repo's ESLint config
and rejected the obvious version.

**Verified**

`tsc --noEmit` clean, `eslint` clean on both touched files, `npm run build`
compiles. Driven in headless Chromium against the production server: the
heading samples as `""` → `"W"` → `"We"` → … → `"Welcome to Podtracker!"`, the
caret picks up the blink class only at the end, and its computed opacity
samples both `0` and `1`. No console or page errors.

**Follow-ups**

- Not viewed on a real device or in a non-Chromium browser.

### 2026-08-13 — Applied Sasha's real Figma design system across the site

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio, across a long working session. He
  supplied the brand palette, font roles, and Figma frame exports for the landing,
  homepage, following, explore, and profile pages.
- **Status:** Complete for what was asked. Several designed states remain unbuilt —
  see Follow-ups.

**Read this first if you are picking up the design work.** `CLAUDE.md` records the
*current rules*. This entry records *what changed and why*, including decisions
that look like mistakes if you only read the code.

**Typography — the rule changed twice, so don't trust older code as precedent**

1. Roboto was never actually installed. PT Serif Caption was the global body font,
   so every paragraph rendered serif. Added Roboto via `next/font/google` and split
   the roles into `--font-display` / `--font-body` / `--font-rating`.
2. First rule was "small text → Roboto". **Sasha corrected this**: PT Serif Caption
   is the default for everything, and Roboto is for **reviews**. Don't generalise
   Roboto to small text.
3. One explicit exception he asked for: `/explore` trending-user names and follower
   counts are Roboto, while the other ~86 text elements on that page are serif.

Auth pages and `/following` are entirely PT Serif Caption via `font-family` on
their `.main`. **Caveat:** that page-wide serif would override the reviews rule if
a review card is ever added to either page.

**Colour**

- Page background went from `#EBEDF0` to **`#9E9E9E` at 25%** (`rgba(158,158,158,0.25)`).
  Applied to `html` **only** — putting a translucent colour on both `html` and
  `body` composites it twice and comes out darker. `--page-bg-alt: #e7e7e7` is the
  flattened opaque equivalent, for surfaces sitting on another colour (the nav
  search pill).
- Auth submit buttons and the profile Edit button are `#7BBAFF`.
- Profile rating-distribution bars are `#C3DBFF` — all five tiers share one colour;
  the tier is conveyed by the coloured label beside the bar, not the bar itself.

**Nav**

- Height is now an explicit **100px**, matching the Figma. It was previously
  content-driven and landed at 64px — a byproduct of the 24px wordmark plus 14px
  padding, never a decision.
- **Genres was cut from MVP** and removed from both branches of `SiteNav`. The
  `/genres` route still exists but is intentionally unlinked.

**Pages**

| Page | Change |
| --- | --- |
| Landing | Hero buttons to PT Serif Caption; removed the border-radius on the "What is Podtracker?" box (square in the frame, unlike the four rounded feature boxes) |
| Login / Signup | Nav removed entirely, matching the landing page; buttons `#7BBAFF`; every word PT Serif Caption; "Podcast Website" → "Podtracker"; fixed "Email adress" typo |
| Home | Review cards no longer print the podcast/episode name — that moved to a hover popup on the artwork. Added the new-user empty state, branched on `PodcastFollow` count |
| Following | All text PT Serif Caption; Favorites in the profile sub-nav now points here |
| Explore | Trending-user names/followers to Roboto |
| Profile | Edit profile + external link moved from the left column to under the avatar |

**Deletions and why they are not mistakes**

- `src/app/user/[username]/favorites/` was **deleted on purpose** — Sasha decided
  Favorites and Following are one feature. `AddFavoriteButton.tsx` and
  `FavoriteCard.tsx` were **moved to `src/components/`, not deleted**: they hold the
  working search-and-add and remove logic and are needed when `/following` gets
  wired to the `favorite` table. `src/app/api/favorites/route.ts` kept for the same
  reason. **Consequence: there is currently no way to add or remove a favorite
  anywhere in the UI.**
- Review cards omitting the podcast/episode name is deliberate. Don't add it back.

**Default avatar**

`public/default-avatar.webp` replaced three separate `picsum.photos` random-photo
fallbacks (profile page, settings, profile sub-header).

**Logo**

Sasha supplied `public/logo.png` (also `src/app/icon.png` as the favicon). Measured:
561×561, but the artwork occupies only 375×325 — **38.7% of the canvas is empty
padding**, so it renders ~40% smaller than its box. Edge transitions average 3.5px
against 1–2px for a clean vector export, meaning it was upscaled or lossily
recompressed somewhere. It is **not** currently in the nav, though recent Figma
frames show it there on a black tile. Sasha is sourcing a better original.

**Follow-ups**

- **Designed but never built:** landing v1 (post-launch — Popular reviews, Popular
  Lists, footer), and the `/following` empty state ("No Favorites… / Add Favorites").
  The latter cannot render at all while `FollowingGrid` is a hardcoded constant.
- **Diverges from Figma, undecided:** "See more" buttons are blue pills in the
  frames but transparent with a grey border in code; the 24px wordmark looks small
  in the now-100px nav; the nav logo tile is absent.
- Most pages still render from hardcoded constants. Sasha has said the placeholder
  podcasts and images don't matter — they go when the API work happens. Explore is
  intended to use **Spotify charts** until there is a real user base.

### 2026-08-13 — Connected Sasha's local machine to this repo; enforced pushing

- **Branch:** `main`
- **Requested by:** sashak@podtracker.studio — wanted every change from his local
  Claude Code sessions to reach this repo automatically, so his collaborator sees it.
- **Status:** Complete

**What changed**

- `C:\Users\sasha\Documents\podcast-website` was **not a git repository at all**.
  It is now a working copy tracking `origin/main`. This settles the "whose history
  is canonical" question left open in the entry below: there was no local history
  to preserve, so this repo's history is the only history. Nothing was lost — the
  remote was already ahead on 7 files and local had nothing unique.
- `CLAUDE.md` gained a **Committing and pushing** section recording Sasha's
  standing instruction, and a stale note claiming four TypeScript errors were
  outstanding was corrected — commit `8283d58` had already fixed them.
- Added `.claude/hooks/unpushed-work.sh`, a Stop hook that blocks the session
  ending when commits exist on no remote, or the working tree is dirty.

**Fixed a real bug: the change-log hook never worked on Windows**

`change-log-reminder.sh` called `jq` twice. **`jq` is not installed on Sasha's
machine** and is not on PATH. The `jq -n` that emits the block verdict therefore
failed with "command not found", the hook produced no output, and the stop was
never blocked. Change-log enforcement has been silently inert on this machine
since it was written. Both `jq` calls are replaced with `grep` and hand-rolled
JSON. The new hook avoids `jq` for the same reason.

**Files touched**

| File | Change |
| --- | --- |
| `CLAUDE.md` | Modified — added committing/pushing agreement; corrected stale TS-error note |
| `.claude/hooks/unpushed-work.sh` | Added — Stop hook blocking unpushed/uncommitted work |
| `.claude/hooks/change-log-reminder.sh` | Modified — removed the `jq` dependency that made it a no-op |
| `.claude/settings.json` | Modified — registered the new Stop hook alongside the existing one |
| `docs/change-log.md` | Modified — this entry |

**Follow-ups**

- `main` is **still not GitHub's default branch** — `origin/HEAD` points at
  `claude/change-log-documentation-mr4x5v`. Sasha cannot change it: he is not an
  admin on this repo; his collaborator is. Same blocker for making the repo
  private, which it currently is not.
- Hooks were verified by piping payloads directly and parsing the JSON. They were
  **not** observed firing at a real session stop, which happens outside the turn
  that wrote them.

### 2026-08-13 — Created `main` so a second person can work in this repo

- **Branch:** `main` (created), from `claude/change-log-documentation-mr4x5v`
- **Requested by:** Sasha — needs a collaborator to have access,
  which is the reason this work is happening in a shared repo at all.
- **Status:** Complete, with one manual step left to Sasha

**What changed**

`main` was created from the current branch and pushed. The repo previously had
no `main` at all — the Claude task branch was the default, which is not a
sensible thing for a second person to clone.

**Left to Sasha (cannot be done from here)**

1. Set `main` as the default branch: GitHub → Settings → General → Default branch.
2. Add the collaborator: GitHub → Settings → Collaborators.

**Unresolved: whose history is canonical**

Sasha said his local repo's commit history should be canonical. The zip carried
no `.git`, so `main` currently holds a single snapshot commit and none of that
history. These two facts are in tension and the reconciliation has not happened
yet. Until it does, treat `main` as "the code, correct; the history, incomplete".

The intended path is: push the local history to a branch, then replay this
repo's three commits (change-log system, hooks, type fix) on top of it, rather
than the reverse. Nothing here should be force-pushed over until that is decided.

- **Branch:** `claude/change-log-documentation-mr4x5v`
- **Requested by:** Sasha — explicitly asked for these, which
  `CLAUDE.md` requires before touching them.
- **Status:** Complete

**What changed**

Two lines, one in each file:

```ts
const added = [];                                    // was: implicitly any[]
const added: ReturnType<typeof randomEpisode>[] = []; // now
```

- `src/app/podcast/[id]/episodes/EpisodeListClient.tsx`
- `src/app/podcast/[id]/top-rated/TopRatedClient.tsx`

**Why this annotation**

`ReturnType<typeof randomEpisode>[]` rather than spelling out
`{ title: string; date: string }[]`, so the type follows `randomEpisode` if its
shape ever changes instead of silently drifting out of date. Both files define
their own local `randomEpisode`, so each resolves to its own type. Types are
erased at compile time, so this cannot alter runtime behaviour.

**Verified**

- `tsc --noEmit`: clean (was 4 errors).
- `npm run build`: succeeds, all 21 routes compile. It failed before this change,
  so the project is now deployable.
- Behaviour unchanged, checked in a browser against the production build: on
  `/podcast/jre/episodes` "Load more" takes the list 6 → 12, on
  `/podcast/jre/top-rated` 7 → 13, and the Newest/Oldest toggle reorders. No
  JavaScript errors on either page.
- `eslint`: 3 warnings, all pre-existing and in files not touched here
  (`ReviewWidget.tsx` and similar), 0 errors.

**Trap worth knowing: `npm run dev` does not hydrate in this container**

The dev server's HMR websocket (`ws://127.0.0.1:3000/_next/webpack-hmr`) cannot
connect here, and without it the client components never finish hydrating —
buttons render but do nothing. This looks exactly like a broken feature and
nearly got reported as one. It is an environment limitation, not an app bug:
the same interactions work correctly under `npm run build && npm run start`.

**To test anything interactive in this container, use the production server, not
`npm run dev`.** Also do not run `npm run build` while `npm run dev` is running —
they share `.next` and the build corrupts the running dev server's state.

---

### 2026-08-13 — Imported Sasha's existing codebase; removed the scaffold built earlier

- **Branch:** `claude/change-log-documentation-mr4x5v`
- **Requested by:** Sasha — supplied `podtrackercode.zip`, the
  real project, after the session had wrongly assumed the project was greenfield.
- **Status:** Complete

**What changed**

- The repository now contains Sasha's actual Podtracker codebase, verbatim: 21
  routes, 97 source files, Prisma schema, auth, and its own `CLAUDE.md`.
- The Next.js scaffold and landing page built earlier this session were removed
  from the working tree. They remain in history at commit `92b3ddb` if ever
  wanted.
- The change log system was preserved across the swap: `docs/change-log.md`,
  `.claude/hooks/`, `.claude/settings.json`. The change-log section was appended
  to the end of Sasha's `CLAUDE.md`; nothing he wrote was altered.
- His `.claude/skills/` (the Prisma skill set) sits alongside the hooks.

**Why the earlier work was discarded rather than merged**

It was superseded on every axis, and reading `CLAUDE.md` made that unambiguous:

| | Built earlier | Actual project |
|---|---|---|
| Styling | Tailwind v4 | CSS Modules + CSS variables (16 modules) |
| Next | 16.3.0 | 16.2.11 |
| Display font | Lora (a guess) | PT Serif Caption |
| Rating font | Roboto 900 | Londrina Solid |
| Nav | included Genres | Genres deliberately cut from MVP |
| Artwork | generated placeholders | real, from the iTunes API |

**The most important finding:** the landing page built earlier was *Landing v1
(post-launch)* — the version with Popular reviews and Popular Lists. Per
`CLAUDE.md` that version is designed but deliberately **not** built, held back
until there are roughly 5-10 users generating data, so those sections don't
render empty. Building it was not just redundant; it produced the variant that
was intentionally deferred. The live `/` is the pre-launch version and is
correct as it stands.

**Verified**

`npm install` clean (380 packages). `tsc --noEmit` reports exactly the four
pre-existing errors `CLAUDE.md` documents (`added` implicitly `any[]` in
`EpisodeListClient.tsx` and `TopRatedClient.tsx`) and nothing else, confirming
the transfer did not break anything. Those were left unfixed, as instructed.

**Running it in a fresh container**

Later in the same session the app was brought up successfully. Postgres is not
running by default but the server binary is present, so no install is needed:

```bash
service postgresql start
su - postgres -c "psql -c \"CREATE USER podtracker WITH PASSWORD 'podtracker' SUPERUSER;\""
su - postgres -c "psql -c 'CREATE DATABASE podtracker OWNER podtracker;'"
# write .env with DATABASE_URL + a generated SESSION_SECRET (see .env.example)
npx prisma migrate deploy && npx prisma generate
npm run dev
```

All routes then return 200 — `/`, `/explore`, `/following`, `/login`, `/signup`,
`/genres`, `/user/sasha` and its sub-pages — with `/home` correctly 307ing when
signed out, and no JavaScript errors on any page.

**What does NOT work in this container, and is not a bug**

Outbound requests to `itunes.apple.com` and `picsum.photos` are blocked by the
environment's network policy. Consequences: the landing page's Popular podcasts
grid renders empty, and some avatars are missing. Both work on a normal machine.
`getPopularPodcasts` degrades correctly — `Promise.allSettled` plus a filter, so
an unreachable API yields an empty list rather than an exception. Do not "fix"
either symptom here.

**Published preview**

<https://claude.ai/code/artifact/914224ae-4a60-4436-a55d-b7c08e344e3f> — a
static snapshot of landing / explore / profile / following with a tab switcher.
Point-in-time, not live; links are inert. Regenerate by rendering each route and
inlining CSS, fonts and same-origin images. Two traps: `next/font` declares
`--font-*` on classes that sit on `<html>` (== `:root`), so those variables must
be re-declared on `:root` or the page silently falls back to system fonts; and
images pointing at external placeholder hosts must be swapped for an inline
swatch, since the artifact sandbox blocks them and broken-image icons read as
defects.

**Follow-ups**

- `npm run build` still fails on the four documented TypeScript errors, so the
  project cannot be deployed until they are typed. Left alone per `CLAUDE.md`.
- The zip carried no `.git`, so none of Sasha's own commit history came across.
  What is on this branch is a single snapshot commit, not his real history.

**Process note**

The empty repo was read as greenfield. The phrasing "remind you of the project"
was a signal that prior work existed, and the right move was to ask whether
there was an existing codebase before scaffolding anything. Roughly an hour of
work went into a landing page that was already built, in the wrong stack, in a
variant that was deliberately on hold.

---

### 2026-08-13 — Scaffolded Next.js and built the landing page

> **Superseded** by the entry above. The code described here was removed from
> the working tree the same day; it survives only in commit `92b3ddb`. Do not
> treat any of it as the current state of the project.

- **Branch:** `claude/change-log-documentation-mr4x5v`
- **Requested by:** Sasha — supplied the project spec
  (`Rough_draft_for_Podcast_website_2.pdf`) and the Figma export of the landing
  page (`Landing_page_podcast_1.zip`), and asked for the first page to be built.
- **Status:** Complete

**What the project is**

Podtracker is a social platform for podcast listeners — log episodes, rate them,
write reviews, build lists, follow other users. Closest analogue is Letterboxd,
for podcasts instead of film.

The defining mechanic is the rating scale. Not 1-5 stars: five recommendation
buckets — Highly recommend / Recommend / Ok / Don't recommend / Didn't finish.
The spec explains why: the site exists to answer "is this episode worth my time
or should I skip it". Rating *distribution* is treated as first-class alongside
the average, because a polarizing episode and a mediocre one can average the
same.

**What changed**

- Scaffolded Next.js 16.3 (App Router) + React 19 + Tailwind v4 + TypeScript.
- Built the signed-out landing page from the five Figma frames, composed in
  frame order: nav (2), hero + popular podcasts (1), what is Podtracker (3),
  ratings + popular reviews (4), popular lists + footer (5).
- `lib/ratings.ts` holds the rating scale as one reusable module — it is the
  product's core mechanic and will be needed on every episode and show page.
- `lib/types.ts` + `lib/placeholder-data.ts` shape the data the way a podcast
  API returns it, so connecting one later is a data-source swap rather than a
  component rewrite.
- `components/Artwork.tsx` renders deterministic placeholder tiles (stable hue
  and initials derived from the title) with a `src` passthrough for when real
  artwork arrives.

**Files touched**

| File | Change |
| --- | --- |
| `app/layout.tsx`, `app/page.tsx`, `app/globals.css` | Modified — fonts, theme tokens, page composition |
| `components/*.tsx` | Added — 9 components, one per design section plus shared pieces |
| `lib/ratings.ts`, `lib/types.ts`, `lib/placeholder-data.ts` | Added — domain model and stand-in content |
| `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `.gitignore` | Added — scaffold config |
| `AGENTS.md` | Added — generated by `next dev`; re-added automatically if deleted |
| `docs/change-log.md` | Modified — this entry |

**Why these choices**

Stack was chosen by the user from options offered. Next.js over static HTML
because the spec describes a full social platform (feed, profiles, following,
lists, search) that a static page would have to be abandoned for.

Colors were sampled pixel-by-pixel from the Figma PNGs rather than eyeballed —
`#EBEDF0` canvas, `#C3DBFF` panels, `#7BBAFF` primary, and the five rating
colors. They live as tokens in `globals.css`.

The design defines one light appearance, so the scaffold's dark-mode block was
removed rather than inventing a dark variant nobody designed.

Fonts are Lora (serif headings) and Roboto (body). The Figma file does not name
its fonts; these are the closest free matches, and are a guess worth revisiting.

Placeholder artwork rather than the real cover art in the mockup: the user
confirmed an API will supply artwork later, and this avoids committing other
companies' images to a public repo.

**Reconciling spec against design — design won both times**

- Spec lists **four** rating options; the design shows **five** (adds "Didn't
  finish"). Built five.
- Spec's nav is "Home (Feed), Profile, (Following?), Explore"; the design
  resolves it to Home · Profile · Following · Explore · **Genres**. Built the
  design's version.

**Verified**

`tsc --noEmit` clean, `eslint` clean, production build succeeds. Rendered in
headless Chromium at 1546px and 390px: no horizontal overflow at either width,
no console or page errors.

Two rendering bugs were found by looking at the screenshots and fixed: episode
titles beginning with a number produced initials of "#A" instead of "AW", and
overlapping list-collage tiles repeated identical initials, which read as a
rendering fault. The collage now uses a bare `plain` variant.

**Published preview**

A static snapshot of the rendered page is published at
<https://claude.ai/code/artifact/914224ae-4a60-4436-a55d-b7c08e344e3f> — useful
for showing the page to someone without a checkout. It is a point-in-time
snapshot, not the live app: it does not update when the code changes, and its
links do not navigate. Regenerate it by rendering `/` and inlining the assets;
note that `next/font` declares `--font-*` on classes that sit on `<html>`, so
those variables must be re-declared on `:root` or the page silently falls back
to system fonts.

**Follow-ups**

- Every nav and card link points at a route that does not exist yet
  (`/explore`, `/podcast/[id]`, `/login`, …). Next prefetches links in view, so
  a page load fires ~15 background 404s. Harmless and invisible to users, and
  it disappears as those routes get built — but it is noise in devtools until
  then.
- No tests and no test runner. Nothing is asserted automatically; the
  verification above was manual.
- Fonts, and the exact `Genres` nav destination, are unconfirmed guesses.

---

### 2026-08-13 — Made change log updates automatic via hooks

- **Branch:** `claude/change-log-documentation-mr4x5v`
- **Requested by:** Sasha — asked that this log be appended to
  every time they ask for something or after a session of work, so the record is
  reliably there for future sessions rather than depending on memory.
- **Status:** Complete

**What changed**

- Added `.claude/hooks/session-base.sh` (SessionStart): records the commit the
  session began at, into `.git/claude-session-base`.
- Added `.claude/hooks/change-log-reminder.sh` (Stop): compares the files the
  session touched against `docs/change-log.md`, and blocks the session from
  ending with `decision: "block"` if work happened but the log went untouched.
- Added `.claude/settings.json` wiring both hooks up. Project-scoped and
  committed, so it applies to everyone who clones the repo.
- Expanded `CLAUDE.md` with a section documenting the enforcement and its
  limits.

**Files touched**

| File | Change |
| --- | --- |
| `.claude/hooks/session-base.sh` | Added — records session start commit |
| `.claude/hooks/change-log-reminder.sh` | Added — Stop hook that blocks on an unrecorded session |
| `.claude/settings.json` | Added — hook wiring |
| `CLAUDE.md` | Modified — documented the hooks and entry granularity |
| `docs/change-log.md` | Modified — this entry |

**Why**

The previous setup relied only on a `CLAUDE.md` instruction, which is a request
a session can silently skip. The hook is executed by the harness, so it does not
depend on the model noticing. Blocking was chosen over a passive notice because
a message that appears after the work is done is easy to ignore.

The baseline-commit approach exists because the obvious check — "is the working
tree dirty?" — reports nothing after a commit-and-push, which is exactly when a
session is ending and the log matters most. Comparing against the session's
starting commit catches that case.

Two deliberate exemptions keep the hook from crying wolf: changes confined to
`.claude/` don't trigger it, and `stop_hook_active` short-circuits it so a
blocked stop cannot loop. Both failure modes — missing or corrupt baseline file
— degrade to silence rather than blocking.

Behavior was verified across eight cases before the hooks were wired up: silent
on no changes / `.claude`-only / log-already-updated / `stop_hook_active`;
blocking on an uncommitted source file and on a committed-with-clean-tree
change; no crash on missing or garbage baseline.

**Follow-ups**

- The hooks were added *during* this session. Claude Code only watches settings
  directories that existed at session start, so they may not take effect until
  the next session in this repo. Not verified live — the assertion that they
  work rests on the scripted tests above, not on an observed firing.
- Per-request logging (an entry every single time the user asks something) was
  deliberately not implemented; see the note below.

**Rejected: one entry per request**

The literal request was to append "every time I ask something." That was
implemented as per-session-of-work instead, because an entry per message would
bury the decisions worth reading under routine back-and-forth, making the log
slower to read at exactly the moment it is needed. The hook fires per session,
which achieves the actual goal — nothing gets lost — without the noise. If the
finer granularity is wanted after all, the Stop hook is the place to change it.

---

### 2026-08-13 — Established the change log

- **Branch:** `claude/change-log-documentation-mr4x5v`
- **Requested by:** Sasha — asked for a document recording all
  changes and edits made, so the record can be referenced in later sessions when
  other users work in this repo with Claude.
- **Status:** Complete

**What changed**

- Created this change log, with usage instructions, an entry template, and the
  conventions above.
- Added a root `CLAUDE.md` that points future sessions at this file and instructs
  them to read it before starting and append to it when finishing. Without that
  pointer the log would exist but would not reliably be read or updated.

**Files touched**

| File | Change |
| --- | --- |
| `docs/change-log.md` | Added — this file |
| `CLAUDE.md` | Added — repo guidance directing sessions to read/update this log |

**Why**

The repository was completely empty at the time of this entry: no commits on any
branch, no files, and no remote branches. There was therefore **no prior work to
document** — this entry is the start of the history rather than a summary of
anything that came before it. The log was set up now so that the record exists
from the first commit onward instead of being reconstructed later from commit
messages, which lose the reasoning behind decisions.

`docs/change-log.md` was chosen over a root-level `CHANGELOG.md` to keep this
work log distinct from a conventional user-facing release changelog, leaving that
filename free for its usual purpose.

**Follow-ups**

- None.
