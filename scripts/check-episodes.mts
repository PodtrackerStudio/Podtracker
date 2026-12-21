/**
 * Which stored episodes have left their shows' feeds? — `npm run check:episodes`
 *
 * **Why this exists.** Episode pages are built from each show's live RSS feed,
 * but feeds are mutable: plenty of shows publish only their recent episodes,
 * subscriber-only shows paywall theirs, and a host migration can rewrite every
 * guid in one go. Any of those makes an episode somebody here rated, reviewed
 * or queued disappear from the feed it came from.
 *
 * Since 2026-12-21 the episode page falls back to the stored row, so those
 * pages render again (see `episodeFromDatabase` in `lib/episodeDetail.ts`).
 * This script is the other half: it says **how many there are and which**, so
 * the fallback's size is known rather than guessed at.
 *
 * **It also separates the causes**, which matters because they are not equally
 * bad. An episode whose title still appears in the feed under a different guid
 * has not gone anywhere — the show changed its ids, and the two copies will
 * accumulate ratings separately from now on. That is worth knowing about; an
 * old episode falling off a truncated feed is just how podcasting works.
 *
 * **Read-only.** The only statement is a SELECT, and the only writes anywhere
 * are to stdout. Prints podcast and episode titles, which are public, and no
 * user data at all.
 *
 * Feeds are large and parse slowly — JRE's is ~3.5s single-threaded — so shows
 * are fetched one at a time and progress is printed as it goes. A few dozen
 * shows is a couple of minutes.
 */

import { pathToFileURL } from "node:url";
import pg from "pg";
import { episodeKeyFromGuid } from "../src/lib/episodeKey";
import { lookupPodcast, fetchPodcastFeed } from "../src/lib/podcastApi";
import type { FeedEpisode } from "../src/lib/podcastApi";

const { Pool } = pg;

/** Copied from the other check scripts so they behave the same about TLS. */
function sslConfig(connectionString: string) {
  if (!connectionString) return undefined;
  if (/[?&]sslmode=/i.test(connectionString)) return undefined;
  try {
    const host = new URL(connectionString).hostname;
    if (["localhost", "127.0.0.1", "::1"].includes(host) || host.endsWith(".local")) return undefined;
  } catch {
    return undefined;
  }
  return { rejectUnauthorized: true };
}

