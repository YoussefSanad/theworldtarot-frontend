/**
 * The legal pages' words: `/privacy/` and `/terms/`. There is no refund page:
 * the client has none, and "no refunds" is stated in the Terms and the FAQ.
 *
 * **Placeholder wording, and the pages know it.** We do not write legal terms.
 * What is here was drafted on 2 December 2026 from what the site actually does
 * (Stripe for payment, Mailchimp for the list, a sign-in cookie, a stored
 * language and currency, PDF delivery, no refunds, per `API_CONTRACT.md`),
 * so it is accurate as far as it goes. It is not reviewed and has no legal
 * entity, address or jurisdiction in it. The client supplies the real wording.
 *
 * **`draft` is the one switch.** While true, the page carries `index: false`
 * and stays out of `PUBLIC_ROUTES` (and so out of the sitemap). Nothing on the
 * page itself says draft (removed at the user's request, 5 December 2026).
 * When the client's wording lands, set it false and add the route to
 * `PUBLIC_ROUTES` in `lib/routes.ts`.
 * `info-pages.test.ts` fails if a page that is no longer draft is missing there.
 */

import { pickCopy } from "../lib/copy.ts";
import { currentLocale } from "../lib/locale.ts";
import en from "./locales/en/legal.json" with { type: "json" };
import es from "./locales/es/legal.json" with { type: "json" };

const copy = pickCopy(en, { es }, currentLocale());

export type LegalSlug = keyof (typeof en)["pages"];
/** A section with its anchor id. In the JSON the id is the key, as FAQ items are; see `content/faq.ts`. */
export type LegalSection = { id: string; heading: string; body: readonly string[] };

/** Structure, not copy: addresses and the draft switch never go to a translator. */
export const LEGAL_PAGES: Record<LegalSlug, { path: string; draft: boolean }> = {
  privacy: { path: "/privacy/", draft: true },
  terms: { path: "/terms/", draft: true },
};

/** The strings every legal page shares: the contents label and the closing line. */
export const legalChrome = {
  contentsLabel: copy.contentsLabel,
  questionsLead: copy.questionsLead,
  questionsLink: copy.questionsLink,
};

export const legalContactHref = "/contact/";

/** One page's words and structure together, which is all `LegalPage` needs. */
export function legalPage(slug: LegalSlug) {
  const page = copy.pages[slug];
  const sections: LegalSection[] = Object.entries(page.sections).map(([id, section]) => ({ id, ...section }));

  return { slug, ...LEGAL_PAGES[slug], ...page, sections };
}

/** The English page, for `<title>` and the description, which are written into the English export. */
export function legalPageEn(slug: LegalSlug) {
  return en.pages[slug];
}
