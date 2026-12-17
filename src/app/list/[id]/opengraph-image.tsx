import { ImageResponse } from "next/og";
import { getListForView } from "@/lib/lists";
import { artworkAt } from "@/lib/artwork";
import { CARD, COLORS, serif, covers } from "@/lib/og/card";

/**
 * The picture a platform draws when a list is shared.
 *
 * This is the one that mattered most: a list is the page Sasha actually pastes
 * into a YouTube description or an X post, and it previewed as a bare URL.
 *
 * **Never throws.** A share card is the least important thing a list URL
 * produces, and a crash here would make the link preview as nothing at all —
 * worse than the plain card it falls back to. Both the lookup and the artwork
 * degrade rather than fail.
 */
export const alt = "A list on Podtracker";
export const size = CARD;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const list = await getListForView(id).catch(() => null);

  const title = list && !list.isWatchlist ? list.title : "Podtracker";
  const byline = list && !list.isWatchlist ? `a list by ${list.ownerName}` : "Lists on Podtracker";
  const count = list?.items.length ?? 0;

  // Asked for at the size they are drawn, like everywhere else on the site.
  const art = list
    ? await covers(
        list.items
          .map((item) => item.coverUrl)
          .filter((url): url is string => Boolean(url))
          .map((url) => artworkAt(url, 150)),
      )
    : [];

  // A long title has to shrink or it runs off the card.
  const titleSize = title.length > 46 ? 60 : title.length > 28 ? 74 : 88;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: COLORS.bg,
          fontFamily: "PT Serif Caption",
          padding: "68px 80px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 26, color: COLORS.muted, letterSpacing: 2 }}>
            PODTRACKER
          </div>
          <div
            style={{
              display: "flex",
              fontSize: titleSize,
              color: COLORS.text,
              marginTop: 18,
              lineHeight: 1.12,
              letterSpacing: -1,
            }}
          >
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 32, color: COLORS.muted, marginTop: 18 }}>
            {byline}
            {count > 0 ? ` · ${count} ${count === 1 ? "pick" : "picks"}` : ""}
          </div>
        </div>

        {art.length > 0 ? (
          <div style={{ display: "flex" }}>
            {art.map((src, i) => (
              <img
                key={i}
                src={src}
                alt=""
                width={200}
                height={200}
                style={{ borderRadius: 16, marginRight: 22, objectFit: "cover" }}
              />
            ))}
          </div>
        ) : (
          // No art, or none of it loaded: the tier bar carries the card instead
          // of leaving a hole where the covers would have been.
          <div style={{ display: "flex" }}>
            {COLORS.tiers.map((color) => (
              <div
                key={color}
                style={{ width: 128, height: 14, borderRadius: 999, background: color, marginRight: 16 }}
              />
            ))}
          </div>
        )}
      </div>
    ),
    { ...size, fonts: [{ name: "PT Serif Caption", data: await serif(), style: "normal", weight: 400 }] },
  );
}
