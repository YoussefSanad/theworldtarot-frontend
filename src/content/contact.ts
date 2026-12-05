/**
 * The Contact page's words: `/contact/`.
 *
 * **The form posts to `POST /api/v1/contact`, which the backend has not built
 * yet.** The shape it is built against is `docs/plans/contact-endpoint-request.md`.
 * Until the endpoint answers, a deployed build lands in `errors.unknown`, which
 * says so honestly, keeps what was typed, and points at the social accounts.
 *
 * **"Keep me in touch" is the footer's endpoint**, `POST /api/v1/newsletter`,
 * called only when that box is ticked, and only after the message has gone.
 * `keepInTouchDetail` is the footer's consent sentence word for word, because
 * it is the same agreement being asked for.
 *
 * **`sent` speaks about the message and nothing else.** It promises no reply
 * time, and it never mentions the list: the newsletter contract forbids
 * wording a confirmation as membership, and a list signup that failed after a
 * message succeeded is not something this page reports.
 */

import { pickCopy } from "../lib/copy.ts";
import { currentLocale } from "../lib/locale.ts";
import en from "./locales/en/contact.json" with { type: "json" };
import es from "./locales/es/contact.json" with { type: "json" };

const copy = pickCopy(en, { es }, currentLocale());

export const contactCopy = copy;

/** The English title and description, written into the English export's `<head>`. */
export const contactMetaEn = { title: en.title, description: en.metaDescription };

/**
 * The limits proposed to the backend, mirrored on the fields so nothing can be
 * typed that the endpoint would refuse with a 422 nobody can see the cause of.
 * `name` matches `/newsletter`'s 40 and `email` is RFC 5321's 254, as there.
 */
export const CONTACT_LIMITS = {
  name: 40,
  email: 254,
  subject: 120,
  messageMin: 10,
  messageMax: 5000,
} as const;

/** The FAQ link in the aside. */
export const contactFaqHref = "/faq/";

/**
 * Substitutes `{name}` placeholders. An unknown key stays visible rather than
 * blanked, for the reason `fill` in `content/redeem.ts` gives.
 */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
}
