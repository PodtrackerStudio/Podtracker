import { db } from "./db";

/**
 * Readable URLs for lists: `/list/best-joe-rogan-podcast-episodes` rather than
 * `/list/cmx28xcw0000c08jx73y5d3t5`.
 *
 * **Why it is worth a column.** A cuid carries none of the words anybody
 * searches for, and — more importantly than any ranking signal — nobody links
 * to, reads out, or trusts a URL made of random characters. The id keeps
 * working forever; it just stops being the address we advertise.
 *
 * **A slug is generated once, at creation, and never changes.** There is no
 * way to rename a list in the app, so a slug cannot go stale, and leaving it
 * fixed is what makes a shared link safe to keep. If renaming is ever added,
 * the slug must *not* follow the new title — a changed URL is a broken link
 * everywhere it was shared, which costs far more than an out-of-date slug.
 */

/** Static children of `/list`. A list slugged "create" would be unreachable. */
const RESERVED = new Set(["create", "new", "edit", "index"]);

/** The longest a slug may be, before any uniqueness suffix. */
const MAX_LENGTH = 60;

/**
 * Letters NFKD will not take apart, because each is its own letter rather
 * than an accented form of another. Without these, `straße` slugs to
 * `stra-e` and `Œuvre` to `uvre`.
 *
 * **This list and the translate/replace pair in the
 * `20261129000000_add_list_slug` migration must stay identical.** That
 * migration slugged the lists that already existed; this slugs every list
 * made since. If they disagree, the same title gets two different URLs
 * depending on when it was created.
 */
const LIGATURES: [RegExp, string][] = [
  [/æ/g, "ae"],
  [/œ/g, "oe"],
  [/ß/g, "ss"],
  [/ø/g, "o"],
  [/đ/g, "d"],
];

/**
 * Title → URL segment. Accents are folded rather than dropped, so "Café" is
 * "cafe" and not "caf". A title with nothing ASCII in it at all — all emoji,
 * or all CJK — yields "list", which the uniqueness pass then numbers.
 */
export function slugify(title: string): string {
  let folded = title.toLowerCase();
  for (const [pattern, replacement] of LIGATURES) folded = folded.replace(pattern, replacement);

  const base = folded
    .normalize("NFKD")
    // The combining marks NFKD just split off.
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_LENGTH)
    // slice() can leave a trailing hyphen behind.
    .replace(/-+$/g, "");

  if (!base) return "list";
  return RESERVED.has(base) ? `${base}-list` : base;
}

/**
 * A slug for this title that nothing else is using, as `base`, `base-2`,
 * `base-3` and so on.
 *
 * The taken slugs are read in one query rather than probed one at a time, and
 * the unique index on the column is still what actually guarantees this — two
 * simultaneous creations could both read the same set. A collision there
 * surfaces as a failed insert, which the caller retries; it does not produce
 * two lists at one URL.
 */
export async function uniqueListSlug(title: string): Promise<string> {
  const base = slugify(title);

  const taken = new Set(
    (
      await db.list.findMany({
        where: { OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] },
        select: { slug: true },
      })
    ).flatMap((l) => (l.slug ? [l.slug] : [])),
  );

  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }

  // A thousand lists with the same title. Fall back to something certainly
  // free rather than looping forever.
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * Where a list lives: its slug when it has one, its id otherwise.
 *
 * `slug` is required rather than optional on purpose — optional would let a
 * caller that forgot to select the column typecheck cleanly and quietly emit
 * id URLs, which is the exact failure this is meant to prevent.
 */
export function listPath(list: { id: string; slug: string | null }): string {
  return `/list/${list.slug ?? list.id}`;
}
