import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { guardWrite, tooManyRequests } from "@/lib/rateLimit";
import { notify } from "@/lib/notifications";

/**
 * Like / unlike a review or a list.
 *
 * **Reviews and lists only.** Sasha's call: podcasts and episodes are *rated*,
 * not liked. He may add likes for them later, which is why the table takes a
 * nullable target rather than being named after either one.
 *
 * A "review" is a `LogEntry` carrying `reviewText` — there is no separate
 * table — so the id here is a `LogEntry` id, same as `/review/[id]` uses.
 */

/** Exactly one target, and it must exist. Returns null when the body is bad. */
async function resolveTarget(body: unknown) {
  const { logEntryId, listId } = (body ?? {}) as { logEntryId?: string; listId?: string };
  // Both or neither is a caller bug, not a thing to guess at.
  if (Boolean(logEntryId) === Boolean(listId)) return null;

  if (logEntryId) {
    // `userId` so the like can notify whoever wrote it.
    const entry = await db.logEntry.findUnique({
      where: { id: String(logEntryId) },
      select: { id: true, userId: true },
    });
    return entry ? { target: { logEntryId: entry.id, listId: null }, ownerId: entry.userId } : null;
  }
  const list = await db.list.findUnique({
    where: { id: String(listId) },
    select: { id: true, userId: true, isWatchlist: true },
  });
  // Next listening is a List, but it is nobody's to like — it isn't published.
  return list && !list.isWatchlist
    ? { target: { logEntryId: null, listId: list.id }, ownerId: list.userId }
    : null;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });
  const writeLimit = guardWrite(user.id);
  if (!writeLimit.allowed) return tooManyRequests(writeLimit);

  const resolved = await resolveTarget(await request.json().catch(() => null));
  if (!resolved) return NextResponse.json({ error: "Pass exactly one of logEntryId or listId." }, { status: 400 });
  const { target, ownerId } = resolved;

  // Liking twice is the same as liking once — the composite uniques make that
  // true at the database level, and this makes a double click a no-op rather
  // than an error.
  const existing = await db.like.findFirst({
    where: { userId: user.id, ...target },
    select: { id: true },
  });
  if (!existing) {
    try {
      await db.like.create({ data: { userId: user.id, ...target } });
    } catch (error) {
      // P2002 = the composite unique fired, so a concurrent request got there
      // first. Already liked is the state this route is trying to reach, so
      // that is success, not an error. Without this, a fast double-click sent
      // two overlapping requests, both saw no existing row, and the loser 500'd.
      if ((error as { code?: string })?.code !== "P2002") throw error;
    }
  }

  const count = await db.like.count({ where: target });

  // After the like is written, never beside it: a notification is the least
  // important thing in this request and `notify` cannot throw, so the like is
  // safe either way. It skips liking your own work and anything already sent
  // in the last day, so a like/unlike loop cannot fill somebody's bell.
  await notify({ recipientId: ownerId, actorId: user.id, type: "LIKE", ...target });

  return NextResponse.json({ ok: true, liked: true, count });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });
  const writeLimit = guardWrite(user.id);
  if (!writeLimit.allowed) return tooManyRequests(writeLimit);

  const resolved = await resolveTarget(await request.json().catch(() => null));
  if (!resolved) return NextResponse.json({ error: "Pass exactly one of logEntryId or listId." }, { status: 400 });
  const { target } = resolved;

  // No notification, and the existing one is left alone: "X liked your review"
  // was true when it was written, and retracting it later would read strangely.
  await db.like.deleteMany({ where: { userId: user.id, ...target } });

  const count = await db.like.count({ where: target });
  return NextResponse.json({ ok: true, liked: false, count });
}
