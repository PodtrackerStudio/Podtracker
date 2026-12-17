import { ImageResponse } from "next/og";
import { CARD, COLORS, serif } from "@/lib/og/card";

/**
 * The picture a platform draws when somebody pastes `podtracker.studio`.
 *
 * Until now there was none: the root metadata set an Open Graph title and
 * description and no image, so the homepage previewed as a bare link. Show and
 * episode pages already had one (their cover art), which is why this was easy
 * to miss — the two pages most likely to be pasted into a YouTube description
 * were the two without.
 *
 * **At the app root, so it is the site's default.** Every page that does not
 * supply its own image now gets this card instead of `icon.png` — explore,
 * reviews, top-rated pages, profiles. Pages that *do* set `openGraph.images`
 * in `generateMetadata` — show, episode, person — keep their own artwork,
 * which was tested rather than assumed.
 */
export const alt = "Podtracker — track, rate and review the podcasts you listen to";
export const size = CARD;
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          background: COLORS.bg,
          fontFamily: "PT Serif Caption",
          padding: "0 90px",
        }}
      >
        <div style={{ display: "flex", fontSize: 92, color: COLORS.text, letterSpacing: -2 }}>
          Podtracker
        </div>

        <div
          style={{
            display: "flex",
            fontSize: 40,
            color: COLORS.muted,
            marginTop: 20,
            maxWidth: 900,
            lineHeight: 1.35,
          }}
        >
          Track the podcasts you listen to, rate episodes, and find out which ones are worth your
          time.
        </div>

        {/* The five rating tiers, in order. The most recognisable thing the
            site has, and the only part of it that reads at thumbnail size. */}
        <div style={{ display: "flex", marginTop: 56 }}>
          {COLORS.tiers.map((color) => (
            <div
              key={color}
              style={{ width: 128, height: 14, borderRadius: 999, background: color, marginRight: 16 }}
            />
          ))}
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "PT Serif Caption", data: await serif(), style: "normal", weight: 400 }] },
  );
}
