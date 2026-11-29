import { db } from "./db";
import { avatarSrc } from "./avatar";
import { getCurrentUser } from "./auth";
import { findStoredEpisodeId } from "./storedEpisode";
import { TIER_CLASS, TIER_LABEL, type Tier } from "./ratingScale";

/**
 * What the people you follow said about the thing you are looking at, and who
 * your friends are.
 *
 * **This replaces a fabrication.** `friendsActivity` on the show page was four
 * hardcoded objects with `/default-avatar.webp` faces, a "Read review" link
 * pointing at `episode/1109` whatever show you were on, and the whole block
 * behind `HAS_COMMUNITY_DATA` so nobody ever saw it. It now reads `Follow`.
 *
 * **Follows, not friends, on a show or episode.** The Figma frame titles the
 * section "Friends' activity", but Sasha asked for "what the people you follow
 * said" (2026-11-29), and that is what this returns — a one-way follow counts.
 * The two differ and the heading is the narrower word; see the change log.
 * `getFriends` below *is* mutual, because it sits beside a Friends count that
 * already means mutual and the two must agree.
 *
 * **A rating is required to appear.** The frame draws a tier label under every
 * face, so somebody with a review and no rating has nothing to put there.
 * In practice reviewing goes through the same popup as rating, so this costs
 * almost nobody — and inventing a label-less variant of the frame would be
 * inventing design.
 *
 * Avatars go through `avatarSrc`, never `User.avatarUrl`: that column holds a
 * data URI of up to several megabytes and selecting it puts the whole image in
 * the HTML and again in the RSC payload. See avatar.ts.
 */

export type FriendActivity = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  /** Colour class — "highly" | "recommend" | "ok" | "dont" | "didnt". */
  tierClass: string;
  tierLabel: string;
  /** Their review of this exact thing, if they wrote one. */
  reviewHref: string | null;
};

export type ProfileFriend = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
};

/** A show, or one episode of one. Never both — they are rated separately. */
export type ActivityTarget = { podcastId: string } | { episodeId: string };

/**
 * Exported so the queries can be exercised against a database without a
 * Supabase session — the wrappers below resolve the viewer themselves, so they
 * return [] in a test harness. Pages should call those, not this.
 */
export async function loadFriendsActivity(
  viewerId: string,
  target: ActivityTarget,
  limit: number,
): Promise<FriendActivity[]> {
  const follows = await db.follow.findMany({
    where: { followerId: viewerId },
    select: { followingId: true },
  });
  if (follows.length === 0) return [];
  const followedIds = follows.map((f) => f.followingId);

  const userSelect = { select: { id: true, username: true, displayName: true } };

  const rated =
    "episodeId" in target
      ? await db.episodeRating.findMany({
          where: { episodeId: target.episodeId, userId: { in: followedIds } },
          select: { userId: true, tier: true, updatedAt: true, user: userSelect },
          orderBy: { updatedAt: "desc" },
          take: limit,
        })
      : await db.podcastRating.findMany({
          where: { podcastId: target.podcastId, userId: { in: followedIds } },
          select: { userId: true, tier: true, updatedAt: true, user: userSelect },
          orderBy: { updatedAt: "desc" },
          take: limit,
        });

  if (rated.length === 0) return [];

  // A show's reviews are the ones with no episode on them. Without
  // `episodeId: null`, a review of episode 400 would turn up as a review of
  // the show — the same rule `subjectReviews` follows.
  const reviews = await db.logEntry.findMany({
    where: {
      userId: { in: rated.map((r) => r.userId) },
      reviewText: { not: null },
      ...("episodeId" in target
        ? { episodeId: target.episodeId }
        : { podcastId: target.podcastId, episodeId: null }),
    },
    select: { id: true, userId: true },
    orderBy: { listenedDate: "desc" },
  });

  // Their most recent review of it, where somebody has logged it more than
  // once; `reviews` is newest-first, so the first hit wins.
  const newestReview = new Map<string, string>();
  for (const r of reviews) if (!newestReview.has(r.userId)) newestReview.set(r.userId, r.id);

  return rated.map((r) => {
    const tier = r.tier as Tier;
    const reviewId = newestReview.get(r.userId);
    return {
      userId: r.userId,
      username: r.user.username,
      displayName: r.user.displayName || r.user.username,
      avatarUrl: avatarSrc(r.userId),
      tierClass: TIER_CLASS[tier],
      tierLabel: TIER_LABEL[tier],
      reviewHref: reviewId ? `/review/${reviewId}` : null,
    };
  });
}

/**
 * Never throws. A show page renders perfectly well without this strip, so a
 * database blip costs the section rather than the page — the same bargain
 * `subjectReviews` and the ratings summary make.
 *
 * Resolves the viewer itself, like `getViewerPodcastState`, so a page can drop
 * it straight into its `Promise.all` without an auth round trip first.
 */
export async function getPodcastFriendsActivity(
  externalId: string,
  limit = 12,
): Promise<FriendActivity[]> {
  if (!externalId) return [];
  try {
    const viewer = await getCurrentUser();
    if (!viewer) return [];

    const podcast = await db.podcast.findUnique({
      where: { externalId },
      select: { id: true },
    });
    // No local row means nobody has ever acted on this show, so nobody you
    // follow has rated it either.
    if (!podcast) return [];

    return await loadFriendsActivity(viewer.id, { podcastId: podcast.id }, limit);
  } catch (error) {
    console.error("[friends] could not read a show's friend activity:", error);
    return [];
  }
}

export async function getEpisodeFriendsActivity(
  podcastExternalId: string,
  episodeKey: string,
  limit = 12,
): Promise<FriendActivity[]> {
  if (!podcastExternalId || !episodeKey) return [];
  try {
    const viewer = await getCurrentUser();
    if (!viewer) return [];

    const podcast = await db.podcast.findUnique({
      where: { externalId: podcastExternalId },
      select: { id: true },
    });
    if (!podcast) return [];

    // The route key is a hash of the feed guid, so the row is found by hashing
    // candidates rather than by id — `findStoredEpisodeId` is the one place
    // that knows how, and it handles the `pt-show:` scoped copies too.
    const episodeId = await findStoredEpisodeId(podcast.id, episodeKey);
    if (!episodeId) return [];

    return await loadFriendsActivity(viewer.id, { episodeId }, limit);
  } catch (error) {
    console.error("[friends] could not read an episode's friend activity:", error);
    return [];
  }
}

/**
 * The people this profile is friends with — **mutual follows**, matching the
 * "N Friends" count beside it. Friendship is not stored; it is the overlap, as
 * `userFollow.ts` explains, so this filters outgoing follows by whether the
 * other side follows back.
 *
 * Never throws, for the same reason as above.
 */
export async function getFriends(userId: string, limit = 24): Promise<ProfileFriend[]> {
  try {
    const rows = await db.follow.findMany({
      where: {
        followerId: userId,
        following: { following: { some: { followingId: userId } } },
      },
      select: {
        following: { select: { id: true, username: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return rows.map((row) => ({
      userId: row.following.id,
      username: row.following.username,
      displayName: row.following.displayName || row.following.username,
      avatarUrl: avatarSrc(row.following.id),
    }));
  } catch {
    return [];
  }
}
