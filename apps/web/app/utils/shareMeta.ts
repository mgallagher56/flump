import { APP_NAME, SITE_TAGLINE } from "@flump/copy/brand";

/** The share image in public/ (drawn by `bun run generate:site-images` in apps/e2e). */
export const SHARE_IMAGE = { path: "/share-image.png", width: 1200, height: 630 } as const;

const SHARE_IMAGE_ALT = SITE_TAGLINE;

type ShareTag = { property: string; content: string } | { name: string; content: string };

/**
 * The tags a link preview reads, the same on every page (invite and household links are shared by
 * hand). No og:title: previews then use the page's own title. `imageUrl` must be absolute.
 */
export function shareMetaTags(imageUrl: string): Array<ShareTag> {
  return [
    { property: "og:site_name", content: APP_NAME },
    { property: "og:type", content: "website" },
    { property: "og:locale", content: "en_GB" },
    { property: "og:image", content: imageUrl },
    { property: "og:image:width", content: String(SHARE_IMAGE.width) },
    { property: "og:image:height", content: String(SHARE_IMAGE.height) },
    { property: "og:image:alt", content: SHARE_IMAGE_ALT },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: imageUrl },
    { name: "twitter:image:alt", content: SHARE_IMAGE_ALT },
  ];
}
