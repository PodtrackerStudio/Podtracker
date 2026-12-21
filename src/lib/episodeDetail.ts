import { lookupPodcast, fetchPodcastFeed, searchEpisodes, FeedFetchError } from "./podcastApi";
import { episodeKeyFromGuid, unscopedGuid } from "./episodeKey";
import { db } from "./db";
import { feedTextToPlain } from "./feedText";
import { cache } from "react";

export type EpisodeDetail = {
  /** Hashed guid — the route key. */
  id: string;
  guid: string;
  podcastId: string;
  podcastTitle: string;
  title: string;
  date: string;
  /** "2h 14m", or "" when the feed omits a duration. */
  duration: string;
  coverUrl: string;
  description: string;
  /** Route keys of the neighbours, for the Previous / Next controls. */
  previousId: string | null;
  nextId: string | null;
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : dateFormatter.format(d);
}

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "";
  // Rounded to whole minutes first, then split. Rounding the remainder instead
  // turned 1:59:45 into "1h 60m".
  const total = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// Was a private copy here that removed tags but left entities alone, so an
// episode summary containing `&amp;` or `&#39;` printed them literally. Moved to
// `feedText.ts` (2026-10-22) and shared with `podcastApi.ts`, which needed the
// same thing for show descriptions — two copies of this would drift.
const stripHtml = feedTextToPlain;

/**
 * Signals that a sentence is promotional rather than part of the summary.
 *
 * Podcast feed descriptions almost always run: the actual summary, then the
 * guest's own links, then sponsor reads, then network ad boilerplate. A real
 * example from JRE #2542:
 *
 *   "Steve Hilton is a businessman, political commentator, author, and
 *    Republican candidate for governor of California. www.youtube.com/@…
 *    Perplexity: Download the app… Use code ROGAN at BlueChew.com to get 10%
 *    OFF… Learn more about your ad choices. Visit podcastchoices.com/adchoices"
 *
 * Only the first sentence is the summary.
 */
const PROMO_SIGNALS = [
  /https?:\/\//i,
  /\bwww\./i,
  /\.(com|net|org|io|co|fm)\b/i,
  /\buse code\b/i,
  /\bpromo code\b/i,
  /\d+%\s*off\b/i,
  /\bbrought to you by\b/i,
  /\bsponsor(ed|s|ship)?\b/i,
  /\bad choices\b/i,
  /\badvertising inquiries\b/i,
  /\bprivacy & opt-?out\b/i,
  /\bdownload the app\b/i,
  /\bsign up\b/i,
  /\bfree trial\b/i,
  /\bdiscount\b/i,
];

/**
 * Keeps the summary and drops the sponsorship tail.
 *
 * Takes sentences from the start and stops at the first promotional one, since
 * the ordering is reliable — once a feed starts selling, it does not go back to
 * describing the episode.
 *
 * Falls back to the first sentence if that leaves nothing, so a description
 * whose opening line happens to contain a link still shows something rather
 * than going blank.
 */
export function summaryOnly(text: string): string {
  const clean = stripHtml(text);
  if (!clean) return "";

  const sentences = clean.split(/(?<=[.!?])\s+/);
  const kept: string[] = [];

  for (const sentence of sentences) {
    if (PROMO_SIGNALS.some((re) => re.test(sentence))) break;
    kept.push(sentence);
  }

  const summary = kept.join(" ").trim();
  return summary || sentences[0]?.trim() || "";
}

export type EpisodeListEntry = {
  /** Hashed guid — the route key. */
  id: string;
  title: string;
  date: string;
  /** Episode artwork, falling back to the show cover. */
  img: string;
};

export type EpisodePage = {
  podcastTitle: string;
  episodes: EpisodeListEntry[];
  /** How many episodes the feed has in all, so the page knows when to stop. */
  total: number;
  isLive: boolean;
};

export type EpisodeSort = "newest" | "oldest";

/** The most one request may ask for. */
export const EPISODE_PAGE_MAX = 50;

export { EPISODE_PAGE_SIZE } from "./episodePaging";

/**
 * One page of a show's episodes, for the full episode list page and the
 * `/api/podcast/[id]/episodes` route its "Load more" calls.
 *
 * **Paged since 2026-11-06.** It used to return the whole feed, which the page
 * shipped to the browser in one piece although it shows 20 at a time:
 * Joe Rogan's list was 928 KB of HTML for 2,700 episodes, mostly never
 * displayed. Only the requested slice is mapped and hashed. The feed itself is
 * cached in memory (see `fetchPodcastFeed`), so asking for page two costs no
 * second fetch or parse.
 *
 * Never throws; an unreachable feed yields an empty page the client can render
 * honestly rather than a 500.
 */
