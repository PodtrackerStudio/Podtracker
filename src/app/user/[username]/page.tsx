import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { PlusIcon } from "@/components/icons";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withDbRetry } from "@/lib/dbRetry";
import { episodeHref } from "@/lib/episodeKey";
import { ProfileCalendar, type ListenedEntry } from "./ProfileCalendar";
import { getNextListening } from "@/lib/nextListening";
import styles from "./profile.module.css";
import { usernameFromParam, usernameToPath } from "@/lib/routeParams";
import { avatarSrc } from "@/lib/avatar";
import { PUBLIC_PROFILE_SELECT } from "@/lib/profileUser";
import { getFollowState, getFollowCounts } from "@/lib/userFollow";
import { getFriends } from "@/lib/friendsActivity";
import { UserFollowButton } from "@/components/UserFollowButton";
import { artworkAt } from "@/lib/artwork";

// A seeded demo account kept around to show what a populated profile looks
// like — real signups won't have activity until rating/review persistence
// (task #3) exists, so this is the only way to demo the full design for now.
const DEMO_USERNAME = "sasha";

/** Tier → label + colour class for the recent-logs cards. */
const LOG_TIER_DISPLAY: Record<string, { label: string; className: string }> = {
  HIGHLY_RECOMMEND: { label: "Highly Recommend", className: "highly" },
  RECOMMEND: { label: "Recommend", className: "recommend" },
  OK: { label: "Ok", className: "ok" },
  DONT_RECOMMEND: { label: "Don't recommend", className: "dont" },
  DIDNT_FINISH: { label: "Didn't finish", className: "didnt" },
};

function getDemoProfile() {
  return {
    displayName: "Alexander Knysh",
    verified: true,
    followers: 30,
    following: 19,
    friends: 16,
    link: "Youtube.com",
    avatar: "/default-avatar.webp",
    bio: "I like podcasts, and I recommend the ones I really like here",
    longBio:
      "Lifelong podcast addict, currently somewhere between 3 hours and 11 hours behind on my queue. Big fan of long-form interviews, comedy podcasts, and the occasional deep dive into NBA discourse. Always open to recommendations — especially if they're better than what my friends usually send me.",
  };
}

const demoListening = [
  { id: "l1", img: "/placeholder-cover.svg", tier: "highly", tierLabel: "Highly Recommend", hasReview: true },
  { id: "l2", img: "/placeholder-cover.svg", tier: "recommend", tierLabel: "Recommend", hasReview: true },
  { id: "l3", img: "/placeholder-cover.svg", tier: "ok", tierLabel: "OK", hasReview: false },
];

const demoDistribution = [
  { tier: "highly", label: "Highly Recommend", pct: 42, count: 42 },
  { tier: "recommend", label: "Recommend", pct: 30, count: 30 },
  { tier: "ok", label: "Ok", pct: 16, count: 16 },
  { tier: "dont", label: "Don't recommend", pct: 8, count: 8 },
  { tier: "didnt", label: "Didn't finish", pct: 4, count: 4 },
];

const demoNextListening = ["/placeholder-cover.svg", "/placeholder-cover.svg", "/placeholder-cover.svg"];

const demoListenedDays: Record<number, string[]> = {
  2: ["Joe Rogan #2002 – Bill Burr"],
  4: ["Rick Beato #492 – Lex Fridman"],
  6: ["This Past Weekend #651 – Ella Langley"],
  8: ["Huberman Lab – Build a Resilient Body"],
  12: ["Lex Fridman #494 – Jensen Huang"],
  14: ["Bill Simmons – NBA Power Poll"],
  19: ["Conversations with Coleman – Israel & American Power", "Whistleblower CIA – Tucker Carlson", "FLAGRANT – Episode 312"],
};

// Eleven identical avatars rather than eleven distinct ones. They were eleven
// different random photographs of real strangers from picsum.photos, which is
// both unreliable and a poor thing to attach to fictional accounts.
const demoFriends = Array.from({ length: 11 }, () => "/default-avatar.webp");

