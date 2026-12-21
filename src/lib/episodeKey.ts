import { createHash } from "crypto";

/**
 * A stable, URL-safe id for an episode, derived from its RSS `guid`.
 *
 * **Why this exists.** Episode ids used to be the item's position in the feed
 * (`1`, `2`, `3`…). Positions shift every time a show publishes, so a rating
 * attached to "position 3" silently comes to mean a different episode a week
 * later. Nothing read the value while everything was mock, but the moment
 * ratings and diary entries are stored against episodes it would corrupt them.
 *
 * The feed's `guid` is the stable identifier, but it can't be a route segment
 * as-is: guids are arbitrary strings and are frequently full URLs. Hashing
 * gives a short fixed-length token that is safe in a path and stable for the
 * life of the episode.
 *
 * 12 hex chars = 48 bits. For collisions to matter, two episodes *of the same
 * show* would have to collide; at feed sizes (thousands at most) that is
 * negligible. The `Episode` row keeps the real guid, so the mapping back is
 * never lost.
 */
export function episodeKeyFromGuid(guid: string): string {
  return createHash("sha256").update(guid.replace(SHOW_SCOPE, "")).digest("hex").slice(0, 12);
}

/**
 * The prefix on an `Episode.externalId` stored under its show's scope.
 *
 * `Episode.externalId` is unique across the whole table, but guids are only
 * unique within a feed. A guid that two shows share — a crossover episode, a
 * show re-published under a new feed, a feed numbering its guids 1, 2, 3 —
 * could never be stored for the second show: every rate, log or list-add on it
 * failed. `ensureEpisode` stores that second copy as
 * `pt-show:<itunes id>::<guid>`. Making the column unique per show would be
 * cleaner, but it needs a migration on the live database.
 *
 * `episodeKeyFromGuid` strips the prefix, so a scoped row hashes to the same
 * route key as the episode in the feed and every existing lookup still matches.
 * No real guid starts with `pt-show:`.
 */
const SHOW_SCOPE = /^pt-show:\d+::/;

export function showScopedGuid(showExternalId: string, guid: string): string {
  return `pt-show:${showExternalId}::${guid}`;
}

/**
 * The feed's own guid, with any scoping prefix removed — what a stored
 * `Episode.externalId` meant before it was namespaced. Uses the same pattern
 * as the hashing above, so the two can never disagree about what a prefix is.
 */
export function unscopedGuid(storedId: string): string {
  return storedId.replace(SHOW_SCOPE, "");
}

/**
 * The route for an episode, built from the ids the routes actually use.
 *
 * **Four separate pages got this wrong the same way** — the review page, the
 * diary, the ratings list and the profile's listening strip all built
 * `/podcast/<x>/episode/<y>` out of *database cuids* instead of the show's
 * iTunes id and the hashed feed guid. Such a link matches no episode in any
 * feed, and `getEpisodeDetail` answers an unmatched key with its placeholder,
 * so every one of them silently rendered the "Inside Modern Politics – Ezra
 * Klein" stand-in instead of the episode that was logged.
 *
 * `episodeGuid` is `Episode.externalId` — the RAW guid, which is hashed here.
 * Falls back to the show page when the episode has no guid, and returns null
 * when there is no show to link to at all.
 */
export function episodeHref(showExternalId: string | null | undefined, episodeGuid: string | null | undefined): string | null {
  if (!showExternalId) return null;
  if (!episodeGuid) return `/podcast/${showExternalId}`;
  return `/podcast/${showExternalId}/episode/${episodeKeyFromGuid(episodeGuid)}`;
}
