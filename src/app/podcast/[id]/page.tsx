import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { MicIcon } from "@/components/icons";
import { RatingWidget } from "@/components/RatingWidget";
import { ReviewWidget } from "@/components/ReviewWidget";
import { FollowButton } from "@/components/FollowButton";
import { NextListeningButton } from "@/components/NextListeningButton";
import { AddToListButton } from "@/components/AddToListButton";
import { JsonLd } from "@/components/JsonLd";
import { staticSiteOrigin } from "@/lib/siteUrl";
import { getPodcastDetail } from "@/lib/podcastDetail";
import { getPodcastCommunityStats, formatCount } from "@/lib/podcastStats";
import { getPodcastRatingSummary } from "@/lib/ratingSummary";
import { countRatedEpisodes } from "@/lib/topRatedEpisodes";
import { getPodcastReviews } from "@/lib/subjectReviews";
import { getPodcastFriendsActivity } from "@/lib/friendsActivity";
import { getListsFeaturingPodcast } from "@/lib/podcastLists";
import { usernameToPath } from "@/lib/routeParams";
import { CoverHints } from "@/components/CoverHints";
import { aggregateRatingSchema } from "@/lib/ratingScale";
import { tierFromScore } from "@/lib/ratingTier";
import { getViewerPodcastState } from "@/lib/viewerState";
import styles from "./podcast.module.css";
import { artworkAt } from "@/lib/artwork";

// The mock `community` block that used to sit here — a 3.6 average over 1,083
// invented ratings — is gone as of 2026-10-03. Both numbers come from
// `getPodcastRatingSummary` now, which reads PodcastRating.

// Friends' activity was four hardcoded faces here until 2026-11-29, with a
// "Read review" link pointing at episode 1109 of whatever show you were on.
// It reads `Follow` now — see `getPodcastFriendsActivity`.

// "Popular Lists" was three invented people here — Ronnie, JackM,
// Bullsfan1991 — each linking to `#`. It reads `List` now; see
// `getListsFeaturingPodcast`.


// **This page no longer consults `HAS_COMMUNITY_DATA` at all.** Every section
// that needed a user base now gates on its own data — ratings on
// `ratings.total`, the friends' strip on the viewer's follows, reviews on
// there being reviews, lists on there being lists — which is the retirement
// CLAUDE.md describes, finished here. A show with two ratings shows two
// ratings rather than waiting for a site-wide switch.

