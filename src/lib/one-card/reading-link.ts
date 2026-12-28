/**
 * The **reading link**: the token off the page address, and the two writes
 * `/your-reading/` is made of.
 *
 * ## The token is a bearer credential, and it works forever
 *
 * A One Card buyer reaches their reading through `/your-reading/#<token>`. The
 * link is the whole authority: no account is involved, and a forwarded link
 * works for whoever holds it, which the backend's ADR 0007 (#140) accepts. So
 * the rule for where it travels is the pay token's (#170), applied to a new
 * credential:
 *
 * - **In the page address it sits only in the fragment.** A browser never sends
 *   a fragment to any server and never puts one in a `Referer`, so it stays out
 *   of Cloudflare's edge logs and out of every third party the page loads
 * - **To the API it goes only in a JSON request body**, never in a path, a
 *   query string or a header. `reading-link.test.ts` asserts that over every
 *   request both calls make, refusals included, and `check:one-card` asserts it
 *   over every request the rendered page makes
 *
 * Nothing is validated beyond "is there one". `API_CONTRACT.md` asks for that:
 * a format rule here would be a second implementation of the backend's
 * alphabet, and the backend deliberately applies none either.
 *
 * ## Answers are results, not exceptions
 *
 * Both calls resolve to a `ReadingResult` and never throw. Every refusal the
 * contract lists is something the page renders (an unknown link, a throttle, a
 * backend it could not reach), so the page branches on `kind` rather than on a
 * caught error, through `screenFor` in `screen.ts`.
 *
 * ## Never cached, stored or persisted
 *
 * Every answer can carry a signed film URL that lives 30 minutes, and the
 * reading's own words, which are never emailed. The backend answers
 * `Cache-Control: no-store`, `api-write.ts` fetches with `cache: "no-store"`,
 * and nothing in this feature writes an answer to storage or a service worker.
 */

import { ApiError, ApiRateLimitError, ApiValidationError, apiWrite } from "../api-write.ts";
import { apiLocale, type Locale } from "../locale.ts";

/** `state` on the reading object. A reading queued and one being written both answer `writing`. */
export type ReadingState = "not_asked" | "writing" | "ready" | "by_hand";

/**
 * The drawn card: the fields `GET /cards` answers, plus how it was dealt and
 * its film.
 *
 * **Snake case, exactly as the contract shapes it.** Nothing is renamed between
 * the wire and the page, so the contract's table is this type's documentation.
 */
export type ReadingCard = {
  id: number;
  number: number;
  name: string;
  short_description: string;
  long_description: string;
  image: string;
  in_viewing_room: boolean;
  /** The orientation it was dealt in, fixed per purchase. */
  reversed: boolean;
  /**
   * A signed film that lives 30 minutes and needs a `Referer`, or `null` when
   * the card has no playable film any more. Never cached or stored: every 200
   * with a card signs a fresh one, so ask again rather than renew it.
   */
  video: { url: string; expires_at: string } | null;
};

/** The reading's words. **Plain text: render it as text, never as HTML.** */
export type ReadingText = {
  sections: { card: string; answer: string[]; carry: string };
};

/** What `readings/lookup` and `readings/ask` both answer. Every key is always present. */
export type Reading = {
  state: ReadingState;
  /** 0 to 22: how many cards the wheel draws. The deck's order is never sent. */
  deck_size: number;
  /** ISO 8601, once asked. */
  asked_at: string | null;
  /** `null` when drawn without a question, which heads the reading "For this moment". */
  question: string | null;
  /** `null` until a card is drawn, and in `by_hand` when the deck was empty. */
  card: ReadingCard | null;
  /** Present when `ready`. */
  reading: ReadingText | null;
};

/**
 * A refusal, by what the page can do about it.
 *
 * - `unknown`: the 404, "We can't find this reading." There is no other 404
 * - `invalid`: a 422, naming the first field the backend named, or `null`
 * - `busy`: a 429, with `Retry-After` in seconds when it was sent
 * - `offline`: a network failure, a 5xx, or anything else that says nothing
 *   about the reading. Not a state: the page offers a retry
 */
export type ReadingFailure =
  | { kind: "unknown" }
  | { kind: "invalid"; field: string | null }
  | { kind: "busy"; retryAfter: number | null }
  | { kind: "offline" };

export type ReadingResult = { kind: "reading"; reading: Reading } | ReadingFailure;

/**
 * The token in a page address's fragment, or `null` when there is none.
 *
 * Strips the `#` and **all** whitespace, not only the ends: a link copied out
 * of a mail client can arrive wrapped or with a trailing newline, and the
 * token's alphabet holds no whitespace for this to damage.
 *
 * **Decoded first**, because `location.hash` keeps a typed or pasted space as
 * `%20`, and a fragment of encoded spaces is still a fragment of nothing. A
 * stray `%` that is no escape is kept as it is: the backend answers it the
 * same 404 as any other string that is not a token.
 */
export function tokenFromHash(hash: string): string | null {
  const raw = hash.replace(/^#/, "");
  let decoded = raw;

  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Malformed escape: send what was there.
  }

  const token = decoded.replace(/\s+/g, "");

  return token === "" ? null : token;
}

/** What a reading link holds, without changing anything. Polled while `writing`. */
export async function lookupReading(
  token: string,
  { locale = apiLocale() }: { locale?: Locale } = {},
): Promise<ReadingResult> {
  return settle(readingPath(locale, "lookup"), { token });
}

/**
 * **The pick.** The card at `position` becomes the reading's card, `question`
 * becomes the question of record, and the writing starts.
 *
 * Answered 200 on a first ask and on every repeat: a reading that already
 * exists comes back unchanged and `position` and `question` are ignored, so a
 * retry, a refresh or a second tab can never draw twice. `question` is sent as
 * given, `null` for "drew without a question"; the backend trims it and reads an
 * empty string as `null`.
 */
export async function askReading(
  token: string,
  position: number,
  question: string | null,
  { locale = apiLocale() }: { locale?: Locale } = {},
): Promise<ReadingResult> {
  return settle(readingPath(locale, "ask"), { token, position, question });
}

/**
 * The link "Copy your reading link" copies: this site's origin, the page, and
 * the token in the fragment. `origin` is a parameter so it can be tested
 * outside a browser; the page passes nothing.
 */
export function readingLinkUrl(token: string, origin: string = location.origin): string {
  return `${origin}/your-reading/#${token}`;
}

/**
 * One write, settled into a result.
 *
 * Through `apiWrite`, so the CSRF handshake, credentials and the one 419 retry
 * are `api-write.ts`'s and are not restated, as `gifts.ts` does it. A 200 whose
 * body is not JSON is `offline`: it is a gateway's page, not a reading.
 */
async function settle(path: string, body: Record<string, unknown>): Promise<ReadingResult> {
  try {
    return { kind: "reading", reading: await apiWrite<Reading>(path, body) };
  } catch (refusal: unknown) {
    if (refusal instanceof ApiValidationError) {
      return { kind: "invalid", field: Object.keys(refusal.errors)[0] ?? null };
    }

    if (refusal instanceof ApiRateLimitError) {
      return { kind: "busy", retryAfter: refusal.retryAfterSeconds ?? null };
    }

    if (refusal instanceof ApiError && refusal.status === 404) return { kind: "unknown" };

    return { kind: "offline" };
  }
}

/**
 * Behind the language segment, because the card's copy and the reading's words
 * come back in the path's language. The token is never part of this path.
 */
function readingPath(locale: Locale, action: "lookup" | "ask"): string {
  return `/api/v1/${locale}/readings/${action}`;
}
