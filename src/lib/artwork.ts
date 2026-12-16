/**
 * Cover art at the size it will be shown, in a modern format.
 *
 * **Images were 75–80% of every page's download** (Lighthouse on the live
 * site, 2026-11-18: 1.3–1.5 MB of ~1.7 MB). Everything was requested at
 * 600px, as whatever format the publisher uploaded. One cover on the landing
 * page was a 399 KB PNG; the same image as 600px WebP is 22 KB, and at 300px
 * it is 9 KB.
 *
 * Two image servers will resize on request, and this asks them to:
 *
 *   - **Apple (`*.mzstatic.com`)** — the size and format are the last path
 *     segment, `…/600x600bb.png`. Rewritten to the wanted size and `.webp`.
 *   - **imgix (`*.imgix.net`)** — where several large podcast hosts
 *     (Megaphone among them) keep episode art. Takes `w`/`h` query
 *     parameters. Left alone if the URL is signed (`s=`), since changing a
 *     signed URL breaks it.
 *
 * Anything else — a feed's image on an unknown host, a local placeholder, an
 * avatar — is returned untouched.
 *
 * `cssPixels` is the size on screen. It is doubled for high-density screens
 * and rounded up to a few standard steps, so the image servers and the
 * browser cache see a handful of URLs rather than one per layout.
 */
const STEPS = [100, 200, 300, 600];

export function artworkAt(url: string | null | undefined, cssPixels: number): string {
  if (!url) return url ?? "";
  const wanted = cssPixels * 2;
  const size = STEPS.find((s) => s >= wanted) ?? STEPS[STEPS.length - 1];

  if (/^https:\/\/[a-z0-9-]+\.mzstatic\.com\//i.test(url)) {
    return url.replace(/\/\d+x\d+(bb)?(-\d+)?\.(jpg|jpeg|png|webp)$/i, `/${size}x${size}bb.webp`);
  }

  if (/^https:\/\/[a-z0-9-]+\.imgix\.net\//i.test(url)) {
    try {
      const u = new URL(url);
      if (u.searchParams.has("s")) return url;
      u.searchParams.set("w", String(size));
      u.searchParams.set("h", String(size));
      u.searchParams.set("fit", "crop");
      u.searchParams.set("auto", "format,compress");
      return u.toString();
    } catch {
      return url;
    }
  }

  return url;
}

/**
 * The origin a cover will be fetched from, for a `preconnect` hint.
 *
 * Covers come from whichever CDN the publisher uses — Apple's `mzstatic`
 * for anything that came out of the charts, imgix and others for feed art —
 * so the host cannot be hardcoded. Taking it from the URL about to be
 * rendered is exact and costs nothing.
 *
 * Returns null for a local path (`/default-avatar.webp`), which needs no
 * hint, and for anything unparseable.
 */
export function artworkOrigin(url: string | null | undefined): string | null {
  if (!url || url.startsWith("/")) return null;
  try {
    const { origin, protocol } = new URL(url);
    return protocol === "https:" ? origin : null;
  } catch {
    return null;
  }
}

/**
 * The same cover at several widths, for a `srcset`.
 *
 * **Why this exists.** `artworkAt` has to assume a pixel ratio, and it assumes
 * 2. That is right for most screens and wrong for two common cases: a 3×
 * phone, and Windows display scaling, where 150% on an already-dense panel
 * puts the effective ratio well past 2. A cover asked for at 150 CSS pixels
 * then arrives as a 300px image on a box that wanted 370, and it reads soft —
 * which is exactly the "a bit blurry" Sasha saw on Explore's top row, where
 * the grid also widens to 155px cards between breakpoints.
 *
 * Guessing a higher fixed size is the wrong fix: it costs every visitor the
 * bytes so that the densest screen is happy. `srcset` is the mechanism built
 * for this — the browser knows its own pixel ratio and the box's real width,
 * and picks. A 1× laptop still downloads the small one.
 *
 * **Only sizes already proven to work are offered.** The candidates come from
 * `STEPS`, the same ladder `artworkAt` picks from, and Apple and imgix already
 * serve every one of them today. Nothing here asks a CDN for a size the site
 * has not been requesting all along.
 *
 * A host neither resizer understands returns one unchanged URL and no srcset,
 * because offering the same file at two widths would tell the browser a lie.
 */
export function artworkSrcSet(
  url: string | null | undefined,
  cssPixels: number,
): { src: string; srcSet?: string; sizes?: string } {
  const src = artworkAt(url, cssPixels);
  if (!url || src === url) return { src };

  // Everything from the size `artworkAt` would have chosen upwards: that one
  // covers a 2× screen, the larger ones cover denser screens and the wider
  // cards a fluid grid produces between breakpoints.
  const from = STEPS.findIndex((s) => s >= cssPixels * 2);
  const candidates = STEPS.slice(from === -1 ? STEPS.length - 1 : from);

  const entries = candidates
    .map((size) => {
      const at = artworkAt(url, Math.ceil(size / 2));
      return at === url ? null : `${at} ${size}w`;
    })
    .filter((entry): entry is string => entry !== null);

  // One candidate is no choice at all, and a one-entry srcset only adds bytes
  // to the HTML.
  if (entries.length < 2) return { src };

  return { src, srcSet: entries.join(", "), sizes: `${cssPixels}px` };
}
