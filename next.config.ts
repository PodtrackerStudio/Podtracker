import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Discord bot draws its analytics image with Geist, read from disk at
  // runtime. A path built from process.cwd() isn't traced automatically, so
  // without this the fonts would be missing from the deployed function.
  outputFileTracingIncludes: {
    "/api/discord": ["./src/lib/discord/fonts/*.ttf"],
    // The share cards read the site's serif from disk at render time. Same
    // reason as the Discord fonts above: a path built from process.cwd() is
    // not traced automatically, so without this the font is missing from the
    // deployed function and every card falls back to a default sans.
    "/opengraph-image": ["./src/lib/og/*.ttf"],
    "/list/[id]/opengraph-image": ["./src/lib/og/*.ttf"],
  },

  // Security headers on every response. Vercel adds HSTS by itself; until
  // 2026-11-06 nothing else was sent.
  //   - Framing is refused, which stops clickjacking. The site never iframes
  //     itself.
  //   - nosniff stops browsers treating a response as a type it wasn't
  //     served as.
  //   - Other sites are told where a visitor came from, but not the full URL.
  //   - Camera, microphone and location are off; nothing uses them.
  // There is no full Content-Security-Policy: Next's inline scripts, Vercel
  // Analytics and Stripe would each need allowing, and one that is wrong
  // breaks pages silently. It is worth doing as its own piece of work.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // Self-hosted web fonts (app/fonts.css). Every filename carries a hash
      // of its contents, so a file at a given URL never changes and browsers
      // can keep it for a year without asking again. Replacing a font means a
      // new filename, never overwriting an old one.
      {
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
