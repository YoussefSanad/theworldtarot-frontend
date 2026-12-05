/**
 * The FAQ page's words: `/faq/`.
 *
 * **There is no client copy for this page.** The answers were drafted on
 * 2 December 2026 from facts the rest of the site and the backend contract
 * already state (delivery times from `reading-pages`, lifetime access, gift
 * codes that never expire, no refunds, Stripe), so none of them promises
 * something the product does not do. They still want the client's eye, and
 * her wording wins wherever she gives it.
 *
 * **Ids are anchors and must stay stable.** `/faq/#gift-expiry` opens that one
 * item, so another page can link to a single answer. The ids are the same in
 * every locale, and `faq.test.ts` holds them unique and mirrored, because an
 * id that differed in Spanish would be a link that works in one language only.
 */

import { pickCopy } from "../lib/copy.ts";
import { currentLocale } from "../lib/locale.ts";
import en from "./locales/en/faq.json" with { type: "json" };
import es from "./locales/es/faq.json" with { type: "json" };

const copy = pickCopy(en, { es }, currentLocale());

export type FaqItem = { id: string; question: string; answer: readonly string[] };
export type FaqGroup = { id: string; heading: string; items: FaqItem[] };

/**
 * The groups and items as ordered lists, each carrying its id.
 *
 * **In the JSON the ids are keys, not values**, the way rosters are keyed by
 * name elsewhere in the catalogue: an id is an address, and a translator who
 * finds one as a string value will eventually translate it. Order is the
 * file's own key order, which `info-pages.test.ts` holds identical in Spanish.
 */
function toGroups(groups: (typeof en)["groups"]): FaqGroup[] {
  return Object.entries(groups).map(([id, group]) => ({
    id,
    heading: group.heading,
    items: Object.entries(group.items).map(([itemId, item]) => ({ id: itemId, ...item })),
  }));
}

export const faqCopy = { ...copy, groups: toGroups(copy.groups) };

/** Where the closing line sends somebody whose question is not here. */
export const faqContactHref = "/contact/";

/**
 * The English questions and answers, flattened, for the page's `FAQPage`
 * structured data. English because the export is English: search is
 * English-only by decision, and Spanish is a stored preference rather than an
 * address a crawler can visit.
 */
export function faqStructuredData() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: toGroups(en.groups).flatMap((group) =>
      group.items.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer.join(" ") },
      })),
    ),
  };
}
