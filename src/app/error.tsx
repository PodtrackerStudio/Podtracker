"use client";

import Link from "next/link";
import { useEffect } from "react";
import styles from "./status.module.css";

/**
 * What a visitor sees when a page throws.
 *
 * **Before this existed, they saw Next's bare "Application error: a
 * server-side exception has occurred" and a digest string.** That is what
 * "this page doesn't load" looked like on an episode whose feed could not be
 * reached — no nav, no explanation, no way back, and nothing saying it was
 * worth trying again.
 *
 * **Trying again is the point.** Most of what throws here is transient, so
 * `reset()` re-renders the route and the same URL often works on the second
 * press. Sending someone to a dead end for a blip is the failure this page
 * exists to stop.
 *
 * **It names a possibility, never a cause.** It used to state that Apple or a
 * show's feed had not answered in time — true on a podcast page and nowhere
 * else. On 2026-11-30 a `List.slug` column missing from production took down
 * `/user/<name>/lists`, a page that makes no outside request at all, and this
 * screen confidently blamed Apple. An error message naming the wrong cause is
 * worse than one naming none: it sends its reader to look in the wrong place.
 *
 * **A per-segment `error.tsx` cannot fix that here**, which is worth knowing
 * before trying. A signed-out visitor gets `/cached/[...path]` (see
 * `src/proxy.ts`), so the nearest boundary to a failing podcast page is this
 * one, not anything under `app/podcast/`. Scoping the wording by segment would
 * have shown two different messages for one failure depending on whether the
 * reader happened to be signed in.
 *
 * The wording stays specific and unalarming. An earlier attempt at a failure
 * message on this site said "Sorry something went wrong.. we are working to
 * fix it" on a signup that had worked perfectly, and had to be reverted. This
 * one renders only when something genuinely threw, and says what probably
 * happened rather than apologising in the abstract.
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Client-side throws never reach the server log otherwise, so the first
    // anyone would know is a user mentioning it.
    console.error("[error-boundary]", error);
  }, [error]);

  return (
    <div className={styles.wrap}>
      <h1 className={styles.title}>This page didn&apos;t load</h1>
      <p className={styles.body}>
        Something this page needed didn&apos;t come back. That is often a podcast feed being
        slow, and sometimes a fault at our end — either way it is worth a second press, and
        the reference below tells us what failed.
      </p>
      <div className={styles.actions}>
        <button className={styles.btn} onClick={reset}>
          Try again
        </button>
        <Link href="/explore" className={`${styles.btn} ${styles.btnQuiet}`}>
          Go to Explore
        </Link>
      </div>
      {error.digest && <p className={styles.digest}>Reference: {error.digest}</p>}
    </div>
  );
}
