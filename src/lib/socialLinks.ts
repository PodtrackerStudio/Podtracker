/**
 * Podtracker's own accounts, in the order Sasha listed them.
 *
 * **One list, two readers.** The footer links these, and the site-wide
 * `Organization` in `layout.tsx` declares them as `sameAs` — which is how a
 * search engine is told that podtracker.studio and these profiles are one
 * entity rather than five unrelated pages that happen to share a name. That
 * matters here more than usual: "podtracker" is already taken by a 2011
 * SourceForge project, an iPhone app, and (near enough) Podtrac, an
 * established analytics company. An entity with confirmed profiles has
 * something to attach a brand name to; a bare domain does not.
 *
 * **Keep it to accounts that are really ours and really reachable.** A
 * `sameAs` pointing somewhere we do not control is a false claim about
 * identity, and it is worse than claiming nothing. That is also why the list
 * lives here rather than being written out twice: a profile removed from the
 * footer must stop being claimed in the schema at the same moment.
 *
 * Imports nothing, so both a server component and the schema can read it.
 */
export const SOCIAL_LINKS: { name: string; href: string }[] = [
  { name: "Facebook", href: "https://www.facebook.com/profile.php?id=61593536326155" },
  { name: "X", href: "https://x.com/PodTracker_13" },
  { name: "Instagram", href: "https://www.instagram.com/podtracker_13/" },
  { name: "TikTok", href: "https://www.tiktok.com/@podtracker_13" },
];
