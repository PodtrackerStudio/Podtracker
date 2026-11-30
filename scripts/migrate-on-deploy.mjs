/**
 * Applies pending database migrations, but only on a real production deploy.
 *
 * **Why this exists.** The code and the database are two halves of one change
 * that used to travel separately: a push deploys itself within a minute, while
 * a migration waited for somebody to run a command. Anything in between — code
 * live, column missing — is a broken site. On 2026-11-29 the `List.slug`
 * column shipped that way and took the list pages down. The commit message
 * said to migrate first. Vercel does not read commit messages.
 *
 * Running inside `build` closes the gap: the schema is updated before the code
 * that needs it is built, in the same step, and **a failed migration fails the
 * build**, so the code that would have errored never goes live at all.
 *
 * **Why a script rather than `prisma migrate deploy && next build`.** Vercel
 * builds preview deployments too, from any branch, and they share this
 * project's single database. The plain version would let a half-finished
 * branch reshape production. This one only migrates when `VERCEL_ENV` says
 * `production`:
 *
 * - **Not on Vercel at all** (no `VERCEL_ENV`): skip. `npm run build` on a
 *   laptop behaves exactly as it did before, and does not quietly reshape
 *   whatever database `.env` happens to point at — which, on at least one
 *   machine here, is still Neon.
 * - **Preview or development:** skip. A preview whose branch adds a column
 *   will fail on the pages that need it, which is correct — far better than a
 *   feature branch migrating the live database.
 * - **Production:** apply, and fail the build if it does not work.
 *
 * Same reasoning as `/api/visit`, which also refuses to act outside
 * production, and for the same reason: local and preview runs share the real
 * database.
 */
import { spawnSync } from "node:child_process";

const env = process.env.VERCEL_ENV;

if (!env) {
  console.log("[migrate] Not a Vercel build — skipping migrations.");
  process.exit(0);
}

if (env !== "production") {
  console.log(`[migrate] VERCEL_ENV is "${env}", not production — skipping migrations.`);
  console.log("[migrate] A preview that needs a new column will fail on those pages. That is");
  console.log("[migrate] deliberate: a branch must not reshape the live database.");
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error("[migrate] DATABASE_URL is not set on this production build.");
  console.error("[migrate] Refusing to continue: building against an unknown database is how");
  console.error("[migrate] the wrong one gets migrated.");
  process.exit(1);
}

console.log("[migrate] Production deploy — applying any pending migrations.");

const result = spawnSync(
  "npx",
  ["prisma", "migrate", "deploy", "--schema=./prisma/schema.prisma"],
  { stdio: "inherit", env: process.env },
);

if (result.error) {
  console.error(`[migrate] Could not run Prisma: ${result.error.message}`);
  process.exit(1);
}

if (result.status !== 0) {
  console.error("");
  console.error("[migrate] A migration failed, so the build stops here.");
  console.error("[migrate] This is the safe outcome: the code that needed it is not deployed,");
  console.error("[migrate] and the site keeps serving the previous version.");
  process.exit(result.status ?? 1);
}

console.log("[migrate] Database is up to date.");
