import type { Metadata } from "next";

import { FaqPage } from "@/components/info/FaqPage";
import { PageAtmosphere } from "@/components/layout/PageAtmosphere";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqCopy, faqStructuredData } from "@/content/faq";
import { buildMetadata } from "@/lib/seo";

/**
 * `/faq/`. The nav and footer pointed here, at a 404, until December 2026.
 *
 * The atmosphere is the sign in page's, the dark sky every page without a
 * client design of its own uses. No `relative` on the wrapper, for the reason
 * `login/page.tsx` gives: the atmosphere must resolve against the layout
 * column, or a band of `body` shows above the footer.
 *
 * `faqCopy` is read here on the server, where the locale is always English,
 * so the title and description in the export's `<head>` are English as search
 * is. The page body translates in the browser.
 */
export const metadata: Metadata = buildMetadata({
  path: "/faq/",
  title: faqCopy.title,
  description: faqCopy.metaDescription,
});

export default function FaqRoute() {
  return (
    <div data-page="faq" data-masthead="ink">
      <PageAtmosphere variant="card-reference" />
      <JsonLd data={faqStructuredData()} />
      <FaqPage />
    </div>
  );
}
