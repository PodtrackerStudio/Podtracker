import { db } from "./db";
import { listPath } from "./listSlug";
import { usernameToPath } from "./routeParams";

/**
 * Reading and writing notifications.
 *
 * **A notification is never written alongside the thing it is about.** The
 * follow route learned this the hard way: the notification insert sat inside
 * the same transaction as the follow, the notifications table did not exist
 * yet in production, and so the *follow* silently rolled back. Every writer
 * here does its work first, then calls `notify`, which cannot throw.
 *
 * Undoing is deliberately silent — unliking, deleting a comment and
 * unfollowing all leave any existing notification alone. "X liked your
 * review" was true when it was written, and quietly retracting it would be
 * stranger than leaving it.
 */

/** Matches the follow route: the same person, the same thing, once a day. */
const DEDUPE_MS = 24 * 60 * 60 * 1000;

/**
 * Record that `actorId` did something to `recipientId`'s review or list.
 *
 * **Never throws and never returns an error.** A notification is the least
 * important thing in any request that creates one; losing it must not cost the
 * like, the comment, or the response.
 *
 * Skips silently when somebody acts on their own thing — liking your own
 * review is allowed, being told about it is not — and when an identical
 * notification already exists from the last day, so that unliking and reliking
 * in a loop cannot fill somebody's bell.
 */
export async function notify(input: {
  recipientId: string;
  actorId: string;
  type: "LIKE" | "COMMENT";
  logEntryId?: string | null;
  listId?: string | null;
}): Promise<void> {
  const { recipientId, actorId, type } = input;
  if (!recipientId || recipientId === actorId) return;

  const target = input.logEntryId
    ? { logEntryId: input.logEntryId, listId: null }
    : input.listId
      ? { logEntryId: null, listId: input.listId }
      : null;
  if (!target) return;

  try {
    const recent = await db.notification.findFirst({
      where: {
        userId: recipientId,
        actorId,
        type,
        ...target,
        createdAt: { gt: new Date(Date.now() - DEDUPE_MS) },
      },
      select: { id: true },
    });
    if (recent) return;

    await db.notification.create({ data: { userId: recipientId, actorId, type, ...target } });
  } catch (error) {
    console.error(
      "[notifications] the action succeeded but its notification did not. " +
        "If this is P2022 (column does not exist), the likes-and-comments " +
        "migration has not been applied to this database:",
      error,
    );
  }
}

/** How many unread, for the badge on the nav bell. */
export async function getUnreadNotificationCount(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, readAt: null } });
}

export type NotificationView = {
  id: string;
  type: "FOLLOW" | "FRIEND" | "LIKE" | "COMMENT";
  readAt: Date | null;
  createdAt: Date;
  actor: { id: string; username: string; displayName: string };
  /** Where the row goes: the thing that happened, or the person who did it. */
  href: string;
  /** What it reads after the actor's name. */
  text: string;
};

/**
 * The list, newest first.
 *
 * Capped rather than paginated. A hundred is far more than anyone will scroll,
 * and a page nobody can reach the bottom of is not worth the paging code until
 * somebody actually has that many.
 */
export async function getNotifications(userId: string, take = 100): Promise<NotificationView[]> {
  const rows = await db.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      type: true,
      readAt: true,
      createdAt: true,
      actor: { select: { id: true, username: true, displayName: true } },
      logEntryId: true,
      // The slug, because that is the list's address — `/list/<id>` only
      // redirects, and a notification should not spend a hop.
      list: { select: { id: true, slug: true } },
    },
  });

  // The wording and the destination are decided once, here, rather than in the
  // bell: the component cannot know whether a LIKE was on a review or a list
  // without re-deriving it from which id is null.
  return rows.map((n) => {
    const onList = Boolean(n.list);
    const href = n.logEntryId
      ? `/review/${n.logEntryId}`
      : n.list
        ? listPath(n.list)
        : `/user/${usernameToPath(n.actor.username)}`;

    const text =
      n.type === "FRIEND"
        ? "followed you back"
        : n.type === "FOLLOW"
          ? "followed you"
          : n.type === "LIKE"
            ? onList
              ? "liked your list"
              : "liked your review"
            : onList
              ? "commented on your list"
              : "commented on your review";

    return {
      id: n.id,
      type: n.type,
      readAt: n.readAt,
      createdAt: n.createdAt,
      actor: n.actor,
      href,
      text,
    };
  });
}

/**
 * Mark everything unread as read.
 *
 * Called when the bell popup is opened, so the badge clears by looking rather
 * than by clicking each one. The alternative — per-notification read state
 * driven by what scrolled into view — is a lot of machinery for a popup with
 * one kind of entry in it.
 */
export async function markAllNotificationsRead(userId: string): Promise<number> {
  const { count } = await db.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return count;
}
