/**
 * Is IndexNow actually working? — `npm run check:indexnow`
 *
 * **Why this exists.** Submitting is deliberately silent: `submitToIndexNow`
 * swallows every error, because a crawl hint is not worth failing a write
 * over. The cost of that choice is that a broken setup looks exactly like a
 * working one — no error, no log, nothing on the site to look at. This is the
 * only way to find out.
 *
 * Three things can be wrong, and they fail in the same invisible way:
 *
 * 1. The key in `src/lib/indexNow.ts` and the filename in `public/` drift
 *    apart. Then every submission is rejected for a key that does not resolve.
 * 2. The key file is not actually served — deleted, renamed, or blocked by
 *    `robots.txt`.
 * 3. The endpoint rejects the payload: wrong host, URLs that do not match it.
 *
 * Checks 1 is local. Checks 2 and 3 need the real site, so they run only with
 * a host to test against:
 *
 *     npm run check:indexnow                       # the local check only
 *     npm run check:indexnow https://www.podtracker.studio
 *
 * **It submits the homepage** when given a host. That is a real submission to
 * a real search engine, which is harmless — the homepage is already indexed
 * and resubmitting a URL you own is what the protocol is for — but it is not a
 * dry run, so it only happens when a host is passed explicitly.
 */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const ENDPOINT = "https://api.indexnow.org/indexnow";

/** What each IndexNow status actually means, in words worth reading. */
const MEANING = {
  200: "accepted — the key validated and the URL is queued",
  202: "accepted, key still being validated — normal on a first submission",
  400: "the request body was malformed",
  403: "the key did not validate: the file is missing, unreadable, or does not match",
  422: "the URLs do not belong to the host that submitted them",
  429: "too many submissions — slow down",
};

let failed = false;

function ok(line) {
  console.log(`  ok    ${line}`);
}

function bad(line, fix) {
  failed = true;
  console.log(`  FAIL  ${line}`);
  if (fix) console.log(`        → ${fix}`);
}

/** The key as the app will send it, read out of the source rather than imported. */
async function keyFromSource() {
  const source = await readFile(path.join(ROOT, "src/lib/indexNow.ts"), "utf8");
  const match = source.match(/INDEXNOW_KEY\s*=\s*"([^"]+)"/);
  return match?.[1] ?? null;
}

async function main() {
  const origin = process.argv[2]?.replace(/\/+$/, "");

  console.log("\nIndexNow\n");

  const key = await keyFromSource();
  if (!key) {
    bad("could not find INDEXNOW_KEY in src/lib/indexNow.ts", "has the constant been renamed?");
    process.exit(1);
  }
  ok(`key in source: ${key}`);

  // The protocol wants 8–128 hex characters. A key outside that is rejected
  // before the file is even fetched.
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    bad("the key is not 8-128 characters of a-z, A-Z, 0-9 or -", "mint a new one with crypto.randomBytes(16).toString('hex')");
  }

  const publicFiles = await readdir(path.join(ROOT, "public"));
  const expected = `${key}.txt`;
  if (!publicFiles.includes(expected)) {
    const strays = publicFiles.filter((f) => /^[a-f0-9]{16,}\.txt$/.test(f));
    bad(
      `public/${expected} does not exist`,
      strays.length
        ? `found ${strays.join(", ")} instead — the constant and the filename have drifted apart`
        : `create it: the file must contain exactly the key and nothing else`,
    );
  } else {
    const contents = await readFile(path.join(ROOT, "public", expected), "utf8");
    if (contents.trim() === key) {
      ok(`public/${expected} matches`);
    } else {
      bad(`public/${expected} does not contain the key`, "its only contents must be the key itself");
    }
  }

  if (!origin) {
    console.log("\n  No host given, so the live checks were skipped.");
    console.log("  npm run check:indexnow https://www.podtracker.studio\n");
    process.exit(failed ? 1 : 0);
  }

  // The engine fetches this file and compares it to the key in the payload.
  // If this 404s nothing else can work.
  console.log("");
  const keyUrl = `${origin}/${key}.txt`;
  try {
    const res = await fetch(keyUrl, { signal: AbortSignal.timeout(10_000) });
    const body = (await res.text()).trim();
    if (!res.ok) {
      bad(`${keyUrl} returned ${res.status}`, "the file is not being served — is it committed and deployed?");
    } else if (body !== key) {
      bad(`${keyUrl} served something else`, `expected the key, got ${JSON.stringify(body.slice(0, 40))}`);
    } else {
      ok(`${keyUrl} serves the key`);
    }
  } catch (error) {
    bad(`could not fetch ${keyUrl}`, String(error instanceof Error ? error.message : error));
  }

  // And the real thing: submit the homepage and report what came back.
  let host;
  try {
    host = new URL(origin).hostname;
  } catch {
    bad(`${origin} is not a URL`, "pass it with the scheme: https://www.podtracker.studio");
    process.exit(1);
  }

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: keyUrl, urlList: [`${origin}/`] }),
      signal: AbortSignal.timeout(10_000),
    });
    const meaning = MEANING[res.status] ?? "unrecognised status";
    if (res.ok) ok(`submitted ${origin}/ → ${res.status}: ${meaning}`);
    else bad(`submitted ${origin}/ → ${res.status}: ${meaning}`);
  } catch (error) {
    bad("could not reach api.indexnow.org", String(error instanceof Error ? error.message : error));
  }

  console.log(failed ? "\nSomething is wrong — see above.\n" : "\nIndexNow is set up correctly.\n");
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
