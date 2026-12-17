import { after } from "next/server";
import { staticSiteOrigin } from "./siteUrl";

/**
 * IndexNow — telling search engines a page exists instead of waiting to be
 * found.
 *
 * A sitemap is a standing offer: it says "here is everything", and the engine
 * gets to it when it gets to it. IndexNow is a push — one POST naming the URLs
 * that just changed, which participating engines treat as a crawl hint. Bing,
 * Yandex, Seznam and Naver all read the same endpoint, so one call reaches all
 * of them. **Google does not take part**, so this is in addition to
 * `sitemap.ts`, never instead of it.
 *
 * **The key is not a secret and must not be treated as one.** The protocol
 * proves control of a host by having the submitter publish the key at
 * `/<key>.txt`; the engine fetches that file and compares. So it belongs in
 * the repo, it belongs in `public/`, and it has to stay readable — this is the
 * one "key" on the site that is supposed to be public.
 *
 * The constant here and the filename in `public/` have to agree or every
 * submission is rejected, silently, with nothing on the site to show for it.
 * `indexNow.test.ts` fails if they ever drift.
 */
export const INDEXNOW_KEY = "e73db9a47798bdba05347e8badb9f35b";

/** The shared endpoint. Submitting here reaches every participating engine. */
const ENDPOINT = "https://api.indexnow.org/indexnow";

/**
 * How long a path counts as "already submitted".
 *
 * Building a list is many small writes — twenty-one `POST /api/lists/items`
 * calls for the Joe Rogan list — and every one of them changes the same page.
 * Submitting each would send the same URL twenty-one times in two minutes,
 * which is exactly the behaviour IndexNow's documentation asks submitters not
 * to have. One ping covers the lot.
 *
 * The map is per instance, so a second serverless instance can repeat a URL.
 * That is fine: a handful of duplicates is well within what the protocol
 * tolerates, and the alternative is a database round trip for a crawl hint.
 */
const REPEAT_WINDOW_MS = 10 * 60 * 1000;

const recentlySubmitted = new Map<string, number>();

/** Only ever a path on this site: no scheme, no host, no traversal. */
function isSubmittablePath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.includes("..") &&
    !path.includes("\\")
  );
}

/**
 * The request body, or null if there is nothing worth sending.
 *
 * Split out from the submitting so it can be tested without a request scope
 * or a network call — the URL building is where the mistakes live.
 */
export function indexNowPayload(
  paths: string[],
  origin: string = staticSiteOrigin(),
): { host: string; key: string; keyLocation: string; urlList: string[] } | null {
  let base: URL;
  try {
    base = new URL(origin);
  } catch {
    return null;
  }

  // A localhost origin means `NEXT_PUBLIC_SITE_URL` is unset and we are not
  // running where this makes sense. Submitting it would hand the engine a URL
  // it cannot fetch, which counts against the host that did the submitting.
  if (base.protocol !== "https:" || base.hostname === "localhost") return null;

  const now = Date.now();
  for (const [seen, at] of recentlySubmitted) {
    if (now - at > REPEAT_WINDOW_MS) recentlySubmitted.delete(seen);
  }

  const urlList: string[] = [];
  for (const path of paths) {
    if (!isSubmittablePath(path)) continue;
    const url = `${base.origin}${path}`;
    if (urlList.includes(url)) continue;
    const last = recentlySubmitted.get(url);
    if (last !== undefined && now - last <= REPEAT_WINDOW_MS) continue;
    urlList.push(url);
  }

  if (urlList.length === 0) return null;
  for (const url of urlList) recentlySubmitted.set(url, now);

  return {
    host: base.hostname,
    key: INDEXNOW_KEY,
    keyLocation: `${base.origin}/${INDEXNOW_KEY}.txt`,
    urlList,
  };
}

/**
 * Submit paths to IndexNow once the response has gone out.
 *
 * **Never throws and never blocks.** A crawl hint is not worth failing a write
 * over: if this threw, creating a list would return 502 because Bing was
 * having a bad afternoon. `after` is what keeps it off the response — without
 * it the promise is abandoned when the function returns and the request is
 * killed before it is sent.
 *
 * Call it with every page whose indexable *text* changed. Adding an item to a
 * list counts; a like or a follow does not.
 */
export function submitToIndexNow(paths: string[]): void {
  // Local servers talk to the production database, so without this a dev
  // machine would submit real URLs on every save. INDEXNOW_LOCALLY=1 to test.
  if (process.env.VERCEL_ENV !== "production" && process.env.INDEXNOW_LOCALLY !== "1") return;

  const payload = indexNowPayload(paths);
  if (!payload) return;

  const send = async () => {
    try {
      await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload),
        // Nothing downstream waits on this, but a hung connection would still
        // hold the function open until the platform's timeout.
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Deliberately silent. There is no user-visible consequence and no
      // retry worth making — the sitemap still lists the page.
    }
  };

  try {
    after(send);
  } catch {
    // `after` needs a request scope. Outside one (a script, a test) there is
    // nothing to run after, so just let it go.
    void send();
  }
}
