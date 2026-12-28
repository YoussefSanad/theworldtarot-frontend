import type { Metadata } from "next";

import { OneCardPage } from "@/components/one-card/OneCardPage";
import { yourReadingCopy } from "@/content/your-reading";
import { buildMetadata } from "@/lib/seo";

/**
 * `/your-reading/`: the private page a One Card buyer reaches through their
 * **reading link**, `/your-reading/#<token>`, after paying and on every visit
 * after that. The backend builds the link from this path
 * (`FRONTEND_READING_LINK_PATH`, default `/your-reading/`), so moving the
 * route means telling the backend; `trailingSlash` makes the export this exact
 * address.
 *
 * **Static.** The token is in the fragment, which no server ever receives, so
 * there is nothing to render per reading here: the export is the night sky,
 * and `OneCardPage` reads the fragment in the browser.
 *
 * **Not indexed, and not in the sitemap.** Every real address of this page is
 * somebody's private reading, and the bare one is a page that can only say it
 * found nothing. `PRIVATE_ROUTES` in `lib/routes.ts` disallows it in
 * `robots.txt` as well.
 *
 * **The site's own header and nothing more.** It carries no checkout and no
 * price, so the "quiet header" the plan asks for is the one every page has.
 *
 * **`Referrer-Policy: strict-origin-when-cross-origin`** is set for this path
 * in `public/_headers`, which Cloudflare's static assets apply. `no-referrer`
 * would break every film here, because the video CDN refuses a request with no
 * `Referer`; the token is in the fragment, which no policy ever sends.
 */
export const metadata: Metadata = buildMetadata({
  path: "/your-reading/",
  title: yourReadingCopy.pageTitle,
  index: false,
});

export default function YourReadingPage() {
  return <OneCardPage />;
}
