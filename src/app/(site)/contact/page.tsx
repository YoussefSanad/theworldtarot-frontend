import type { Metadata } from "next";

import { ContactPage } from "@/components/info/ContactPage";
import { PageAtmosphere } from "@/components/layout/PageAtmosphere";
import { contactMetaEn } from "@/content/contact";
import { buildMetadata } from "@/lib/seo";

/**
 * `/contact/`. A message form posting to the requested `POST /api/v1/contact`,
 * beside the social accounts. See `components/info/ContactPage.tsx`, and
 * `docs/plans/contact-endpoint-request.md` for the endpoint it waits on.
 *
 * No `relative` on the wrapper, for the reason `login/page.tsx` gives.
 */
export const metadata: Metadata = buildMetadata({
  path: "/contact/",
  title: contactMetaEn.title,
  description: contactMetaEn.description,
});

export default function ContactRoute() {
  return (
    <div data-page="contact" data-masthead="ink">
      <PageAtmosphere variant="card-reference" />
      <ContactPage />
    </div>
  );
}
