import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { uniqueListSlug, listPath } from "@/lib/listSlug";
import { getCurrentUser } from "@/lib/auth";
import { ensurePodcast, ensureEpisode } from "@/lib/ensureRecords";
import { avatarSrc } from "@/lib/avatar";
import { guardWrite, tooManyRequests } from "@/lib/rateLimit";
import { submitToIndexNow } from "@/lib/indexNow";

/** How many covers the picker stacks on a row before it shows a "+N". */
const COVERS_PER_ROW = 4;

/**
 * Caps on what one request may ask for. Each item can cost an iTunes lookup and
 * a feed fetch, resolved one after another, so an uncapped request could hold a
 * function for minutes. The longest title in use on 2026-11-06 was 30
 * characters and the longest description 47.
 */
const MAX_ITEMS = 100;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 2000;

/**
 * The signed-in user's lists, for the "Add to list" picker.
 *
 * Shaped for the row the Figma draws — avatar, title, author, a stack of the
 * first few covers — rather than returning whole `List` rows and making the
 * client dig the covers out of nested includes.
 *
 * Next listening is excluded: it is a `List` with `isWatchlist`, it has its own
 * button right next to this one, and it is not a list the user made.
 */
export async function GET() {
  const user = await getCurrentUser();
  // Not an error — the picker uses this to offer a login link instead.
  if (!user) return NextResponse.json({ lists: [], loggedIn: false });

  const lists = await db.list.findMany({
    where: { userId: user.id, isWatchlist: false },
    orderBy: { createdAt: "desc" },
    include: {
      items: {
        orderBy: { position: "asc" },
        take: COVERS_PER_ROW,
        include: { podcast: true, episode: { include: { podcast: true } } },
      },
      _count: { select: { items: true } },
    },
  });

  return NextResponse.json({
    loggedIn: true,
    // The owner is the same on every row — these are the viewer’s own lists —
    // and avatarUrl is often a base64 data URI running to ~90KB, so repeating
    // it per row would multiply the payload for nothing.
    owner: { name: user.displayName, avatarUrl: avatarSrc(user.id) },
    lists: lists.map((list) => ({
      id: list.id,
      title: list.title,
      itemCount: list._count.items,
      covers: list.items
        .map((i) => i.podcast?.coverUrl ?? i.episode?.coverUrl ?? i.episode?.podcast?.coverUrl ?? null)
        .filter((c): c is string => Boolean(c)),
    })),
  });
}

type IncomingItem = {
  externalId?: string;
  episodeKey?: string | null;
  /** Search term only, for recovering an episode the feed dropped. See ensureEpisode. */
  episodeTitle?: string | null;
};