function heading(text: string) {
  console.log(`\n${text}\n${"-".repeat(text.length)}`);
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Loose enough to survive a show re-titling an episode slightly. */
export function normaliseTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export type StoredEpisode = { guid: string; title: string; year: number | null };

export type Verdict = { episode: StoredEpisode; state: "present" | "renamed" | "gone" };

/**
 * The heart of it: which stored episodes a feed can still produce a page for.
 *
 * Matching is by **route key**, not by raw guid, because that is what a URL
 * carries and what the page looks an episode up by. A stored `externalId` may
 * be show-scoped (`pt-show:<id>::<guid>`) while the feed carries the bare guid
 * — `episodeKeyFromGuid` reconciles the two, so this must not compare the
 * strings itself.
 *
 * "renamed" is the interesting verdict: the key is gone but the title is still
 * in the feed, so the episode is still published under a new id.
 */
export function compareWithFeed(stored: StoredEpisode[], feed: FeedEpisode[]): Verdict[] {
  const keys = new Set(feed.map((e) => episodeKeyFromGuid(e.guid)));

  // Titles that normalise to nothing — "!!!", "—", an empty title — are left
  // out, or every one of them would match every other and be reported as the
  // same episode renamed.
  const titles = new Set(feed.map((e) => normaliseTitle(e.title)).filter((t) => t !== ""));

  return stored.map((episode) => {
    if (keys.has(episodeKeyFromGuid(episode.guid))) return { episode, state: "present" };
    const title = normaliseTitle(episode.title);
    if (title !== "" && titles.has(title)) return { episode, state: "renamed" };
    return { episode, state: "gone" };
  });
}

type Row = {
  guid: string;
  title: string;
  publishedAt: Date | null;
  show_id: string;
  show_title: string;
};

async function loadStoredEpisodes(url: string): Promise<Row[]> {
  const pool = new Pool({ connectionString: url, ssl: sslConfig(url), max: 1 });
  try {
    const { rows } = await pool.query<Row>(`
      SELECT e."externalId" AS guid,
             e.title,
             e."publishedAt",
             p."externalId" AS show_id,
             p.title        AS show_title
      FROM "Episode" e
      JOIN "Podcast" p ON p.id = e."podcastId"
      WHERE e."externalId" IS NOT NULL
        AND p."externalId" IS NOT NULL
      ORDER BY p.title, e."publishedAt" DESC
    `);
    return rows;
  } finally {
    await pool.end();
  }
}

async function main() {
  try {
    process.loadEnvFile(".env");
  } catch {
    console.log("No .env here — reading the environment instead.");
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("\nDATABASE_URL is not set. `npm run check:env` diagnoses that.\n");
    process.exitCode = 1;
    return;
  }

  const rows = await loadStoredEpisodes(url);
  if (rows.length === 0) {
    console.log("\nNo stored episodes to check.\n");
    return;
  }

  const byShow = new Map<string, Row[]>();
  for (const row of rows) {
    const list = byShow.get(row.show_id);
    if (list) list.push(row);
    else byShow.set(row.show_id, [row]);
  }

  console.log(`\nChecking ${rows.length} stored episode(s) across ${byShow.size} show(s).`);
  console.log("Each show means one iTunes lookup and one feed download, so this takes a minute.\n");

  const problems: { show: string; episode: StoredEpisode; state: "renamed" | "gone" }[] = [];
  const unchecked: { show: string; why: string }[] = [];
  let present = 0;

  for (const [showId, episodes] of byShow) {
    const showTitle = episodes[0].show_title;
    process.stdout.write(`  ${showTitle} … `);

    // The two steps fail for different reasons and are reported separately:
    // iTunes not answering is worth retrying, a feed host refusing may not be.
    let feedUrl: string | null;
    try {
      feedUrl = (await lookupPodcast(showId))?.feedUrl ?? null;
    } catch (error) {
      console.log("iTunes lookup failed — skipped");
      unchecked.push({ show: showTitle, why: `iTunes lookup failed: ${message(error)}` });
      continue;
    }
    if (!feedUrl) {
      console.log("no feed on iTunes — skipped");
      unchecked.push({ show: showTitle, why: "iTunes lists no feed for this show (delisted?)" });
      continue;
    }

    let feed;
    try {
      feed = await fetchPodcastFeed(feedUrl);
    } catch (error) {
      console.log("feed would not download — skipped");
      unchecked.push({ show: showTitle, why: `feed would not download: ${message(error)}` });
      continue;
    }

    const stored: StoredEpisode[] = episodes.map((e) => ({
      guid: e.guid,
      title: e.title,
      year: e.publishedAt?.getUTCFullYear() ?? null,
    }));

    let missing = 0;
    for (const verdict of compareWithFeed(stored, feed.episodes)) {
      if (verdict.state === "present") {
        present++;
        continue;
      }
      missing++;
      problems.push({ show: showTitle, episode: verdict.episode, state: verdict.state });
    }

    console.log(`${feed.episodes.length} in feed, ${episodes.length} stored, ${missing} missing`);
  }

  heading("Result");
  console.log(`  still in their feed : ${present}`);
  console.log(`  missing             : ${problems.length}`);
  if (unchecked.length) console.log(`  could not check     : ${unchecked.length}`);

  const gone = problems.filter((p) => p.state === "gone");
  const renamed = problems.filter((p) => p.state === "renamed");

  if (gone.length) {
    heading("No longer in their feed");
    console.log("  These render from the stored row instead (since 2026-12-21).");
    console.log("  Old ones are ordinary feed truncation; a recent one is more likely");
    console.log("  a show that paywalled its back catalogue.\n");
    for (const p of gone) {
      console.log(`  ${p.show}`);
      console.log(`    ${p.episode.title}${p.episode.year ? ` (${p.episode.year})` : ""}`);
    }
  }

  if (renamed.length) {
    heading("Still published, under a different guid");
    console.log("  The show changed its episode ids. Each of these now exists twice as");
    console.log("  far as this site is concerned: the stored copy holding the existing");
    console.log("  ratings, and the feed's copy at a new URL collecting its own. Nothing");
    console.log("  is broken, but the two never merge on their own.\n");
    for (const p of renamed) {
      console.log(`  ${p.show}`);
      console.log(`    ${p.episode.title}${p.episode.year ? ` (${p.episode.year})` : ""}`);
    }
  }

  if (unchecked.length) {
    heading("Could not check");
    for (const u of unchecked) console.log(`  ${u.show}\n    ${u.why}`);
    console.log("\n  A show here was counted neither way — try again, since a feed host");
    console.log("  refusing one request often serves the next.");
  }

  console.log("");
}

// Importable by its own test; runs the report only when invoked directly.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
