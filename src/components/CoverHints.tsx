"use client";

import ReactDOM from "react-dom";
import { artworkOrigin } from "@/lib/artwork";

/**
 * Tells the browser where the cover art is coming from, before it has parsed
 * far enough to find an `<img>`.
 *
 * **Why image timing was inconsistent.** Covers are served by whichever CDN
 * the publisher uses, and nothing on the page mentioned those hosts until the
 * first `<img>` was parsed. Every visit therefore paid DNS, TCP and TLS to a
 * cold origin before a single image byte moved — roughly 100–300ms when cold
 * and nothing at all when warm, which is exactly the "sometimes fast,
 * sometimes slow" shape. `preconnect` moves that handshake to the start of the
 * page instead of the middle.
 *
 * `preload` is for the one image that is the largest thing on screen — a
 * show's or episode's cover. It is what the page is judged on, and it is worth
 * starting before the rest of the document is parsed.
 *
 * `ReactDOM.preconnect`/`preload` rather than a literal `<link>`: it is what
 * this version of Next documents (see generate-metadata.md, "Resource hints"),
 * it deduplicates for us, and it emits the tags into `<head>` during the
 * server render rather than waiting for hydration.
 *
 * Renders nothing.
 */
export function CoverHints({
  from,
  preload,
}: {
  /** Cover URLs about to be rendered; their distinct origins get a preconnect. */
  from?: (string | null | undefined)[];
  /** The one image worth starting immediately, already sized by `artworkAt`. */
  preload?: string | null;
}) {
  const origins = new Set<string>();
  for (const url of from ?? []) {
    const origin = artworkOrigin(url);
    // Two at most. Each preconnect is a handshake held open, so hinting at
    // every host in a mixed grid would cost more than the waiting it saves.
    if (origin && origins.size < 2) origins.add(origin);
  }

  for (const origin of origins) ReactDOM.preconnect(origin);
  if (preload) ReactDOM.preload(preload, { as: "image", fetchPriority: "high" });

  return null;
}
