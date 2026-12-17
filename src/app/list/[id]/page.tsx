import type { Metadata } from "next";
import { notFound, redirect, permanentRedirect } from "next/navigation";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { AddPodcastsBar } from "@/components/AddPodcastsBar";
import { FilterMenu, type FilterOption } from "@/components/FilterMenu";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getListForView } from "@/lib/lists";
import { ListDetailClient } from "./ListDetailClient";
import { EditListForm } from "./EditListForm";
import styles from "./list.module.css";
import { usernameToPath } from "@/lib/routeParams";
import { JsonLd } from "@/components/JsonLd";
import { listPath } from "@/lib/listSlug";
import { staticSiteOrigin } from "@/lib/siteUrl";

/**
 * One sentence about the list, for the meta description and the `ItemList`.
 * Shared so the two cannot drift: a page whose structured data describes it
 * differently from its own meta tag is a page a crawler has to pick between.
 */
function listDescription(list: { description: string | null; items: unknown[]; ownerName: string }): string {
  const written = list.description?.replace(/\s+/g, " ").trim();
  if (written) return written;
  const n = list.items.length;
  return `A list of ${n} ${n === 1 ? "podcast" : "podcasts"} by ${list.ownerName} on Podtracker.`;
}

const MEDIA_OPTIONS: FilterOption[] = [
  { value: "shows", label: "Shows only" },
  { value: "episodes", label: "Episodes only" },
];

/**
 * A user's list, rendered from the database.
 *
 * This used to serve one hardcoded mock — the "Joe Rogan- MMA Show" list —
 * for every id, which is why creating a list appeared to work and then dropped
 * you on somebody else's. Nothing is hardcoded now; an id that isn't a real
 * list 404s.
 *
 * The owner gets the same "Add podcasts…" bar as Next listening, so adding to
 * a list after creating it means opening the list, exactly as Sasha asked.
 *
 * The All media menu is the same `FilterMenu` as Next listening and the ratings
 * page. It reads its selection from the query string, so a filtered list is a
 * linkable URL rather than component state.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;

  const list = await getListForView(id).catch(() => null);
  if (!list) return {};

  // Next listening redirects to the owner's page, so this url is never the
  // destination and should not be the one in an index.
  if (list.isWatchlist) return { robots: { index: false, follow: false } };

  const description = listDescription(list);

  // The list's own name and nothing else. The layout appends "· Podtracker",
  // and Google truncates around 60 characters — "— a list by sasha" sat
  // between the words somebody actually searched for and the brand, pushing
  // both towards the cut. The author is in the description and in the
  // structured data below, which is where a byline belongs.
  return {
    title: list.title,
    description,
    // Always the slug, whichever spelling was requested — the point of a
    // canonical is that both URLs credit one page.
    alternates: { canonical: listPath(list) },
    openGraph: {
      type: "article",
      title: list.title,
      description,
      url: listPath(list),
      // **Named explicitly rather than left to `opengraph-image.tsx`.** A
      // signed-out visitor — which every link previewer and crawler is — gets
      // this page through `/cached/[...path]` (see src/proxy.ts), and the file
      // convention is scoped to *this* segment, so it never reaches them.
      // Pointing at the same generated route works down both paths.
      images: [{ url: `${listPath(list)}/opengraph-image`, width: 1200, height: 630, alt: list.title }],
    },
    // The generated card is a real 1200x630, so the wide card is right here —
    // unlike show and episode pages, whose artwork is square.
    twitter: {
      card: "summary_large_image",
      title: list.title,
      description,
      images: [`${listPath(list)}/opengraph-image`],
    },
  };
}

export default async function ListDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ media?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  const list = await getListForView(id);
  if (!list) notFound();

  // Next listening is a List too (isWatchlist). It has its own page — land
  // there rather than rendering it as a list the user curated.
  if (list.isWatchlist) redirect(`/user/${usernameToPath(list.ownerUsername)}/next-listening`);

  // Reached by id, but this list has a readable URL: send them there for good.
  // 308 rather than 307, because this is permanent and a temporary redirect
  // asks search engines to keep crediting the id — which is the whole thing
  // the slug exists to stop. Every link shared before slugs existed lands
  // here and still works.
  if (id !== list.slug && list.slug) permanentRedirect(listPath(list));

  const viewer = await getCurrentUser();
  const isOwner = viewer?.id === list.ownerId;

  const [likeCount, likedByViewer] = await Promise.all([
    db.like.count({ where: { listId: list.id } }),
    viewer
      ? db.like.findFirst({ where: { userId: viewer.id, listId: list.id }, select: { id: true } }).then(Boolean)
      : Promise.resolve(false),
  ]);

  const media = ["shows", "episodes"].includes(sp.media ?? "") ? sp.media : "all";
  const items =
    media === "shows"
      ? list.items.filter((i) => i.kind === "show")
      : media === "episodes"
        ? list.items.filter((i) => i.kind === "episode")
        : list.items;

  // **This is what carries the list's contents to a search engine.** The
  // episode titles are on the page only as `alt` text and inside the
  // `media-thumb` hover popup — a deliberate design decision (see CLAUDE.md),
  // but one that leaves a crawler very little to read. `ItemList` states the
  // same thing in a form built to be read by machines, without changing what
  // anyone sees.
  //
  // Every item is listed, not just the filtered view: the filter is a query
  // string, and the canonical URL is the whole list.
  const origin = staticSiteOrigin();
  const schema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: list.title,
    description: listDescription(list),
    url: `${origin}${listPath(list)}`,
    numberOfItems: list.items.length,
    // Only claimed for a ranked list. An unordered list that says it is
    // ordered is worse than one that says nothing.
    ...(list.isRanked ? { itemListOrder: "https://schema.org/ItemListOrderDescending" } : {}),
    author: { "@type": "Person", name: list.ownerName, url: `${origin}/user/${usernameToPath(list.ownerUsername)}` },
    itemListElement: list.items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.title,
      url: `${origin}${item.href}`,
    })),
  };

  return (
    <>
      <JsonLd data={schema} />
      <SiteNav />

      <main className={styles.main}>
        <div className={styles.header}>
          <h1 className={styles.title}>{list.title}</h1>
          <div className={styles.byline}>by {list.ownerName}</div>
          {/* Owner only. The description is the one piece of prose on this
              page a search engine can read — the item names live in alt text
              and the hover popup — and until this existed it could only be set
              at creation. The title is safe to improve too: the slug is
              permanent, so renaming does not move the URL. */}
          {isOwner && (
            <div style={{ marginTop: 14 }}>
              <EditListForm
                listId={list.id}
                initialTitle={list.title}
                initialDescription={list.description}
              />
            </div>
          )}
        </div>

        {/* Filter on the left, add bar centred — the same arrangement as the
            Next listening page's control row. Anyone can filter; only the
            owner can add. */}
        <div className={styles.controlsRow}>
          <FilterMenu param="media" options={MEDIA_OPTIONS} defaultLabel="All media" />
          {isOwner && (
            <div className={styles.addSlot}>
              <AddPodcastsBar endpoint="/api/lists/items" extraBody={{ listId: list.id }} collectionName={list.title} />
            </div>
          )}
        </div>

        <ListDetailClient
          items={items}
          isOwner={isOwner}
          totalCount={list.items.length}
          isRanked={list.isRanked}
          description={list.description}
          like={{ listId: list.id, count: likeCount, likedByViewer, signedIn: Boolean(viewer) }}
        />
      </main>

      <SiteFooter />
    </>
  );
}
