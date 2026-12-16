import Link from "next/link";
import type { RatingTierKey } from "@/lib/ratingTier";
import { HAS_COMMUNITY_DATA } from "@/lib/community";
import { artworkSrcSet } from "@/lib/artwork";

type Rating = { score: number; tier: RatingTierKey; tierLabel: string };

export function MediaThumbCard({
  href,
  cover,
  title,
  subtitle,
  rating,
  size = 100,
}: {
  href: string;
  cover: string;
  title: string;
  subtitle?: string;
  rating?: Rating;
  /**
   * How wide the thumbnail actually renders, in CSS pixels.
   *
   * **It has to be passed, because the image cannot work it out.**
   * `.media-thumb-cover` is `width: 100%`, so the size is whatever the caller's
   * grid gives it — 100px in a dense row, 200px on `/explore/trending-episodes`.
   * This was hardcoded at 100, which asks the CDN for a 200px file; in a 200px
   * card on any screen past 1x that is a visibly soft image, which is what
   * Sasha reported on 2026-12-16.
   *
   * It feeds `sizes`, which the browser trusts rather than measuring, so a
   * wrong number here is a wrong choice there. Give the width at the layout's
   * widest, not its narrowest.
   */
  size?: number;
}) {
  return (
    <Link className="media-thumb" href={href}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" decoding="async" className="media-thumb-cover" {...artworkSrcSet(cover, size)} alt={title} />
      <div className="media-thumb-popup">
        <div className="media-thumb-title">{title}</div>
        {subtitle && <div className="media-thumb-subtitle">{subtitle}</div>}
        {/* Gated here rather than at each call site so every hover popup on the
            site is covered at once. Callers may keep passing `rating`; it simply
            doesn't render until there are real ratings to average. */}
        {HAS_COMMUNITY_DATA && rating && (
          <div className="media-thumb-rating">
            <span className="media-thumb-score">{rating.score.toFixed(1)}</span>
            <span className={`media-thumb-tier media-thumb-tier-${rating.tier}`}>{rating.tierLabel}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
