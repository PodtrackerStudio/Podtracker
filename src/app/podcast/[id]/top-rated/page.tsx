import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { getPodcastDetail } from "@/lib/podcastDetail";
import { getTopRatedEpisodes } from "@/lib/topRatedEpisodes";
import { getListsFeaturingPodcast } from "@/lib/podcastLists";
import { artworkAt } from "@/lib/artwork";
import { JsonLd } from "@/components/JsonLd";
import { staticSiteOrigin } from "@/lib/siteUrl";
import styles from "../episodeListing.module.css";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const detail = await getPodcastDetail(id).catch(() => null);
  if (!detail?.isLive) return {};

  return {
    title: `Best episodes of ${detail.title}`,
    description: `The highest-rated episodes of ${detail.title}, ranked by Podtracker listeners — and which ones to skip.`,
    alternates: { canonical: `/podcast/${id}/top-rated` },
  };
}

/**
 * A show's episodes ranked by rating.
 *
 * **A server component now.** It was `TopRatedClient`, which invented episodes
 * from random topic and guest lists and linked every row to episode 1109 of a
 * different show. There is nothing interactive here — a ranked list does not
 * need state — so the client component went with the mock.
 *
 * Every value is lifted from the episode list beside it (`episodeListing.module.css`),
 * which already had `.episodeRank` and `.listHeaderSimple` waiting for this
 * page. The only addition is the tier badge, coloured from the documented
 * rating variables.
 */
export default async function TopRatedEpisodesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [detail, episodes, featuringLists] = await Promise.all([
    getPodcastDetail(id).catch(() => null),
    getTopRatedEpisodes(id),
    // **This page and a hand-written list about the same show compete for the
    // same search.** "Best episodes of <show>" is one query, and two pages of
    // ours answering it split the signal rather than doubling it. Linking them
    // is what tells a search engine — and a reader — that they are different
    // answers: this one is ranked by what listeners scored, the list is
    // somebody's picks with their reasons.
    getListsFeaturingPodcast(id, 2),
  ]);

  const title = detail?.title ?? "this show";

  // **This page is the site's best answer to "best episodes of X"**, and until
  // now it said so only in its `<title>`. `ItemList` states the ranking in the
  // form a search engine reads: which episodes, in what order, at which URLs.
  //
  // Only when there is something to describe — an empty list that announces
  // itself as a ranking of nothing is worse than no markup.
  //
  // Episodes with no resolvable page are skipped rather than listed without a
  // `url`; `position` is taken from the rank they are actually shown at, so a
  // skipped row does not leave a hole in the numbering.
  const origin = staticSiteOrigin();
  const ranked = episodes.filter((ep) => ep.href);
  const schema =
    detail?.isLive && ranked.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `Best episodes of ${detail.title}`,
          description: `The highest-rated episodes of ${detail.title}, ranked by Podtracker listeners.`,
          url: `${origin}/podcast/${id}/top-rated`,
          numberOfItems: ranked.length,
          // Best first, which is what Descending means here: the list runs from
          // the highest-rated down.
          itemListOrder: "https://schema.org/ItemListOrderDescending",
          itemListElement: ranked.map((ep, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: ep.title,
            url: `${origin}${ep.href}`,
          })),
        }
      : null;

  return (
    <>
      {schema && <JsonLd data={schema} />}
      <SiteNav />

      <main className={styles.main}>
        <div className={styles.listHeaderSimple}>
          <h1>
            <Link href={`/podcast/${id}`}>{title}</Link>
          </h1>
          <div className={styles.subtitle}>
            {episodes.length > 0
              ? "Top rated episodes — and which ones to skip"
              : "Top rated episodes"}
          </div>
        </div>

        {featuringLists.length > 0 && (
          <p className={styles.subtitle} style={{ marginBottom: 18 }}>
            Hand-picked instead:{" "}
            {featuringLists.map((l, i) => (
              <span key={l.id}>
                {i > 0 && " · "}
                <Link href={l.href}>{l.title}</Link>
                {" by "}
                {l.authorName}
              </span>
            ))}
          </p>
        )}

        {episodes.length === 0 ? (
          /* Reachable by typing the URL even when the podcast page does not
             offer the link, so it says why it is empty rather than rendering
             an empty scaffold. */
          <p className={styles.subtitle}>
            Nobody has rated an episode of {title} yet. Rate a few and they&apos;ll be ranked here.
          </p>
        ) : (
          <div>
            {episodes.map((ep, i) => {
              const row = (
                <>
                  <div className={styles.episodeRank}>{i + 1}.</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    loading="lazy"
                    decoding="async"
                    className={styles.episodeThumb}
                    src={artworkAt(ep.coverUrl ?? detail?.coverUrl ?? "/placeholder-cover.svg", 60)}
                    alt=""
                  />
                  <div className={styles.episodeText}>
                    <div className={styles.episodeTitleLine}>{ep.title}</div>
                    <div className={styles.episodeDate}>
                      {ep.publishedAt.toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                      {" · "}
                      {ep.summary.total} {ep.summary.total === 1 ? "rating" : "ratings"}
                    </div>
                  </div>
                  {ep.tier && ep.tierLabel && (
                    <span className={`${styles.episodeTier} ${styles[ep.tier]} rating-label`}>
                      {ep.tierLabel}
                    </span>
                  )}
                </>
              );

              // No href when the episode has no stored guid: an unlinked row is
              // better than one that navigates somewhere wrong, which is what
              // the mock did on every single row.
              return ep.href ? (
                <Link className={styles.episodeRow} href={ep.href} key={ep.id}>
                  {row}
                </Link>
              ) : (
                <div className={styles.episodeRow} key={ep.id}>
                  {row}
                </div>
              );
            })}
          </div>
        )}
      </main>

      <SiteFooter />
    </>
  );
}
