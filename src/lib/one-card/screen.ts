/**
 * Which screen `/your-reading/` draws, from what the API answered and whether
 * this is the buyer's first visit.
 *
 * Plan section 5 on backend #139, and the "states the page renders" table in
 * `API_CONTRACT.md`, row for row. Pure, so `screen.test.ts` can walk the whole
 * table for both visits.
 *
 * **"First" means this page load saw `not_asked` and the pick happened here.**
 * Any other arrival is a later visit. The difference is whether the buyer is
 * watching the reveal now, or coming back to a reading at rest where nothing
 * animates in.
 */

import type { ReadingResult } from "./reading-link.ts";

export type Visit = "first" | "later";

export type Screen =
  /** Not asked: the question, on either visit. Anything before the pick is safe to lose. */
  | "question"
  /** Writing or ready, first visit: the draw and the reveal (#209), then the reading (#210). */
  | "reveal"
  /** Writing, later visit: the card at rest, "Drawn {date}", the waiting line, polling. */
  | "writing-at-rest"
  /** Ready, later visit: the card, the full reading and "Drawn {date}". */
  | "ready-at-rest"
  /** Jennifer finishes it personally. Never an error. The card stays if one was drawn. */
  | "by-hand"
  /** "We can't find this reading." Also an empty fragment. */
  | "unknown"
  /** Not a state: a network failure, a 5xx or a throttle, with a retry. */
  | "offline";

export function screenFor(result: ReadingResult, visit: Visit): Screen {
  switch (result.kind) {
    case "unknown":
      return "unknown";
    case "offline":
    /*
      A throttle says nothing about the reading, and what the buyer can do about
      it is the offline screen's one action: try again.
    */
    case "busy":
      return "offline";
    case "invalid":
      /*
        Only a missing token provokes a 422 on `token`, which is a link with
        nothing in it, so it reads as the unknown link an empty fragment does.
        Any other 422 is a refused ask (`position` or `question`), which leaves
        the buyer where they can ask again.
      */
      return result.field === "token" ? "unknown" : "question";
    case "reading":
      break;
  }

  switch (result.reading.state) {
    case "not_asked":
      return "question";
    case "writing":
      return visit === "first" ? "reveal" : "writing-at-rest";
    case "ready":
      return visit === "first" ? "reveal" : "ready-at-rest";
    case "by_hand":
      return "by-hand";
  }
}
