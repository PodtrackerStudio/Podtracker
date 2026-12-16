import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { PlayIcon } from "@/components/icons";
import { HAS_COMMUNITY_DATA } from "@/lib/community";
import { getTrendingEpisodes } from "@/lib/trendingEpisodes";
import { getPopularPodcasts } from "@/lib/popularPodcasts";
import styles from "./explore.module.css";
import { artworkSrcSet } from "@/lib/artwork";
import { CoverHints } from "@/components/CoverHints";

export const metadata: Metadata = {
  title: "Explore podcasts",
  description:
    "Today's most popular podcasts and trending episodes, with ratings and reviews from the Podtracker community.",
  alternates: { canonical: "/explore" },
};

// The Popular lists cards are mock rows with no real list behind them, so
// they have nowhere to go — /list/[id] renders real lists only now. They sit
// behind HAS_COMMUNITY_DATA and get real hrefs when real lists rank here.
const DEMO_LIST_HREF = "#";


const trendingUsers = [
  { id: "tony-soprano", name: "Tony Soprano", followers: "89k followers", img: "/explore/trending-tony-soprano.webp" },
  { id: "alexander-knysh", name: "Alexander Knysh", followers: "50k followers", img: "/explore/trending-alexander-knysh.jpg" },
  { id: "chris-williamson", name: "Chris Williamson", followers: "70k followers", img: "/explore/trending-chris-williamson.jpg" },
  { id: "elizabeth", name: "Elizabeth", followers: "55k followers", img: "/explore/trending-elizabeth.jpg" },
  { id: "jay-shetty", name: "Jay Shetty", followers: "70k followers", img: "/explore/trending-jay-shetty.jpg" },
];

const popularLists = [
  { id: "l1", author: "Alexander Knysh", avatar: "/default-avatar.webp", title: "Joe Rogan MMA show", more: 150, gallery: ["/explore/list-mma-1.jpg", "/explore/list-mma-2.jpg", "/placeholder-cover.svg"] },
  { id: "l2", author: "James", avatar: "/default-avatar.webp", title: "Shane Gillis episodes", more: 40, gallery: ["/explore/list-gillis-1.jpg", "/explore/list-gillis-2.jpg", "/explore/list-gillis-3.jpg"] },
  { id: "l3", author: "Ryan Jones", avatar: "/default-avatar.webp", title: "Watch to fix your sleep", more: 10, gallery: ["/explore/list-sleep-1.webp", "/explore/list-sleep-2.jpg", "/explore/list-sleep-3.jpg"] },
];

const curatedLists = [
  { id: "top-shows", title: "Top rated shows", img: "/explore/curated-top-rated-shows.jpg" },
  { id: "top-episodes", title: "Top rated episodes", img: "/explore/curated-top-rated-episodes.jpg" },
  { id: "most-popular", title: "Most popular shows", img: "/explore/curated-most-popular-shows.webp" },
];

