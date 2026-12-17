import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The shared pieces of a share card — the image a platform draws when somebody
 * pastes a Podtracker link into X, Discord, iMessage or a YouTube description.
 *
 * **There is no Figma frame for these.** Sasha's frames cover the site, not its
 * link previews, so the layout here is the one thing on the site that was not
 * handed over — raised with him rather than slipped in. Everything *in* it is
 * from the documented design system: the tier colours, the accent blue, the
 * page background, and the site's own serif. Nothing new was chosen.
 *
 * **Why the font is a TTF in `src/lib`.** `ImageResponse` renders through
 * Satori, which reads TTF, OTF and WOFF and **cannot read WOFF2** — and
 * `public/fonts` holds only WOFF2 since the self-hosting change. This is the
 * same file, converted, and it is server-only: it must not go in `public/`,
 * where `/fonts/*` is served to browsers as immutable.
 */

/** Every platform crops toward 1.91:1; this is the size they all accept. */
export const CARD = { width: 1200, height: 630 } as const;

/** Straight from globals.css. Hex rather than `var()` — Satori has no CSS vars. */
export const COLORS = {
  bg: "#e7e7e7",
  accent: "#c3dbff",
  primary: "#7bbaff",
  text: "#111111",
  muted: "#555555",
  onAccent: "#ffffff",
  tiers: ["#ff40d9", "#28ba60", "#c7bf2d", "#ff0000", "#999999"],
} as const;

let cached: ArrayBuffer | null = null;

/** The site's serif, read once per instance. */
export async function serif(): Promise<ArrayBuffer> {
  if (cached) return cached;
  const file = await readFile(path.join(process.cwd(), "src/lib/og/pt-serif-caption-400.ttf"));
  cached = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
  return cached;
}

/**
 * Cover art as data URIs, for the row across a list card.
 *
 * **Fetched here rather than left to Satori**, which throws if an `<img>` it is
 * given cannot be loaded — one slow CDN would turn the whole card into a 500
 * and the link would preview as nothing at all. Failures are dropped instead,
 * and the card renders with whatever arrived, or with none.
 */
export async function covers(urls: string[], limit = 4): Promise<string[]> {
  const wanted = urls.filter(Boolean).slice(0, limit);
  if (wanted.length === 0) return [];

  const results = await Promise.all(
    wanted.map(async (url) => {
      try {
        // A share card is not worth holding a request open for: a platform
        // that waits too long gives up and shows nothing.
        const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
        if (!res.ok) return null;
        const type = res.headers.get("content-type") ?? "image/jpeg";
        if (!type.startsWith("image/")) return null;
        const bytes = Buffer.from(await res.arrayBuffer());
        // Satori holds every image in memory while it rasterises.
        if (bytes.byteLength > 2_000_000) return null;
        return `data:${type};base64,${bytes.toString("base64")}`;
      } catch {
        return null;
      }
    }),
  );

  return results.filter((src): src is string => src !== null);
}
