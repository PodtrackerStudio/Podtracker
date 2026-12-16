import { db } from "./db";
import { avatarSrc } from "./avatar";
import { listPath } from "./listSlug";

/**
 * The lists that feature a show — the ones that include it, or any of its
 * episodes.
 *
 * **Replaces three invented people.** The show page's "Popular Lists" was a
 * hardcoded array — "Good Self-help podcasts" by Ronnie, "Listens of the week"
 * by JackM — every one of them linking to `#`, behind `HAS_COMMUNITY_DATA` so
 * nobody ever saw it. The fourth fabrication found on these pages, after the
 * friends' strip, the popular reviews and the top-rated episodes.
 *
 * **Why this matters beyond removing a mock.** A hand-written list about a show
 * is some of the only content on this site that exists nowhere else, and until
 * now the only route to one was its author's profile. That is a weak path for a
 * reader and a weaker one for a crawler. A show page is where somebody already
 * is when they want it, and it is a page search engines already fetch.
 *
 * Ordered by likes and then recency — the same "popular" ordering as the home
 * feed and `subjectReviews`. Deliberately *not* ranked by how much of the list
 * is this show: with a handful of lists on the site the ordering is decorative,
 * and a relevance score would be machinery sitting idle. Worth revisiting when
 * a show genuinely has a dozen lists.
 */

export type PodcastListCard = {
  id: string;
  href: string;
  title: string;
  authorName: string;
  authorAvatarUrl: string;
  /** Up to three covers, for the strip on the right of the row. */
  gallery: string[];
  /** How many items are not in `gallery`; 0 means the strip is the whole list. */
  more: number;
};

/**
 * Never throws. A show page renders perfectly well without this section, so a
 * database blip costs the section rather than the page — the same bargain
 * `subjectReviews` and `friendsActivity` make.
 */
export async function getListsFeaturingPodcast(
  externalId: string,
  limit = 3,
): Promise<PodcastListCard[]> {
  if (!externalId) return [];

  try {
    const podcast = await db.podcast.findUnique({
      where: { externalId },
      select: { id: true },
    });
    // No local row means nobody has ever acted on this show, so no list holds
    // it either.
    if (!podcast) return [];

    // The show itself, or any episode of it — a list of "best JRE episodes"
    // holds episodes and never the show, and is the most relevant list there
    // could be for that show's page.
    const featuring = {
      OR: [{ podcastId: podcast.id }, { episode: { podcastId: podcast.id } }],
    };

    const lists = await db.list.findMany({
      where: { isWatchlist: false, items: { some: featuring } },
      orderBy: [{ likes: { _count: "desc" } }, { createdAt: "desc" }],
      take: limit,
      select: {
        id: true,
        slug: true,
        title: true,
        user: { select: { id: true, displayName: true, username: true } },
        _count: { select: { items: true } },
        items: {
          orderBy: { position: "asc" },
          take: 3,
          select: {
            podcast: { select: { coverUrl: true } },
            episode: { select: { coverUrl: true, podcast: { select: { coverUrl: true } } } },
          },
        },
      },
    });

    return lists.map((list) => {
      // An episode usually has no art of its own and inherits the show's.
      const gallery = list.items
        .map((i) => i.podcast?.coverUrl ?? i.episode?.coverUrl ?? i.episode?.podcast?.coverUrl ?? null)
        .filter((url): url is string => Boolean(url));

      return {
        id: list.id,
        href: listPath(list),
        title: list.title,
        authorName: list.user.displayName || list.user.username,
        authorAvatarUrl: avatarSrc(list.user.id),
        gallery,
        // Counted against the whole list, not against `gallery`, which drops
        // items whose art failed to load — otherwise a list of three with one
        // missing cover would claim to have a fourth.
        more: Math.max(0, list._count.items - list.items.length),
      };
    });
  } catch (error) {
    console.error("[lists] could not read the lists featuring a show:", error);
    return [];
  }
}
