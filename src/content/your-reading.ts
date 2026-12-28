/**
 * The words on `/your-reading/`, the private page a One Card buyer reaches
 * through their **reading link**.
 *
 * The sentences for the unknown, by-hand and offline screens are the plan's
 * (section 5 on backend #139, repeated in `API_CONTRACT.md`), which says they
 * are ours to change, as all copy is. The question, card and reading lines are
 * placeholders' copy: FE #206, #209 and #210 replace those screens and may
 * replace these words with them. Jennifer approves the page's voice.
 *
 * **By hand is never worded as an error.** Jennifer finishing a reading
 * herself is how three of the four readings are always written, and the buyer
 * is told nothing failed.
 */

import { pickCopy } from "../lib/copy.ts";
import { currentLocale } from "../lib/locale.ts";
import en from "./locales/en/your-reading.json" with { type: "json" };
import es from "./locales/es/your-reading.json" with { type: "json" };

const copy = pickCopy(en, { es }, currentLocale());

export const yourReadingCopy = {
  ...copy,
  /** The unknown screen's way out. An address, so it stays here and not in the JSON. */
  contactHref: "/contact/",
};

/**
 * "Drawn {date}", the date written the way the site writes dates: against the
 * site's locale rather than the browser's, for the reason `redeemedOn` in
 * `lib/gifts.ts` gives. `null` for no date or one that will not parse, so the
 * caller draws no line rather than "Invalid Date".
 */
export function drawnOn(iso: string | null): string | null {
  if (iso === null) return null;

  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return null;

  const date = new Intl.DateTimeFormat(currentLocale(), { dateStyle: "long" }).format(when);

  return copy.card.drawn.replace("{date}", date);
}