/**
 * Create a list from the Create List page.
 *
 * The whole form arrives at once — title, description, ranked flag and every
 * title the user added — because that page is a single submit, not an
 * incremental editor. Adding to a list afterwards goes through
 * `/api/lists/items` instead.
 *
 * `ensurePodcast` / `ensureEpisode` materialise the rows `ListItem`
 * foreign-keys to, same as every other write on this site.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });
  const writeLimit = guardWrite(user.id, "lists-create");
  if (!writeLimit.allowed) return tooManyRequests(writeLimit);

  const body = await request.json().catch(() => ({}));
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const isRanked = Boolean(body?.isRanked);
  const incoming: IncomingItem[] = Array.isArray(body?.items) ? body.items : [];

  if (!title) return NextResponse.json({ error: "A list needs a title." }, { status: 400 });
  if (incoming.length === 0) return NextResponse.json({ error: "Add at least one title." }, { status: 400 });
  if (title.length > MAX_TITLE) {
    return NextResponse.json({ error: `List titles can be ${MAX_TITLE} characters at most.` }, { status: 400 });
  }
  if (description.length > MAX_DESCRIPTION) {
    return NextResponse.json({ error: `Descriptions can be ${MAX_DESCRIPTION} characters at most.` }, { status: 400 });
  }
  if (incoming.length > MAX_ITEMS) {
    return NextResponse.json({ error: `A list can hold ${MAX_ITEMS} titles at most.` }, { status: 400 });
  }

  try {
    // Everything is resolved BEFORE the list is created, so a lookup that
    // fails can't leave a half-built list behind. Dropping the failures
    // silently would be worse — the user would see a list missing entries it
    // never told them about.
    const targets: { podcastId: string | null; episodeId: string | null }[] = [];
    for (const [index, item] of incoming.entries()) {
      if (!item?.externalId) continue;

      if (item.episodeKey) {
        const episodeId = await ensureEpisode(String(item.externalId), String(item.episodeKey), typeof item.episodeTitle === "string" ? item.episodeTitle : undefined);
        // Apple only seems to index episodes its feed still carries, so this is
        // rare — but a show that truncates its feed between the search and the
        // submit would land here. failedIndex lets the form name the title
        // instead of making the user guess which one to remove.
        if (!episodeId) {
          return NextResponse.json(
            { error: "That episode is no longer in its show's feed.", failedIndex: index },
            { status: 404 },
          );
        }
        targets.push({ podcastId: null, episodeId });
      } else {
        targets.push({ podcastId: await ensurePodcast(String(item.externalId)), episodeId: null });
      }
    }

    if (targets.length === 0) return NextResponse.json({ error: "Add at least one title." }, { status: 400 });

    // One nested write, so the list and its items land together or not at all.
    // As two separate writes, a failure in between left an empty list behind,
    // and the retry the error invited made a second one.
    //
    // Positions are the order the user arranged them in, which is what a
    // ranked list numbers and what "List order" sorts by. Duplicates were
    // already prevented client-side.
    const list = await db.list.create({
      data: {
        userId: user.id,
        title,
        // The readable URL, minted once from the title. See listSlug.ts.
        slug: await uniqueListSlug(title),
        description: description || null,
        isRanked,
        items: { create: targets.map((target, i) => ({ position: i + 1, ...target })) },
      },
      select: { id: true, slug: true },
    });

    // A page that has just come into existence and that nothing links to yet,
    // which is the case IndexNow is for. The sitemap would carry it eventually;
    // this is the same news, sooner. Never a watchlist — those are made by
    // `/api/next-listening`, not here.
    submitToIndexNow([listPath(list)]);

    // `path` so the form lands on the readable URL rather than the id, which
    // would only redirect. `id` stays for anything already reading it.
    return NextResponse.json({ ok: true, id: list.id, path: listPath(list) });
  } catch {
    return NextResponse.json({ error: "Could not create that list." }, { status: 502 });
  }
}

/**
 * Change a list's title or its description.
 *
 * **The slug is deliberately not touched.** It was minted from the title at
 * creation and is the list's permanent address — rewriting it on every rename
 * would break the URL everywhere it had been shared, which costs far more than
 * a slug that no longer matches the title. See src/lib/listSlug.ts. So a title
 * is free to improve, in the heading and in the `<title>` tag, without moving
 * the page.
 *
 * Only the owner, and only their own list: the `userId` in the `where` is what
 * makes a forged `listId` update nothing rather than somebody else's list.
 */
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });
  // The ordinary write bucket, not the small `lists-create` one: an edit is a
  // single UPDATE, with none of the Apple lookups that make creation expensive.
  const writeLimit = guardWrite(user.id);
  if (!writeLimit.allowed) return tooManyRequests(writeLimit);

  const body = await request.json().catch(() => null);
  const listId = typeof body?.listId === "string" ? body.listId : "";
  if (!listId) return NextResponse.json({ error: "Missing listId." }, { status: 400 });

  // Absent means "leave it alone"; an empty description means "clear it".
  const hasTitle = typeof body?.title === "string";
  const hasDescription = typeof body?.description === "string";
  if (!hasTitle && !hasDescription) {
    return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  }

  const title = hasTitle ? String(body.title).trim() : undefined;
  const description = hasDescription ? String(body.description).trim() : undefined;

  if (title !== undefined && !title) {
    return NextResponse.json({ error: "A list needs a title." }, { status: 400 });
  }
  if (title !== undefined && title.length > MAX_TITLE) {
    return NextResponse.json({ error: `List titles can be ${MAX_TITLE} characters at most.` }, { status: 400 });
  }
  if (description !== undefined && description.length > MAX_DESCRIPTION) {
    return NextResponse.json({ error: `Descriptions can be ${MAX_DESCRIPTION} characters at most.` }, { status: 400 });
  }

  try {
    const result = await db.list.updateMany({
      where: { id: listId, userId: user.id, isWatchlist: false },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(description !== undefined ? { description: description || null } : {}),
      },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "That list could not be found." }, { status: 404 });
    }

    // The signed-out copy of this page is cached for five minutes. Without
    // this, an owner who fixes a typo would be told it is live while every
    // visitor still saw the old text — and the whole point of editing the
    // description is that search engines read the new one.
    // The slug, not the id: the slug URL is the one that gets cached, so
    // revalidating `/list/<id>` would clear a copy nobody is served.
    const list = await db.list.findUnique({ where: { id: listId }, select: { id: true, slug: true } });
    if (list) {
      const path = listPath(list);
      revalidatePath(path);
      revalidatePath(`/cached${path}`);
      // The title and description are the page's indexable text, so a rewrite
      // is worth re-crawling. `updateMany` above already excluded watchlists,
      // which are `noindex` and must never be submitted.
      submitToIndexNow([path]);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not save those changes." }, { status: 502 });
  }
}