/**
 * Per-show titles and link previews.
 *
 * Every show page shared the site-wide title before this, so a hundred pages
 * competed as "Podtracker" and none of them described what they were. This is
 * also the only search traffic worth chasing: nobody reaches a new site by
 * searching "podcasts", but "<show name> episode reviews" is winnable.
 *
 * `getPodcastDetail` is called here *and* in the page body. That is not a
 * duplicate fetch — Next runs both in the same request and the underlying
 * lookups are cached, so the second call is served from cache.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  // Metadata must not decide the page's fate: a lookup failure here returns
  // empty metadata and leaves the 404-or-retry call to the page body below.
  const detail = await getPodcastDetail(id).catch(() => null);

  // No such show, or the legacy placeholder, whose copy is invented. Either
  // way there is nothing worth indexing.
  if (!detail || !detail.isLive) return {};

  // Feed descriptions run to thousands of characters and often carry HTML.
  // Search results truncate around 160, and a preview card less than that.
  const plain = detail.description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const description = plain.length > 200 ? `${plain.slice(0, 197).trimEnd()}…` : plain;

  const title = `${detail.title} — ratings and episode reviews`;
  const canonical = `/podcast/${id}`;

  return {
    title,
    description: description || `Ratings, reviews and episode guides for ${detail.title} on Podtracker.`,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      images: detail.coverUrl ? [{ url: detail.coverUrl, alt: detail.title }] : undefined,
    },
    twitter: {
      card: "summary", // square artwork; the wide card crops it badly
      title,
      description,
      images: detail.coverUrl ? [detail.coverUrl] : undefined,
    },
  };
}

export default async function PodcastPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // null means iTunes answered and has no such show — a real 404, rather than
  // the invented "Modern Wisdom" page this used to render for any id that
  // failed to resolve. A lookup that *throws* is transient and propagates to
  // `error.tsx`, which offers Try again.
  //
  // All four run at once. None of the three database reads depends on the
  // iTunes and feed lookup, but they used to wait for it and then for each
  // other: about seven round trips in a row behind the slowest call on the
  // page.
  //
  // - Listens and Likes are this app's own numbers, so they come from the
  //   database, not the API. Zero until people start using the site.
  // - Real ratings as of 2026-10-03, gated on having any rather than on the
  //   global switch: one person's rating is a real average, and a show nobody
  //   has rated shows nothing rather than an empty frame.
  // - What THIS viewer has already done, so the controls show their real state
  //   instead of resetting to Follow / unrated on every refresh.
  // - How many of its episodes anyone has rated, which decides whether the
  //   "Top rated episodes" link is offered. A count, not the list: the page
  //   needs the number, and loading every ranked episode on a page that may
  //   not even show the link would be absurd.
  // - What the people this viewer follows made of the show. Empty for a signed
  //   out visitor, which is also what the cached copy of this page renders:
  //   `force-static` leaves `cookies()` empty, so the strip cannot leak one
  //   person's follows into everybody's cached page.
  const [podcast, stats, ratings, viewerState, ratedEpisodeCount, reviews, friendsActivity, featuringLists] =
    await Promise.all([
      getPodcastDetail(id),
      getPodcastCommunityStats(id),
      getPodcastRatingSummary(id),
      getViewerPodcastState(id),
      countRatedEpisodes(id),
      getPodcastReviews(id),
      getPodcastFriendsActivity(id),
      // The lists that feature this show. Some of the only content on this
      // site that exists nowhere else, and until now reachable only from its
      // author's profile.
      getListsFeaturingPodcast(id),
    ]);
  if (!podcast) notFound();
  const recentEpisodes = podcast.recentEpisodes;
  // Resolved once, because the mic, the label and their colour all need it.
  // Null when nothing scoreable is rated — everyone so far pressed "Didn't
  // finish", which counts in the bars but carries no score.
  const averageTier = ratings.average !== null ? tierFromScore(ratings.average) : null;

  // Structured data, so this reads as a podcast rather than an unlabelled page
  // of text. `PodcastSeries` is what makes artwork and episode information
  // eligible to appear in a result; the breadcrumb is what turns the grey
  // "podtracker.studio › podcast › 360084272" line into a readable trail.
  //
  // Only for live shows. The placeholder carries invented copy, and marking
  // fiction up as fact is how a site earns a manual penalty.
  const origin = staticSiteOrigin();
  const schema = !podcast.isLive
    ? null
    : [
        {
          "@context": "https://schema.org",
          "@type": "PodcastSeries",
          "@id": `${origin}/podcast/${id}#podcast`,
          name: podcast.title,
          url: `${origin}/podcast/${id}`,
          description: podcast.description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500),
          image: podcast.coverUrl || undefined,
          author: podcast.author ? { "@type": "Person", name: podcast.author } : undefined,
          genre: podcast.genres || undefined,
          // Real ratings only — undefined, and so absent, until someone has
          // rated the show. The 2026-09-10 SEO pass held this back because the
          // numbers were mock then; they come from PodcastRating now.
          aggregateRating: aggregateRatingSchema(ratings),
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Explore", item: `${origin}/explore` },
            { "@type": "ListItem", position: 2, name: podcast.title, item: `${origin}/podcast/${id}` },
          ],
        },
      ];

  return (
    <>
      {schema && <JsonLd data={schema} />}
      <SiteNav />

      {/* No banner (Sasha, 2026-08-18) — same call as the episode page. The
          square cover art was being stretched across a wide strip, which read
          as a heavy zoomed crop, and no podcast API returns a real banner. */}

      <main className={styles.main}>
        <section className={styles.podcastInfo}>
          <div className={styles.podcastLeft}>
            {/* The glow is a blurred copy of the cover sitting behind it, so the
                art casts its own colour onto the page. Not a banner: it stays
                inside the cover's footprint (see the note above). */}
            {/* The cover is the biggest thing on this page, so its origin is
                dialled before the document is parsed and the image itself is
                started immediately. */}
            <CoverHints from={[podcast.coverUrl]} preload={artworkAt(podcast.coverUrl, 300)} />
            <div className={styles.coverWrap}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.coverGlow} src={artworkAt(podcast.coverUrl, 300)} alt="" aria-hidden="true" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" decoding="async" className={styles.podcastCover} src={artworkAt(podcast.coverUrl, 300)} alt={`${podcast.title} cover`} />
            </div>
            {/* Shown as soon as one person has rated the show, not on the
                global switch: an average over two people is real, just small.
                A show nobody has rated renders nothing here rather than an
                empty scaffold. */}
            {ratings.total > 0 && (
              <>
                {/* The average can be absent while ratings exist — everyone so
                    far pressed "Didn't finish", which counts but doesn't score. */}
                {averageTier && (
                  <>
                    {/* **The mic takes the tier colour too.** It was hardcoded
                        to --recommend, left over from the mock average of 3.6,
                        so a show rated Highly Recommend showed a pink label
                        over a green microphone — reported 2026-10-15. */}
                    <div className={`${styles.avgMic} ${styles[averageTier.tier]}`}>
                      <MicIcon />
                    </div>
                    {/* The tier in its own colour, not a number (Sasha,
                        2026-10-04). Thresholds come from `tierFromScore`, which
                        existed for exactly this — they are not redefined here.
                        It never returns "didn't finish", which is right: that
                        tier is excluded from the average it maps. */}
                    <div className={`${styles.scoreDisplay} ${styles[averageTier.tier]} rating-label`}>
                      {averageTier.tierLabel}
                    </div>
                    <div className={styles.avgLabel}>
                      Average rating{" "}
                      <span className={styles.avgBasis}>
                        ({ratings.scored} {ratings.scored === 1 ? "rating" : "ratings"})
                      </span>
                    </div>
                  </>
                )}

                <div className={styles.distSection}>
                  <div className={styles.distSectionTitle}>Ratings distribution</div>
                  {ratings.distribution.map((d) => (
                    <div className={styles.distRow} key={d.tier}>
                      <div className={styles.distTrack}>
                        <div className={`${styles.distFill} ${styles[d.key]}`} style={{ width: `${d.pct}%` }} />
                        <span className={styles.distTooltip}>
                          {d.count} {d.count === 1 ? "rating" : "ratings"}
                        </span>
                      </div>
                      <span className={`${styles.distLabelText} ${styles[d.key]}`}>{d.label}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Nobody has rated this show yet (Sasha, 2026-11-23).

                Until now this space was simply blank — deliberately, since an
                empty distribution would be a scaffold with nothing in it. But
                blank reads as an absence rather than an opportunity, and on a
                site this young it is what most visitors will meet first. The
                Rate control below already works; this only says so.

                One sentence, no new colour or component. It is not a section
                heading and must not grow into one — the moment a single person
                rates the show, the real average replaces it. */}
            {ratings.total === 0 && (
              <p className={styles.noRatingsYet}>
                No ratings yet — <strong>be the first.</strong>
              </p>
            )}
          </div>

          <div className={styles.podcastRight}>
            <h1 className={styles.podcastTitle}>{podcast.title}</h1>
            <div className={styles.podcastMetaRow}>
              <span>{podcast.author}</span>
              <span>{podcast.years}</span>
            </div>
            <div className={styles.podcastStatsRow}>
              <div className={styles.podcastStat}>
                <strong>{podcast.episodesCount}</strong>
                <span>Episodes</span>
              </div>
              <div className={styles.podcastStat}>
                <strong>{formatCount(stats.listens)}</strong>
                <span>Listens</span>
              </div>
              <div className={styles.podcastStat}>
                <strong>{formatCount(stats.likes)}</strong>
                <span>Likes</span>
              </div>
            </div>
            <div className={styles.genresLine}>Genres: {podcast.genres}</div>

            {/* "Where to listen" removed until after MVP (Sasha, 2026-08-18).
                It listed Spotify / YouTube / Apple unconditionally with dead
                links, asserting availability on three platforms with no basis.
                Only Apple is provable without credentials. */}
            <div className={styles.descListenRow}>
              <p className={styles.podcastDesc}>{podcast.description}</p>
            </div>

            <div className={styles.actionRow}>
              <div className={styles.followGroup}>
                <FollowButton styles={styles} externalId={id} initialFollowing={viewerState.following} />
              </div>
              <RatingWidget styles={styles} externalId={id} initialTier={viewerState.tier} />
              <ReviewWidget buttonClassName={styles.btnLog} externalId={id} />
              <AddToListButton className={styles.btnAddList} externalId={id} />
              <NextListeningButton
                className={styles.btnAddList}
                externalId={id}
                initialAdded={viewerState.inNextListening}
              />
            </div>

            {/* Gated on this viewer's own follows, not on HAS_COMMUNITY_DATA
                (Sasha, 2026-11-29). Nobody followed, or nobody followed who has
                rated this show, means no section — not an empty frame. */}
            {friendsActivity.length > 0 && (
              <>
                <hr className="divider" style={{ margin: "28px 0 20px" }} />

                <h2 className={styles.sectionTitle} style={{ fontSize: 26, marginBottom: 16 }}>
                  Friends&apos; activity
                </h2>
                <div className={styles.friendsActivityGrid}>
                  {friendsActivity.map((f) => (
                    <div className={styles.friendActivityItem} key={f.userId}>
                      <Link
                        href={`/user/${usernameToPath(f.username)}`}
                        className={styles.tooltipWrap}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          loading="lazy"
                          decoding="async"
                          className={styles.friendActivityAvatar}
                          src={f.avatarUrl}
                          alt={f.displayName}
                        />
                        <span className={styles.tooltip}>{f.displayName}</span>
                      </Link>
                      <span className={`${styles.friendRatingTag} ${styles[f.tierClass]}`}>
                        {f.tierLabel}
                      </span>
                      {f.reviewHref && (
                        <Link href={f.reviewHref} className={styles.friendReadReview}>
                          Read review
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        {/* Creators strip removed for MVP (Sasha, 2026-08-19). Many shows have
            no person data at all, so it appeared for some and not others, and
            the registry it read from covers only a handful by hand. Comes back
            when there is a real source for host/guest data.
            `lib/creators.ts` and `/person/[slug]` are kept — see the change
            log. */}

        <hr className="divider" />

        <section>
          <div className={styles.episodeSectionHeader}>
            <h2 className={styles.sectionTitle}>Recent episodes</h2>
            <div className={styles.episodeNavButtons}>
              <Link href={`/podcast/${podcast.id}/episodes`} className={styles.btnEpisodeNav}>
                Full episode list
              </Link>
              {/* Gated on this show's own ratings, not on HAS_COMMUNITY_DATA
                  (Sasha, 2026-11-21: "for every show that has at least 2
                  episodes rated"). Two is the floor because one rated episode
                  is not a ranking — it is a list of length one calling itself
                  the best.

                  Until now this sat behind the global flag and so never
                  rendered for anybody, which is why the page it points at had
                  gone unnoticed as a mock for months. */}
              {ratedEpisodeCount >= 2 && (
                <Link href={`/podcast/${podcast.id}/top-rated`} className={styles.btnEpisodeNav}>
                  Top rated episodes
                </Link>
              )}
            </div>
          </div>
          <div className={styles.episodesList}>
            {recentEpisodes.map((ep) => (
              <Link className={styles.episodeRow} href={`/podcast/${podcast.id}/episode/${ep.id}`} key={ep.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" className={styles.episodeCover} src={artworkAt(ep.img, 60)} alt="Episode" />
                <div className={styles.episodeInfo}>
                  <div className={styles.episodeTitle}>{ep.title}</div>
                  <div className={styles.episodeGuest}>{ep.guest}</div>
                </div>
                <div className={styles.episodeDate}>{ep.date}</div>
              </Link>
            ))}
          </div>
          <Link href="#" className={styles.allEpisodesLink}>
            All episodes →
          </Link>
        </section>

        {/* **The HAS_COMMUNITY_DATA wrapper that used to be here is gone, and
            it was hiding working code.** Both sections below already gate on
            their own data, which is the pattern CLAUDE.md records — but they
            sat inside the global flag as well, so neither has ever rendered.
            The reviews section has carried a comment since 2026-11-23 saying
            it was gated on having reviews rather than on the flag; that was
            true of the condition and false of where the condition sat. */}
        {/* Real reviews of this show, gated on there being any rather than on
            HAS_COMMUNITY_DATA — the pattern CLAUDE.md records for retiring
            that flag section by section. Two reviews show two reviews.

            This replaced a hardcoded array of three invented people whose
            review text nobody wrote. The flag being false is the only reason
            that never shipped. */}
        {/* **The section renders even with nothing in it**, unlike the rest of
            the page. A visitor arriving from a search lands here knowing only
            what the show is; with the section hidden, "nobody has reviewed
            this yet" and "this site has no reviews" look exactly the same, and
            the one person who might write the first one is never asked. The
            ratings block beside the cover has worked this way all along — this
            matches it, in the same muted line. */}
        <>
          <hr className="divider" />

          <section>
            <h2 className={styles.sectionTitle}>
              {reviews.length === 0 ? "Reviews" : reviews.length === 1 ? "Review" : "Popular reviews"}
            </h2>
            {reviews.length === 0 ? (
              <p className={styles.noReviewsYet}>
                No reviews yet — <strong>tell people which episodes are worth their time.</strong>
              </p>
            ) : (
              <div className={styles.reviewsList}>
                {reviews.map((r) => (
                  <div className={styles.reviewCard} key={r.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" className={styles.reviewerAvatar} src={r.authorAvatarUrl} alt="" />
                    <div>
                      <Link href={`/user/${usernameToPath(r.authorUsername)}`} className={styles.reviewerName}>
                        {r.authorName}
                      </Link>
                      {/* Absent when the author has since cleared their rating:
                          a review can exist without one. */}
                      {r.tierClass && r.tierLabel && (
                        <span className={`${styles.ratingTag} ${styles[r.tierClass]}`}>{r.tierLabel}</span>
                      )}
                      {/* **Which episode, when it is one.** This section lists
                          reviews of the show and of its episodes together
                          (Sasha, 2026-12-16), and without this line "it
                          dragged" would read as a verdict on the series. A
                          deliberate exception to the rule in CLAUDE.md that
                          review cards omit the episode name — that rule relies
                          on hovering the artwork, and this card shows the
                          author's avatar instead. Absent on a review of the
                          show itself, which needs no qualifier. */}
                      {r.subject && (
                        <div className={styles.reviewSubject}>
                          on{" "}
                          {r.subject.href ? (
                            <Link href={r.subject.href}>{r.subject.label}</Link>
                          ) : (
                            r.subject.label
                          )}
                        </div>
                      )}
                      <p className={styles.reviewText}>{r.text}</p>
                      {/* Was href="#". Goes to the review itself now. */}
                      <Link href={r.href} className={styles.moreLink}>
                        MORE
                      </Link>
                    </div>
                    <div className={styles.reviewDate}>{r.dateLabel}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>

        {/* Gated on there being a list, like everything else on this page now. */}
        {featuringLists.length > 0 && (
          <>
            <hr className="divider" />

            <section>
          {/* **The frame says "Popular Lists"; this says what it shows.**
              With one or two lists on the site, "popular" claims a ranking
              that is not happening — these are simply the lists holding this
              show, newest-and-most-liked first. Flagged rather than changed
              silently; say the word and it goes back to the frame's wording.

              "See all lists" went with the mock: there is no page listing
              every list for a show, and the button never had an onClick. */}
          <h2 className={styles.sectionTitle}>Lists featuring this show</h2>
          <div className={styles.listsList}>
            {featuringLists.map((l) => (
              <Link className={styles.listCard} href={l.href} key={l.id}>
                <div className={styles.listCardLeft}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" className={styles.listAvatar} src={l.authorAvatarUrl} alt="" />
                  <div>
                    <div className={styles.listInfoTitle}>{l.title}</div>
                    <div className={styles.listInfoAuthor}>{l.authorName}</div>
                  </div>
                </div>
                <div className={styles.listGallery}>
                  {l.gallery.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" decoding="async" className={styles.listGalleryImg} src={artworkAt(src, 64)} alt="" key={`${l.id}-${i}`} />
                  ))}
                  {l.more > 0 && <div className={styles.listGalleryMore}>+{l.more}</div>}
                </div>
              </Link>
            ))}
              </div>
            </section>
          </>
        )}

        {/* Similar podcasts removed 2026-08-20. iTunes has no similar-podcast
            data at all — no related/similar fields, no such entity — and the
            charts endpoint's ?genre= parameter does not actually filter. It was
            five hardcoded shows with placeholder images, identical on every
            page. Returns as "listeners of this also follow…" computed from
            follow/favourite overlap once there are users. See the change log. */}
      </main>

      <SiteFooter />
    </>
  );
}