export async function getEpisodePage(
  podcastId: string,
  { sort = "newest", offset = 0, limit = 20 }: { sort?: EpisodeSort; offset?: number; limit?: number } = {},
): Promise<EpisodePage> {
  const empty = { podcastTitle: "", episodes: [], total: 0, isLive: false };
  if (!/^\d+$/.test(podcastId)) return empty;

  const podcast = await lookupPodcast(podcastId).catch(() => null);
  if (!podcast?.feedUrl) return empty;

  const feed = await fetchPodcastFeed(podcast.feedUrl).catch(() => null);
  if (!feed) return { podcastTitle: podcast.title, episodes: [], total: 0, isLive: false };

  const all = feed.episodes;
  const start = Math.max(0, Math.floor(offset));
  const count = Math.min(EPISODE_PAGE_MAX, Math.max(1, Math.floor(limit)));
  // The feed is newest-first (sorted in `fetchPodcastFeed`), so "oldest" reads
  // it from the other end without copying all of it.
  // Past the end is an empty page. Without the guard, "oldest" computed a
  // negative slice end, which `slice` reads as counting from the end — so a
  // stale offset returned the *newest* episodes as if they were older ones.
  const slice =
    start >= all.length
      ? []
      : sort === "oldest"
        ? all.slice(Math.max(0, all.length - start - count), all.length - start).reverse()
        : all.slice(start, start + count);

  return {
    podcastTitle: podcast.title,
    episodes: slice.map((e) => ({
      id: episodeKeyFromGuid(e.guid),
      title: e.title,
      date: formatDate(e.publishedAt),
      // Many feeds set per-episode art; the rest inherit the show cover.
      img: e.coverUrl ?? podcast.artworkUrl,
    })),
    total: all.length,
    isLive: true,
  };
}

/**
 * Why this is a three-way result and not `EpisodeDetail | null`.
 *
 * It used to be nullable, and the page turned every null into `notFound()`.
 * That conflated two very different things: **"no episode has this key"** and
 * **"iTunes or the feed host did not answer just now"**. The second is
 * transient, and a 404 for it tells the reader an episode that exists does not.
 *
 * It bit for real on 2026-08-27: every trending episode on Explore 404'd, and
 * the same URLs returned 200 minutes later untouched. Explore resolves up to
 * twelve feeds concurrently to build that row, and the burst was enough to make
 * the next lookup fail — so the links Explore had just produced were dead by
 * the time anyone clicked one.
 */
export type EpisodeLookup =
  | { status: "ok"; episode: EpisodeDetail }
  | { status: "not-found" }
  | { status: "unavailable" };

/**
 * Two extra attempts, ~250ms then ~600ms.
 *
 * Scoped to this path on purpose. The podcast page degrades to a placeholder
 * and the list pages never touch a feed, so nowhere else turns a hiccup into a
 * wrong answer; making every caller slower on failure would buy nothing.
 */
