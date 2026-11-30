import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { PlusIcon } from "@/components/icons";
import { db } from "@/lib/db";
import { listPath } from "@/lib/listSlug";
import { getCurrentUser } from "@/lib/auth";
import { ProfileSubHeader } from "../ProfileSubHeader";
import styles from "../profileSub.module.css";
import { usernameFromParam, usernameToPath } from "@/lib/routeParams";
import { avatarSrc } from "@/lib/avatar";
import { PUBLIC_PROFILE_SELECT } from "@/lib/profileUser";
import { artworkAt } from "@/lib/artwork";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username: usernameParam } = await params;
  // Decoded, because Next hands this over still percent-escaped — see lib/routeParams.ts.
  const username = usernameFromParam(usernameParam);
  return {
    title: `${username}'s lists`,
    description: `Podcast lists made by ${username} on Podtracker.`,
    alternates: { canonical: `/user/${usernameToPath(username)}/lists` },
  };
}

export default async function ListsPage({ params }: { params: Promise<{ username: string }> }) {
  const { username: usernameParam } = await params;
  // Decoded, because Next hands this over still percent-escaped — see lib/routeParams.ts.
  const username = usernameFromParam(usernameParam);
  const [profileUser, viewer] = await Promise.all([
    db.user.findUnique({ where: { username }, select: PUBLIC_PROFILE_SELECT }),
    getCurrentUser(),
  ]);

  if (!profileUser) {
    return (
      <>
        <SiteNav active="profile" />
        <main className={styles.main}>
          <p style={{ textAlign: "center", padding: "80px 0", color: "var(--text-muted)" }}>No user found with username &ldquo;{username}&rdquo;.</p>
        </main>
        <SiteFooter />
      </>
    );
  }

  const isOwnProfile = viewer?.id === profileUser.id;

  // isWatchlist excluded: Next listening is stored as a List and would
  // otherwise show up here as a list the user made.
  const lists = await db.list.findMany({
    where: { userId: profileUser.id, isWatchlist: false },
    include: { items: { include: { podcast: true, episode: { include: { podcast: true } } }, take: 3 }, _count: { select: { items: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <SiteNav active="profile" />
      <main className={styles.main}>
        <ProfileSubHeader username={username} avatarUrl={avatarSrc(profileUser.id)} active="lists" isOwnProfile={isOwnProfile} />

        {lists.length === 0 ? (
          <div className={styles.emptyWrap}>
            <p className={styles.emptyText}>No lists yet...</p>
            {isOwnProfile && (
              <Link href="/list/create" className={styles.emptyAction}>
                Create list
                <PlusIcon size={26} />
              </Link>
            )}
          </div>
        ) : (
          <>
            <div>
              {lists.map((list) => (
                <Link className={styles.listRow} href={listPath(list)} key={list.id}>
                  <div className={styles.listRowGallery}>
                    {list.items.map((item) => {
                      const cover = item.podcast?.coverUrl ?? item.episode?.coverUrl ?? item.episode?.podcast?.coverUrl ?? "/placeholder-cover.svg";
                      return (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img loading="lazy" decoding="async" className={styles.listRowGalleryImg} src={artworkAt(cover, 80)} alt="" key={item.id} />
                      );
                    })}
                  </div>
                  <div>
                    <div className={styles.listRowTitle}>{list.title}</div>
                    <div className={styles.listRowCount}>
                      {list._count.items} {list._count.items === 1 ? "podcast" : "podcasts"}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            {isOwnProfile && (
              <div className={styles.addRow} style={{ marginTop: 24 }}>
                <Link href="/list/create" className={styles.emptyAction}>
                  Create list
                  <PlusIcon size={26} />
                </Link>
              </div>
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