export default async function ExplorePage() {
  // Both from Apple's charts — real popularity, replacing hardcoded lists.
  // Fetched together: the episode chart resolves feeds, so it's the slower one.
  // `false` is the third argument, and it is why this row is reliable now.
  //
  // It used to resolve each entry to its exact episode page, which means
  // parsing that show's RSS feed. `fetchPodcastFeed`'s cache is per server
  // instance and every Vercel instance starts cold, and the feeds are too large
  // for Next's fetch cache to hold, so rendering this row meant parsing up to a
  // dozen multi-megabyte feeds from scratch — under a 20s budget, inside a page
  // that is also statically regenerated. That is the fragile path, and the full
  // list behind "See full list" has always passed `false` and has never broken.
  //
  // The cost is that a thumbnail links to `/episode/find`, which resolves that
  // one show's feed on click, instead of straight to the episode. One feed on
  // demand beats twelve on every render, and the link reaches the same page.
  const [topPodcasts, trendingEpisodes] = await Promise.all([
    getPopularPodcasts(8),
    getTrendingEpisodes(8, "us", false),
  ]);

  return (
    <>
      <SiteNav active="explore" />

      <main className={styles.main}>
        <section className={styles.hero}>
          <h1>Discover more podcasts!</h1>
        </section>

        <section>
          <div className={styles.sectionHeaderRow}>
            <h2 className={styles.sectionTitle}>Top podcasts of today</h2>
            <Link href="/explore/top-podcasts" className={styles.seeFullLink}>
              See full list →
            </Link>
          </div>
          {/* This grid is the first thing on the page, so its CDN is dialled
              up front rather than when the first <img> is parsed. */}
          <CoverHints from={topPodcasts.slice(0, 3).map((p) => p.artworkUrl)} />
          <div className={styles.coverGrid}>
            {topPodcasts.map((p, i) => (
              <Link className={styles.coverCard} href={`/podcast/${p.id}`} key={p.id}>
                {/* The top row is above the fold on any screen, and a lazy
                    image there is deferred until layout instead of being found
                    by the preload scanner — which is the slowest way to load
                    the first thing somebody sees. Everything past it stays
                    lazy. */}
                {/* srcset, not one fixed size: these cards are ~123px at
                    eight columns and ~155px at four, and a screen past 2x
                    needs more than the single 300px `artworkAt` would pick.
                    The browser knows both numbers; we do not. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  loading={i < 8 ? "eager" : "lazy"}
                  decoding="async"
                  {...artworkSrcSet(p.artworkUrl, 150)}
                  alt="Podcast cover"
                />
                <div className={styles.hoverCard}>
                  <div className={styles.hoverCardTitle}>{p.title}</div>
                  <div className={styles.hoverCardDate}>{p.artistName}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Hidden entirely when the chart gives nothing back, rather than
            rendering a heading over an empty grid — which is how the 2026-10-04
            report looked: "Popular episodes" and a "See full list" link with a
            blank space under them. Matches how every other section on the site
            behaves when it has no content. */}
        {trendingEpisodes.length > 0 && (
          <>
        <hr className="divider" />

        <section>
          <div className={styles.sectionHeaderRow}>
            <h2 className={styles.sectionTitle}>Popular episodes</h2>
            <Link href="/explore/trending-episodes" className={styles.seeFullLink}>
              See full list →
            </Link>
          </div>
          <div className={styles.episodeGrid}>
            {trendingEpisodes.map((ep) => (
              <Link className={styles.episodeThumb} href={ep.href} key={ep.id}>
                {/* Same grid, same sizes — see the note above. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" {...artworkSrcSet(ep.artworkUrl, 150)} alt="Episode thumbnail" />
                <div className={styles.playOverlay}>
                  <PlayIcon />
                </div>
                <div className={styles.hoverCard}>
                  <div className={styles.hoverCardTitle}>{ep.title}</div>
                  {/* The show name, not a date — the chart carries no date. */}
                  <div className={styles.hoverCardDate}>{ep.showName}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
          </>
        )}

        {/* Trending users, Popular lists and Curated lists all rank things that
            only exist once people are using the site — followers, user-made
            lists, top-rated shows. The page stops after Popular episodes until
            then, matching Sasha's no-users frame. */}
        {HAS_COMMUNITY_DATA && (
          <>
        <hr className="divider" />

        <section>
          <div className={styles.sectionHeaderRow} style={{ marginBottom: 24 }}>
            <h2 className={styles.sectionTitle}>Trending users</h2>
            <a href="#" className={styles.seeFullLink}>
              See more →
            </a>
          </div>
          <div className={styles.trendingGrid}>
            {trendingUsers.map((u) => (
              <Link className={styles.trendingCard} href={`/user/${u.id}`} key={u.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" className={styles.trendingAvatar} src={u.img} alt={u.name} />
                <span className={styles.trendingName}>{u.name}</span>
                <span className={styles.trendingFollowers}>{u.followers}</span>
              </Link>
            ))}
          </div>
        </section>

        <hr className="divider" />

        <section>
          <div className={styles.sectionHeaderRow} style={{ marginBottom: 24 }}>
            <h2 className={styles.sectionTitle}>Popular lists</h2>
            <a href="#" className={styles.seeFullLink}>
              See more →
            </a>
          </div>
          <div className={styles.listsGrid}>
            {popularLists.map((l) => (
              <Link className={styles.listCard} href={DEMO_LIST_HREF} key={l.id}>
                <div className={styles.listGallery}>
                  {l.gallery.map((src) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" decoding="async" src={src} alt={l.title} key={src} />
                  ))}
                  <span className={styles.listGalleryBadge}>+{l.more}</span>
                </div>
                <div className={styles.listMeta}>
                  <div className={styles.listAuthor}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" className={styles.avatar} src={l.avatar} alt="" />
                    <span className={styles.reviewerName}>{l.author}</span>
                  </div>
                  <div className={styles.listTitle}>{l.title}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <hr className="divider" />

        <section>
          <h2 className={styles.sectionTitle} style={{ marginBottom: 24 }}>
            Curated lists
          </h2>
          <div className={styles.curatedGrid}>
            {curatedLists.map((c) => (
              <div className={styles.curatedCard} key={c.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src={c.img} alt={c.title} />
                <div className={styles.curatedOverlay}>
                  <span>{c.title}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
          </>
        )}
      </main>

      <SiteFooter />
    </>
  );
}