async function withRetry<T>(attempt: () => Promise<T>): Promise<T | null> {
  const delays = [250, 600];
  for (let i = 0; i <= delays.length; i++) {
    try {
      return await attempt();
    } catch {
      if (i === delays.length) return null;
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
  return null;
}

/**
 * Everything the episode page needs, from the show's own RSS feed.
 *
 * The whole feed is searched rather than the four-episode "Recent episodes"
 * slice, so any episode has a page — which is the point. Feeds are cached for
 * an hour by `fetchPodcastFeed`, so this is one request per show per hour
 * however many episode pages get opened.
 *
 * **It no longer answers an unrecognised key with a stand-in.** It used to
 * return a fabricated "Inside Modern Politics – Ezra Klein" episode, so a broken
 * link was indistinguishable from a working one — four separate pages shipped
 * links built from database cuids and nothing ever visibly failed.
 */
/** Shared by `generateMetadata` and the page within one request; see `getPodcastDetail`. */
export const getEpisodeDetail = cache(loadEpisodeDetail);

/**
 * The feed first, then whatever this site already stored.
 *
 * **Only a `not-found` falls through.** That is the feed giving a real answer:
 * it loaded, and this episode is not in it. `unavailable` means an outage, and
 * the right response to an outage is the retry the error page invites — not a
 * page quietly built from older data with nothing to say it is older.
 */
async function loadEpisodeDetail(podcastId: string, episodeKey: string): Promise<EpisodeLookup> {
  const fromFeed = await episodeFromFeed(podcastId, episodeKey);
  if (fromFeed.status !== "not-found") return fromFeed;
  return episodeFromDatabase(podcastId, episodeKey);
}

/**
 * The episode as Podtracker stored it, for when the feed can no longer produce
 * it.
 *
 * **Why this exists.** Episode pages are built from the live RSS feed, so an
 * episode that leaves the feed left the site with it — including one somebody
 * here rated, reviewed or queued. Plenty of shows publish only their recent
 * episodes, and a subscriber-only show is paywalled outright. Reported
 * 2026-12-21: an episode added to Next listening 404'd from its own tile,
 * while its title, artwork and description sat in the `Episode` table the
 * whole time.
 *
 * `recoverFromHint` below already covered part of this, but only for a link
 * carrying `?t=` — which Podtracker's own search produces and nothing else
 * does. A link from a list, the diary or Next listening has no hint, so it had
 * no recovery at all.
 *
 * **It can only keep a page that was already real.** The row has to exist and
 * its guid has to hash to the key in the URL, so this cannot conjure a page
 * for an invented id.
 *
 * **Neighbours come back null on purpose.** Previous and Next are the feed's
 * ordering; these rows are whichever episodes somebody happened to touch, so
 * guessing from them would point at the wrong episodes.
 */
async function episodeFromDatabase(podcastId: string, episodeKey: string): Promise<EpisodeLookup> {
  try {
    const rows = await db.episode.findMany({
      where: { podcast: { externalId: podcastId }, externalId: { not: null } },
      select: {
        externalId: true,
        title: true,
        description: true,
        coverUrl: true,
        durationSeconds: true,
        publishedAt: true,
        podcast: { select: { title: true, coverUrl: true } },
      },
      // The route key is a hash, so the only way to match is to hash each row.
      // This table holds just the episodes somebody here interacted with, so
      // it stays small for a long while; the cap is a bound, not a budget.
      take: 1000,
    });

    const row = rows.find((e) => e.externalId && episodeKeyFromGuid(e.externalId) === episodeKey);
    if (!row?.externalId) return { status: "not-found" };

    return {
      status: "ok",
      episode: {
        id: episodeKey,
        guid: unscopedGuid(row.externalId),
        podcastId,
        podcastTitle: row.podcast.title,
        title: row.title,
        date: formatDate(row.publishedAt.toISOString()),
        duration: formatDuration(row.durationSeconds),
        coverUrl: row.coverUrl ?? row.podcast.coverUrl ?? "",
        description: summaryOnly(row.description),
        previousId: null,
        nextId: null,
      },
    };
  } catch {
    // A database that cannot answer is no worse than the feed that already
    // said no. This is a second opinion, not a route anything depends on.
    return { status: "not-found" };
  }
}

async function episodeFromFeed(podcastId: string, episodeKey: string): Promise<EpisodeLookup> {
  // Legacy slug ids ("jre", "modern-wisdom") are not iTunes ids and have no
  // feed behind them. Genuinely nothing to find, so not a retry case.
  if (!/^\d+$/.test(podcastId)) return { status: "not-found" };

  // `lookupPodcast` signals its two outcomes differently: it **throws** when
  // iTunes itself fails, and returns **null** when iTunes answers perfectly
  // well and has no such show — a wrong, deleted or delisted id. `withRetry`
  // only retries a throw, so a null reaching here was answered definitively.
  //
  // Collapsing both into `unavailable` made the page throw, so a podcast id
  // that does not exist served a **500 crash page** instead of a 404. The show
  // page already gets this right for the same case (it falls back to
  // `placeholderDetail`), so `/podcast/<bad-id>` rendered while
  // `/podcast/<bad-id>/episode/<key>` crashed.
  //
  // The object wrapper is what keeps the two apart: `withRetry` returns null
  // only when every attempt threw, so `{ podcast: null }` can only mean "asked
  // and answered, no such show".
  const lookup = await withRetry(async () => ({ podcast: await lookupPodcast(podcastId) }));
  if (!lookup) return { status: "unavailable" };
  if (!lookup.podcast) return { status: "not-found" };
  const podcast = lookup.podcast;
  // A show that resolves but publishes no feed has no episodes to show. That
  // is an answer, not an outage.
  if (!podcast.feedUrl) return { status: "not-found" };

  // Same shape as the lookup above, for the same reason: the feed host refusing
  // us and the feed host being down are different answers.
  //
  // A **4xx is final** — overwhelmingly a paid or subscriber-only show, whose
  // Apple listing is public while its feed answers 401/403 to anyone without a
  // token. Retrying it twice and then reporting an outage is what made those
  // shows serve a crash page. There is no episode list to show and there never
  // will be without credentials, so it is `not-found`: an answer, like a show
  // with no feed URL at all.
  const feedResult = await withRetry(async () => {
    try {
      return { feed: await fetchPodcastFeed(podcast.feedUrl!) };
    } catch (error) {
      if (error instanceof FeedFetchError && error.permanent) return { feed: null };
      throw error;
    }
  });
  if (!feedResult) return { status: "unavailable" };
  if (!feedResult.feed) return { status: "not-found" };
  const feed = feedResult.feed;

  const index = feed.episodes.findIndex((e) => episodeKeyFromGuid(e.guid) === episodeKey);
  // The feed was read successfully and nothing in it matches, so this really is
  // a dead link — the one case that should 404.
  if (index === -1) return { status: "not-found" };

  const episode = feed.episodes[index];
  // Feeds are newest-first, so the *newer* neighbour is the lower index.
  const newer = feed.episodes[index - 1];
  const older = feed.episodes[index + 1];

  return {
    status: "ok",
    episode: {
      id: episodeKey,
      guid: episode.guid,
      podcastId,
      podcastTitle: podcast.title,
      title: episode.title,
      date: formatDate(episode.publishedAt),
      duration: formatDuration(episode.durationSeconds),
      coverUrl: episode.coverUrl ?? podcast.artworkUrl,
      description: summaryOnly(episode.description),
      previousId: older ? episodeKeyFromGuid(older.guid) : null,
      nextId: newer ? episodeKeyFromGuid(newer.guid) : null,
    },
  };
}

/**
 * Last resort when the feed cannot produce the episode: rebuild it from
 * Apple's episode search, using the title the search result carried in `?t=`.
 *
 * **Why this exists.** The feed path has two failure modes that are not the
 * user's fault and not transient. Apple's episode search returns shows its
 * lookup endpoint will not serve, so the show cannot be resolved at all
 * (`lookup?id=6822357740` → `resultCount: 0`, 2026-11-06, for an episode
 * Podtracker's own search had just listed). And plenty of feeds publish only
 * recent episodes, so anything older than the window is simply not in them.
 * In both cases search had already shown the episode, with its title, artwork
 * and date, and clicking it led to a dead page.
 *
 * **It cannot be spoofed into showing the wrong episode.** The title only
 * decides *what to search for*; a candidate is accepted solely because
 * `episodeKeyFromGuid(candidate.guid)` equals the key already in the URL. A
 * wrong, stale or hand-edited `t` finds nothing and the page 404s as before.
 * Where several results share that hash, the one whose show id also matches
 * the route wins.
 *
 * What comes back is thinner than the feed version by necessity: Apple's
 * search carries no episode description and knows nothing of neighbours, so
 * there is no summary and no Previous/Next. Everything needed to rate, review
 * and list the episode is there, which is the point of the page.
 *
 * Never throws — this is already the fallback, and a failure here must leave
 * the 404 the caller was about to render.
 */
export async function recoverEpisodeFromSearch(
  podcastId: string,
  episodeKey: string,
  titleHint: string,
): Promise<EpisodeDetail | null> {
  if (!podcastId || !episodeKey || typeof titleHint !== "string" || !titleHint.trim()) return null;

  try {
    const results = await searchEpisodes(titleHint, 25);
    const matches = results.filter((r) => episodeKeyFromGuid(r.guid) === episodeKey);
    if (matches.length === 0) return null;

    // The guid hash is the real check; the show id only breaks a tie.
    const episode = matches.find((r) => String(r.showItunesId) === podcastId) ?? matches[0];

    return {
      id: episodeKey,
      guid: episode.guid,
      podcastId,
      podcastTitle: episode.showTitle,
      title: episode.title,
      date: formatDate(episode.releaseDate),
      duration: formatDuration(episode.durationSeconds),
      coverUrl: episode.artworkUrl,
      // Apple's search carries no description, and an invented one would be
      // worse than none. The page renders an empty paragraph.
      description: "",
      // Neighbours come from feed order, which is exactly what is missing.
      previousId: null,
      nextId: null,
    };
  } catch {
    return null;
  }
}
