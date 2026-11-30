-- Applying 20261129000000_add_list_slug by hand.
--
-- Run this in the Supabase SQL Editor when `prisma migrate deploy` is not
-- available. It is the migration itself plus the bookkeeping row Prisma
-- writes, so a later `migrate deploy` sees it as already applied instead of
-- trying to run it again.
--
-- IMPORTANT: this must be applied BEFORE the deploy that adds the slug code.
-- The app selects "List"."slug"; without the column, every list page, the
-- sitemap and list creation fail.

-- Readable URLs for lists. The id keeps working forever and `/list/<id>`
-- permanently redirects to the slug, so nothing that was already shared
-- breaks; the slug is simply the address advertised from now on.
--
-- Nullable on purpose: a "Next listening" list (isWatchlist) has no page of
-- its own — its URL redirects to the owner's profile — so it needs no slug.
-- Postgres allows any number of NULLs under a unique index, so those rows do
-- not collide with each other.
ALTER TABLE "List" ADD COLUMN "slug" TEXT;

-- Backfill, mirroring src/lib/listSlug.ts: lowercase, every run of non
-- alphanumerics becomes one hyphen, trimmed, capped at 60 characters, and
-- `create` avoided because /list/create is a real page that would shadow it.
-- Duplicates are numbered -2, -3 … by creation order, exactly as new slugs
-- are, with the oldest list keeping the bare slug.
UPDATE "List" AS l
SET "slug" = CASE WHEN u.rn = 1 THEN u.base ELSE u.base || '-' || u.rn END
FROM (
  SELECT
    id,
    base,
    row_number() OVER (PARTITION BY base ORDER BY "createdAt", id) AS rn
  FROM (
    SELECT
      id,
      "createdAt",
      CASE
        WHEN cleaned IN ('create', 'new', 'edit', 'index') THEN cleaned || '-list'
        WHEN cleaned = '' THEN 'list'
        ELSE cleaned
      END AS base
    FROM (
      SELECT
        id,
        "createdAt",
        trim(BOTH '-' FROM left(
          trim(BOTH '-' FROM regexp_replace(
            -- Accents are folded, not dropped, so "Café" is "cafe" and not
            -- "caf". This mirrors the NFKD normalisation in listSlug.ts;
            -- without it the backfill and newly created lists would disagree
            -- about the same title. `translate` is one-to-one, so the
            -- characters that expand to two letters are replaced first.
            translate(
              replace(replace(replace(lower(title), 'æ', 'ae'), 'œ', 'oe'), 'ß', 'ss'),
              'àáâãäåèéêëìíîïòóôõöøùúûüñçýÿšžđ',
              'aaaaaaeeeeiiiioooooouuuuncyyszd'
            ),
            '[^a-z0-9]+', '-', 'g'
          )),
          60
        )) AS cleaned
      FROM "List"
      WHERE "isWatchlist" = false
    ) AS stripped
  ) AS based
) AS u
WHERE l.id = u.id;

CREATE UNIQUE INDEX "List_slug_key" ON "List"("slug");

-- Prisma's record that this migration ran.
INSERT INTO "_prisma_migrations" (
  id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count
) VALUES (
  gen_random_uuid()::text,
  'd4ac34bffc71f3b0fe45d5013a70c5ebd7eb9a37ad72a053e4456d0d81ce2ebe',
  now(),
  '20261129000000_add_list_slug',
  NULL,
  NULL,
  now(),
  1
) ON CONFLICT DO NOTHING;