// June 2026 starts on a Monday, so no leading/trailing muted days are needed for week 1.
const juneWeeks = [
  [1, 2, 3, 4, 5, 6, 7],
  [8, 9, 10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19, 20, 21],
  [22, 23, 24, 25, 26, 27, 28],
  [29, 30],
];

/**
 * A recent-log cover in the 16:10 slot. Covers are square, and `object-fit:
 * cover` cut off the top and bottom of every one — show titles printed across
 * the art were sliced in half. The whole cover is shown instead, and a blurred
 * copy of it fills the sides, so the slot keeps its shape without letterboxing.
 */
function ListeningThumb({ src: original }: { src: string }) {
  // One URL for both images below, so the browser downloads it once.
  const src = artworkAt(original, 330);
  return (
    <span className={styles.listeningThumb}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" decoding="async" className={styles.listeningThumbBlur} src={src} alt="" aria-hidden />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" decoding="async" className={styles.listeningThumbImg} src={src} alt="Episode" />
    </span>
  );
}

function ProfileSubnav({ username, isOwnProfile }: { username: string; isOwnProfile: boolean }) {
  return (
    <div className={styles.profileSubnav}>
      <Link href={`/user/${usernameToPath(username)}`} className={styles.active}>
        Profile
      </Link>
      {/* Was `/following`, which reads the *viewer's* follows — so this tab
          showed your own shows on someone else's profile. Scoped by username
          now, like every other tab here. */}
      <Link href={`/user/${usernameToPath(username)}/following`}>Favorites</Link>
      <Link href={`/user/${usernameToPath(username)}/reviews`}>{isOwnProfile ? "Your Reviews" : "Reviews"}</Link>
      <Link href={`/user/${usernameToPath(username)}/lists`}>{isOwnProfile ? "Your lists" : "Lists"}</Link>
      <Link href={`/user/${usernameToPath(username)}/diary`}>Full diary</Link>
    </div>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username: usernameParam } = await params;
  // Decoded, because Next hands this over still percent-escaped — see lib/routeParams.ts.
  const username = usernameFromParam(usernameParam);

  if (username === DEMO_USERNAME) {
    return { title: "Sasha", robots: { index: false, follow: false } };
  }

  const profile = await db.user
    .findUnique({ where: { username }, select: { displayName: true, username: true, bio: true } })
    .catch(() => null);
  if (!profile) return {};

  const name = profile.displayName || profile.username;
  const bio = profile.bio?.replace(/\s+/g, " ").trim();

  // The bare display name said nothing: a result reading "Sasha · Podtracker"
  // tells a searcher neither what the page holds nor why to click it. Phrased
  // like the show pages' "— ratings and episode reviews", for the same reason.
  const title = `${name} — podcast ratings and reviews`;

  return {
    title,
    description: bio || `${name}'s podcast ratings, reviews and diary on Podtracker.`,
    alternates: { canonical: `/user/${usernameToPath(username)}` },
    openGraph: { type: "profile", title, description: bio, url: `/user/${usernameToPath(username)}` },
  };
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username: usernameParam } = await params;
  // Decoded, because Next hands this over still percent-escaped — see lib/routeParams.ts.
  const username = usernameFromParam(usernameParam);

  if (username === DEMO_USERNAME) {
    const profile = getDemoProfile();
    return (
      <>
        <SiteNav active="profile" />
        <main className={styles.main}>
          <section className={styles.profileHeader}>
            <div className={styles.profileLeft}>
              <div className={styles.profileName}>
                {profile.displayName}
                {profile.verified && <span className={styles.verifiedBadge}>✓</span>}
              </div>
              <div className={styles.profileStats}>
                <span>
                  <strong>{profile.followers}</strong> Followers
                </span>
                <span>
                  <strong>{profile.following}</strong> following
                </span>
                <span>
                  <strong>{profile.friends}</strong> friends
                </span>
              </div>
            </div>

            <div className={styles.profileCenter}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.profileAvatar} src={profile.avatar} alt="Profile picture" />
              <button className={styles.btnEdit}>Edit profile</button>
              <Link href="#" className={styles.profileLink}>
                {profile.link}
              </Link>
              <p className={styles.profileBio}>{profile.bio}</p>
            </div>

            <div className={styles.profileRight}>
              {/* The demo profile exists to show the populated design of your
                  own profile, so it reads as yours. */}
              <ProfileSubnav username={username} isOwnProfile />
              <p className={styles.profileLongbio}>{profile.longBio}</p>
            </div>
          </section>

          <hr className="divider" />

          <section>
            <div className={styles.listeningHeader}>
              <h2 className={styles.listeningTitle}>Here&apos;s what you&apos;ve been listening to…</h2>
              <button className={styles.btnSeeMore}>See more</button>
            </div>

            <div className={styles.listeningGrid}>
              {demoListening.map((item) => (
                <div key={item.id}>
                  <Link href="/podcast/modern-wisdom/episode/1109" className={styles.listeningLink}>
                    <ListeningThumb src={item.img} />
                  </Link>
                  <div className={styles.listeningMeta}>
                    <span className={`${styles.ratingTag} ${styles[item.tier]}`}>{item.tierLabel}</span>
                    {item.hasReview && (
                      <Link href="/podcast/modern-wisdom/episode/1109" className={styles.readReview}>
                        Read review
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.bottomGrid}>
            <div className={styles.panel}>
              <h3 className={styles.bottomColTitle}>Ratings distribution</h3>
              {demoDistribution.map((d) => (
                <div className={styles.distRow} key={d.tier}>
                  <span className={`${styles.distName} ${styles[d.tier]}`}>{d.label}</span>
                  <div className={`${styles.distTrack} ${styles.tooltipWrap}`}>
                    <div className={`${styles.distFill} ${styles[d.tier]}`} style={{ width: `${d.pct}%` }} />
                    <span className={styles.tooltip}>{d.count} ratings</span>
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.panel}>
              <h3 className={styles.bottomColTitle}>Next listening</h3>
              <div className={styles.listGallery}>
                {demoNextListening.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img loading="lazy" decoding="async" className={styles.listGalleryImg} src={src} alt="" key={src} />
                ))}
                <div className={styles.listGalleryMore}>+82</div>
              </div>
            </div>

            <div className={styles.panel}>
              <h3 className={styles.bottomColTitle}>Calendar</h3>
              <div className={styles.calendar}>
                <div className={styles.calendarHeader}>
                  <span className={styles.calendarMonth}>June 2026</span>
                  <div className={styles.calendarNav}>
                    <button>&lt;</button>
                    <button>&gt;</button>
                  </div>
                </div>
                <div className={styles.calendarGrid}>
                  {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                    <div className={styles.dayLabel} key={`label-${i}`}>
                      {d}
                    </div>
                  ))}
                  {juneWeeks.map((week, wi) =>
                    week.map((day) => {
                      const episodes = demoListenedDays[day];
                      const isListened = Boolean(episodes);
                      const isMulti = (episodes?.length ?? 0) > 1;
                      return (
                        <div className={`${styles.dayCell} ${isListened ? styles.listened : ""} ${isMulti ? styles.multi : ""}`} key={`${wi}-${day}`}>
                          {day}
                          {isListened && (
                            <span className={styles.tooltip}>
                              {isMulti ? (
                                <ul className={styles.tooltipEpisodeList}>
                                  {episodes!.map((ep) => (
                                    <li key={ep}>{ep}</li>
                                  ))}
                                </ul>
                              ) : (
                                episodes![0]
                              )}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                  {["1", "2", "3", "4", "5"].map((d) => (
                    <div className={`${styles.dayCell} ${styles.muted}`} key={`trail-${d}`}>
                      {d}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <hr className="divider" />

          <section>
            <h2 className={styles.friendsTitle}>Your Friends</h2>
            <div className={styles.friendsRow}>
              {demoFriends.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img loading="lazy" decoding="async" className={styles.friendAvatar} src={src} alt="Friend" key={src} />
              ))}
            </div>
          </section>
        </main>
        <SiteFooter />
      </>
    );
  }

  // Real user lookup — every non-demo profile renders from actual database state.
  //
  // Retried, and this is the one that matters most: it is the page's first
  // touch of the database, so a connection problem kills the render here before
  // anything below runs. Wrapping only the query batch further down left this
  // unprotected, and the page still failed on the first refused connection.
  // A missing account returns null rather than throwing, so a genuine 404 is
  // unaffected by the retry.
  // The viewer is looked up at the same time rather than after, which takes a
  // round trip off every profile view.
  const [profileUser, viewer] = await Promise.all([
    withDbRetry(
      () => db.user.findUnique({ where: { username }, select: PUBLIC_PROFILE_SELECT }),
      "profile:lookup",
    ),
    getCurrentUser(),
  ]);

  if (!profileUser) {
    return (
      <>
        <SiteNav active="profile" />
        <main className={styles.main}>
          <p style={{ textAlign: "center", padding: "80px 0", color: "var(--text-muted)" }}>No user found with username &ldquo;{username}&rdquo;.</p>
        </main>
        <SiteFooter />
      </>
    );
  }

  const isOwnProfile = viewer?.id === profileUser.id;

  // How the viewer relates to this person, for the Follow / Following /
  // Friends button. Signed out, or on your own profile, there is no button and
  // no reason to ask.
  const followState = isOwnProfile ? "none" : await getFollowState(viewer?.id ?? null, profileUser.id);

  // Retried as one unit: these seven run together, so if the pool had no
  // connection to give, they all failed for the same reason and re-running the
  // batch is what fixes it. See lib/dbRetry.ts.
  //
  // Slimmed on 2026-11-18. The three counts used to be a count, then every
  // followed id loaded into memory, then a second round trip with all of them
  // in an `IN (…)`; `getFollowCounts` does it in the database, in this batch.
  // The recent logs pulled whole Podcast and Episode rows — descriptions
  // included — for six thumbnails. And every rating came back in full to be
  // counted by tier and matched against six entries; only those three columns
  // are read.
  const [followCounts, logEntries, podcastRatings, episodeRatings, nextListening, allLogs, friends] =
    await withDbRetry(() => Promise.all([
    getFollowCounts(profileUser.id),
    db.logEntry.findMany({
      where: { userId: profileUser.id },
      orderBy: { listenedDate: "desc" },
      take: 6,
      // episode.podcast, because an episode entry has no podcastId of its own —
      // without it every episode log had no show id and rendered unlinked.
      select: {
        id: true,
        episodeId: true,
        podcastId: true,
        reviewText: true,
        episode: {
          select: { externalId: true, coverUrl: true, podcast: { select: { externalId: true } } },
        },
        podcast: { select: { externalId: true, coverUrl: true } },
      },
    }),
    db.podcastRating.findMany({ where: { userId: profileUser.id }, select: { tier: true, podcastId: true } }),
    db.episodeRating.findMany({ where: { userId: profileUser.id }, select: { tier: true, episodeId: true } }),
    getNextListening(profileUser.id),
    // Every log, for the calendar — the six above are the recent strip and
    // are capped, so they can’t drive a month grid.
    db.logEntry.findMany({
      where: { userId: profileUser.id },
      orderBy: { listenedDate: "desc" },
      select: { id: true, listenedDate: true, episode: { select: { title: true } }, podcast: { select: { title: true } } },
    }),
    // The faces for "Your Friends". Mutual follows, so this shows the same
    // people the Friends count above it is counting.
    getFriends(profileUser.id),
  ]), "profile");

  const { followers: followersCount, following: followingCount, friends: friendsCount } = followCounts;

  const allRatings = [...podcastRatings, ...episodeRatings];
  const distributionCounts = {
    HIGHLY_RECOMMEND: 0,
    RECOMMEND: 0,
    OK: 0,
    DONT_RECOMMEND: 0,
    DIDNT_FINISH: 0,
  };
  for (const r of allRatings) distributionCounts[r.tier]++;

  const hasActivity = logEntries.length > 0 || allRatings.length > 0;

  // Episode title where there is one, else the show — the same fallback the
  // diary and the recent strip use. The date stays ISO; the calendar turns it
  // into a day in the viewer's timezone, which is where it was chosen.
  const listenedEntries: ListenedEntry[] = allLogs.map((l) => ({
    date: l.listenedDate.toISOString(),
    title: l.episode?.title ?? l.podcast?.title ?? "Untitled",
  }));

  return (
    <>
      <SiteNav active="profile" />
      <main className={styles.main}>
        <section className={styles.profileHeader}>
          <div className={styles.profileLeft}>
            <div className={styles.profileName}>{profileUser.displayName}</div>
            <div className={styles.profileStats}>
              <span>
                <strong>{followersCount}</strong> Followers
              </span>
              <span>
                <strong>{followingCount}</strong> following
              </span>
              <span>
                <strong>{friendsCount}</strong> friends
              </span>
            </div>
            {/* The frame puts this in the left column under the counts, which
                is where "Edit profile" sits on your own profile — except that
                one is under the avatar, in the centre column. Only shown to a
                signed-in viewer looking at somebody else: there is nothing
                useful it could say otherwise. */}
            {!isOwnProfile && viewer && (
              <UserFollowButton
                styles={styles}
                username={profileUser.username}
                displayName={profileUser.displayName}
                initialState={followState}
              />
            )}
          </div>

          <div className={styles.profileCenter}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.profileAvatar} src={avatarSrc(profileUser.id)} alt="Profile picture" />
            {isOwnProfile && (
              <Link href="/settings" className={styles.btnEdit}>
                Edit profile
              </Link>
            )}
            {profileUser.externalLink && (
              <Link href="#" className={styles.profileLink}>
                {profileUser.externalLink}
              </Link>
            )}
            {profileUser.bio && <p className={styles.profileBio}>{profileUser.bio}</p>}
          </div>

          <div className={styles.profileRight}>
            <ProfileSubnav username={username} isOwnProfile={isOwnProfile} />
            {profileUser.longBio && <p className={styles.profileLongbio}>{profileUser.longBio}</p>}
          </div>
        </section>

        <hr className="divider" />

        <section>
          <div className={styles.listeningHeader}>
            {/* "you" only on your own profile. Everyone else visiting was told
                what *they* had been listening to. */}
            <h2 className={styles.listeningTitle}>
              {isOwnProfile
                ? <>Here&apos;s what you&apos;ve been listening to…</>
                : <>Here&apos;s what {profileUser.displayName || profileUser.username} has been listening to…</>}
            </h2>
          </div>

          {hasActivity ? (
            <div className={styles.listeningGrid}>
              {logEntries.map((entry) => {
                const cover = entry.episode?.coverUrl ?? entry.podcast?.coverUrl ?? "/default-avatar.webp";

                // Routes take the EXTERNAL ids — the iTunes id for a show, the
                // hashed feed guid for an episode. Using the raw database cuids
                // sent every link to a non-numeric id, which fell through to
                // the Modern Wisdom placeholder.
                // An episode log has no podcastId of its own, so the show has
                // to come off the episode — without that fallback the card had
                // no href at all and quietly stopped being clickable.
                const showExternalId = entry.podcast?.externalId ?? entry.episode?.podcast?.externalId ?? null;
                const href = entry.episode
                  ? episodeHref(showExternalId, entry.episode.externalId)
                  : showExternalId
                    ? `/podcast/${showExternalId}`
                    : null;

                // Current rating of the same target, not LogEntry.tier — a log
                // can exist without a rating.
                const tier = entry.episodeId
                  ? episodeRatings.find((r) => r.episodeId === entry.episodeId)?.tier
                  : podcastRatings.find((r) => r.podcastId === entry.podcastId)?.tier;
                const tierMeta = tier ? LOG_TIER_DISPLAY[tier] : null;

                return (
                  <div key={entry.id}>
                    {href ? (
                      <Link href={href} className={styles.listeningLink}>
                        <ListeningThumb src={cover} />
                      </Link>
                    ) : (
                      <ListeningThumb src={cover} />
                    )}
                    <div className={styles.listeningMeta}>
                      {tierMeta && <span className={`${styles.ratingTag} ${styles[tierMeta.className]}`}>{tierMeta.label}</span>}
                      {entry.reviewText && (
                        <Link href={`/review/${entry.id}`} className={styles.readReview}>
                          Read review
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <p className={styles.emptyStateText}>No activity yet..</p>
              {isOwnProfile && (
                <Link href="/explore" className={styles.emptyStateAction}>
                  Add podcast
                  <PlusIcon size={22} />
                </Link>
              )}
            </div>
          )}
        </section>

        {hasActivity && (
          <>
            <section className={styles.bottomGrid}>
              <div className={styles.panel}>
                <h3 className={styles.bottomColTitle}><Link href={`/user/${usernameToPath(username)}/ratings`} className={styles.distHeadingLink}>Ratings distribution</Link></h3>
                {(
                  [
                    { tier: "highly", key: "HIGHLY_RECOMMEND" as const, label: "Highly Recommend" },
                    { tier: "recommend", key: "RECOMMEND" as const, label: "Recommend" },
                    { tier: "ok", key: "OK" as const, label: "Ok" },
                    { tier: "dont", key: "DONT_RECOMMEND" as const, label: "Don't recommend" },
                    { tier: "didnt", key: "DIDNT_FINISH" as const, label: "Didn't finish" },
                  ] as const
                ).map((d) => {
                  const count = distributionCounts[d.key];
                  const pct = allRatings.length > 0 ? Math.round((count / allRatings.length) * 100) : 0;
                  return (
                    <Link className={styles.distRow} key={d.tier} href={`/user/${usernameToPath(username)}/ratings?tier=${d.key}`}>
                      <span className={`${styles.distName} ${styles[d.tier]}`}>{d.label}</span>
                      <div className={`${styles.distTrack} ${styles.tooltipWrap}`}>
                        <div className={`${styles.distFill} ${styles[d.tier]}`} style={{ width: `${pct}%` }} />
                        <span className={styles.tooltip}>{count} ratings</span>
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className={styles.panel}>
                {/* A plain list thumbnail, like any other list. The whole
                    gallery links through to the Next listening page — the
                    "Add podcasts…" bar and the All media menu live there, not
                    here (Sasha, 2026-08-26). */}
                <h3 className={styles.bottomColTitle}>
                  <Link href={`/user/${usernameToPath(username)}/next-listening`} className={styles.distHeadingLink}>
                    Next listening
                  </Link>
                </h3>
                {nextListening.length === 0 ? (
                  <p className={styles.nextListeningEmpty}>Nothing queued yet.</p>
                ) : (
                  <Link href={`/user/${usernameToPath(username)}/next-listening`} className={styles.listGallery}>
                    {nextListening.slice(0, 6).map((item) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async"
                        className={styles.listGalleryImg}
                        src={artworkAt(item.coverUrl, 64) || "/default-avatar.webp"}
                        alt={item.title}
                        key={item.itemId}
                      />
                    ))}
                    {nextListening.length > 6 && <div className={styles.listGalleryMore}>+{nextListening.length - 6}</div>}
                  </Link>
                )}
              </div>

              {/* The third column of `.bottomGrid`, which stood empty on a real
                  profile — the calendar existed only in the demo branch. */}
              <div className={styles.panel}>
                <h3 className={styles.bottomColTitle}>
                  <Link href={`/user/${usernameToPath(username)}/diary`} className={styles.distHeadingLink}>
                    Calendar
                  </Link>
                </h3>
                <ProfileCalendar entries={listenedEntries} />
              </div>
            </section>
          </>
        )}

        {/* "Your Friends", under the distribution and Next listening, as Sasha
            asked (2026-11-29). Outside the `hasActivity` block on purpose:
            following people is not the same as having rated anything, and a
            profile with friends and no ratings should still show them.

            Mutual follows, matching the Friends count at the top — the demo
            branch above renders eleven copies of the default avatar, which is
            what this replaces for real accounts. */}
        {friends.length > 0 && (
          <>
            <hr className="divider" />
            <section>
              <h2 className={styles.friendsTitle}>
                {isOwnProfile ? "Your Friends" : "Friends"}
              </h2>
              <div className={styles.friendsRow}>
                {friends.map((f) => (
                  <Link
                    href={`/user/${usernameToPath(f.username)}`}
                    className={styles.tooltipWrap}
                    key={f.userId}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      loading="lazy"
                      decoding="async"
                      className={styles.friendAvatar}
                      src={f.avatarUrl}
                      alt={f.displayName}
                    />
                    <span className={styles.tooltip}>{f.displayName}</span>
                  </Link>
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
