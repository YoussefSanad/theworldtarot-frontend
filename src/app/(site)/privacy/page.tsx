import type { Metadata } from "next";

import { LegalPage } from "@/components/info/LegalPage";
import { PageAtmosphere } from "@/components/layout/PageAtmosphere";
import { LEGAL_PAGES, legalPageEn } from "@/content/legal";
import { buildMetadata } from "@/lib/seo";

/**
 * `/privacy/`. Placeholder wording until the client supplies hers, and out of
 * the index while `LEGAL_PAGES.privacy.draft` is true. See `content/legal.ts`.
 *
 * No `relative` on the wrapper, for the reason `login/page.tsx` gives.
 */
export const metadata: Metadata = buildMetadata({
  path: LEGAL_PAGES.privacy.path,
  title: legalPageEn("privacy").title,
  description: legalPageEn("privacy").metaDescription,
  index: !LEGAL_PAGES.privacy.draft,
});

export default function PrivacyRoute() {
  return (
    <div data-page="legal" data-masthead="ink">
      <PageAtmosphere variant="card-reference" />
      <LegalPage slug="privacy" />
    </div>
  );
}
