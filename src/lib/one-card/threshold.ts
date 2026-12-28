/**
 * **The threshold**: the confirmation's `received` screen for a One Card
 * Reading (#205, epic YoussefSanad/TheWorldTarot#139), and the reading link
 * its button opens.
 *
 * A One Card buyer asks their question after paying, on their reading page
 * (ADR 0007, backend #140). So the confirmation is not where their story ends
 * but where it starts: it stands them at the door of the ritual, the
 * prototype's stage I, "Arrive", and the gold button goes through it. There is
 * no auto-forward. The buyer steps in when they are ready.
 *
 * ## The link comes from `POST /orders/status`, and may not be there yet
 *
 * `reading_url` (backend #146) is a string once the order is **settled** and
 * holds a One Card line with a minted link, and `null` before that. Stripe says
 * `succeeded` before our webhook has settled the order, so a `succeeded` with a
 * `null` link means "ask again", on the schedule the confirmation already runs
 * for entering after payment. After thirty seconds the button gives way to a
 * line saying the link is on its way by email, which covers a slow webhook: the
 * receipt carries the same link.
 *
 * ## The two credentials
 *
 * The **pay token** goes to the backend in request bodies only (#170), through
 * `fetchPaymentStatus`. The **reading link** holds its own token in the
 * fragment; it is opened as it is, and never logged, stored or sent anywhere.
 */

import { ApiError } from "../api-write.ts";
import { fetchPaymentStatus } from "../orders.ts";
import { PASS } from "../pass-price.ts";
import type { PaymentOutcome } from "../payment-outcome.ts";

/** The product key the threshold is for. */
export const ONE_CARD = "one-card";

/**
 * Which screen a confirmation with a known outcome draws.
 *
 * - `threshold`: a One Card Reading, paid for and not a gift (#205)
 * - `gift`: any gift, paid for; the next move is the recipient's
 * - `pass`: the Viewing Room pass, paid for (#185)
 * - `outcome`: everything else, the outcome's own screen, as before #205
 */
export type ConfirmationScreen = "threshold" | "gift" | "pass" | "outcome";

/**
 * What the threshold knows about its link: still asking, given up, or the
 * address itself.
 */
export type ReadingLink = "waiting" | "gave-up" | { url: string };

/** What stands where the threshold's gold button goes. */
export type ThresholdDoor =
  /** The button, disabled: "Preparing your reading…". */
  | { kind: "preparing" }
  /** The button, a plain link to the reading, in the same tab. */
  | { kind: "begin"; href: string }
  /** No button: "Your reading link is on its way to your email." */
  | { kind: "on-its-way" };

/**
 * How long to wait before each further ask while the link is `null`, in
 * milliseconds: doubling from one second, thirty seconds in all.
 *
 * **The confirmation's existing schedule** (`ENTRY_RETRY_DELAYS_MS` in
 * `lib/enter-after-payment.ts`, #170's before it), because it answers the same
 * question: how long a webhook usually takes to settle an order after Stripe
 * has sent the buyer back. Written out rather than imported so that tuning one
 * screen's patience cannot quietly change the other's.
 */
export const READING_LINK_RETRY_DELAYS_MS: readonly number[] = [1000, 2000, 4000, 8000, 15000];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The outcome-to-screen choice, for a confirmation whose outcome is known.
 *
 * **Gift wins**, then the pass, then the threshold, and only `received` has
 * variants: the other outcomes report unfinished money, and a screen hedging
 * about a payment has nothing to add about a present, a pass or a ritual. A One
 * Card gift is a gift: the buyer has no reading to begin, the recipient does.
 */
export function confirmationScreenFor({
  outcome,
  productKey,
  gift,
}: {
  outcome: PaymentOutcome;
  productKey: string;
  gift: boolean;
}): ConfirmationScreen {
  if (outcome !== "received") return "outcome";
  if (gift) return "gift";
  if (productKey === PASS) return "pass";
  if (productKey === ONE_CARD) return "threshold";

  return "outcome";
}

/**
 * Asks `POST /orders/status` again until it answers a reading link, on
 * `READING_LINK_RETRY_DELAYS_MS`, and gives up after the last ask.
 *
 * Called once the first answer has come back with no link (or with no answer at
 * all), so it **waits before each ask** rather than after. `status` is not
 * read: the confirmation has already decided this is a `received` screen, and
 * the link is the only thing still missing.
 *
 * `stillWanted` is the screen's "have I gone" flag, checked before each wait
 * and each ask; an abandoned follow answers `null`, so nothing is set on a
 * screen that is no longer there.
 */
export async function followReadingLink(
  payToken: string,
  { wait = sleep, stillWanted = () => true }: { wait?: (ms: number) => Promise<void>; stillWanted?: () => boolean } = {},
): Promise<ReadingLink | null> {
  for (const delay of READING_LINK_RETRY_DELAYS_MS) {
    if (!stillWanted()) return null;

    await wait(delay);

    if (!stillWanted()) return null;

    try {
      const { readingUrl } = await fetchPaymentStatus(payToken);

      if (readingUrl !== null) return { url: readingUrl };
    } catch (cause: unknown) {
      /*
        A 503 (Stripe unreachable), a 429 (the 60 a minute this poll shares
        with nothing else, but still) and no network at all are the contract's
        "we do not know yet", so the asking goes on. Any other refusal, a 404
        for a token the backend does not know, will not change in thirty
        seconds, and the email line is the honest answer at once.
      */
      if (cause instanceof ApiError && cause.status !== 503 && cause.status !== 429) return "gave-up";
    }
  }

  return "gave-up";
}

/** The threshold's door, from what it knows about its link. */
export function thresholdDoorFor(link: ReadingLink): ThresholdDoor {
  if (link === "waiting") return { kind: "preparing" };
  if (link === "gave-up") return { kind: "on-its-way" };

  return { kind: "begin", href: link.url };
}
