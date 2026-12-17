import type { Metadata } from "next";
import { preload } from "react-dom";
import { JsonLd } from "@/components/JsonLd";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { staticSiteOrigin } from "@/lib/siteUrl";
import { SOCIAL_LINKS } from "@/lib/socialLinks";
import "./fonts.css";
import "./globals.css";

// Fonts are self-hosted from /fonts (public/fonts) and declared in fonts.css,
// which also sets --font-display, --font-body, --font-rating and the theme
// font variables. Nothing is fetched from Google, at build time or after.
//
// Preloaded: the latin files of the two fonts on every page — PT Serif Caption
// (nav, headlines) and Roboto (body, reviews). Nothing else is: Londrina Solid
// is only on rating labels, and preloaded its files competed with the page's
// main image on slow connections; the personal-theme fonts are only fetched
// by people who pick that theme. A browser downloads those when text on the
// page needs them. If a preloaded file is ever replaced, its hashed name
// changes and this list must change with it.
const FONT_PRELOADS = [
  "/fonts/pt-serif-caption/pt-serif-caption-latin-400.c3a9a431.woff2",
  "/fonts/roboto/roboto-latin-400-500-700.0a44e0bb.woff2",
];

const SITE_DESCRIPTION =
  "Track the podcasts you listen to, rate episodes, write reviews, and find out which episodes of a show are worth your time.";

export const metadata: Metadata = {
  // Everything below that looks like a path — Open Graph images, canonical
  // urls, the sitemap's entries — is resolved against this. Without it Next
  // emits relative urls, which crawlers and link-preview scrapers ignore, so
  // the tags are present and do nothing.
  metadataBase: new URL(staticSiteOrigin()),

  title: {
    default: "Podtracker — track, rate and review the podcasts you listen to",
    // Page titles become "About Podtracker · Podtracker". The brand belongs in
    // every title because that is the search anyone types to find this site by
    // name, and it is the one search it can realistically win.
    template: "%s · Podtracker",
  },
  description: SITE_DESCRIPTION,
  applicationName: "Podtracker",

  alternates: { canonical: "/" },

  // What Google is allowed to do with the pages it finds. Explicit because the
  // default varies by crawler, and `max-image-preview: large` is what gets show
  // artwork into a result rather than a thumbnail or nothing.
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },

  // The card people see when the site is pasted into iMessage, Discord, Slack
  // or a tweet. Without these a shared link renders as a bare url.
  openGraph: {
    type: "website",
    siteName: "Podtracker",
    title: "Podtracker — track, rate and review the podcasts you listen to",
    description: SITE_DESCRIPTION,
    url: "/",
    // **No `images` here on purpose.** This used to pin `icon.png`, a 561px
    // square, to every page — and being on the root layout it was inherited
    // everywhere and beat the generated cards. `opengraph-image.tsx` beside
    // this file supplies a real 1200x630 card now, and a page that wants its
    // own still overrides it from `generateMetadata`.
  },
  twitter: {
    // `summary_large_image` now that the default image really is 1200x630. It
    // was `summary` because the only image was a square icon, which the large
    // card stretches badly. Show and episode pages, whose artwork is still
    // square, set `summary` back for themselves.
    card: "summary_large_image",
    title: "Podtracker",
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // React's preload() rather than <link> tags in <head>: React dedupes these,
  // whereas hand-written tags were emitted twice on some pages.
  for (const href of FONT_PRELOADS) preload(href, { as: "font", type: "font/woff2", crossOrigin: "" });

  const origin = staticSiteOrigin();

  // Site-wide structured data, on every page because that is where crawlers
  // expect it and because either node may be the one a given crawl reads.
  //
  // `WebSite` + `SearchAction` is what makes Google offer a search box inside
  // the result for a brand query — someone searching "podtracker" can then
  // search this site without leaving the results page. It only appears for
  // sites Google considers the authoritative match for the name, which is
  // exactly the query this site can win.
  //
  // `Organization` ties the name, logo and domain together so the three are
  // understood as one entity rather than three unrelated strings.
  const siteSchema = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      name: "Podtracker",
      alternateName: "Podtracker Studio",
      url: origin,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${origin}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${origin}/search?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${origin}/#organization`,
      name: "Podtracker",
      url: origin,
      logo: `${origin}/icon.png`,
      description: SITE_DESCRIPTION,
      // What ties this domain to our own accounts. Without it there is nothing
      // saying podtracker.studio, the X account and the TikTok are one thing
      // rather than four pages sharing a name — and the name is contested:
      // "podtracker" already belongs to a 2011 SourceForge project and an
      // iPhone app, and reads as Podtrac, an established analytics company.
      // Read from socialLinks.ts, the same list the footer links, so the
      // schema cannot claim a profile the site does not.
      sameAs: SOCIAL_LINKS.map((s) => s.href),
    },
  ];

  return (
    <html lang="en">
      <body>
        <JsonLd data={siteSchema} />
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
