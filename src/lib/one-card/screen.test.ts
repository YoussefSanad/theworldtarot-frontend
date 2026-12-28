import assert from "node:assert/strict";
import { test } from "node:test";

import type { Reading, ReadingResult } from "./reading-link.ts";
import { screenFor, type Screen, type Visit } from "./screen.ts";

/**
 * Plan section 5's table, row by row, for both visits.
 *
 * **"First" means this page load saw `not_asked` and the pick happened here.**
 * Every other arrival is a later visit, which is why the same API state draws
 * two different screens: a reveal the buyer is watching, or the same reading
 * at rest with nothing animating in.
 */

const card = {
  id: 18,
  number: 17,
  name: "The Star",
  short_description: "Hope.",
  long_description: "Hope, renewal and a quiet faith.",
  image: "https://staging-api.theworldtarot.com/storage/the-star.webp",
  in_viewing_room: true,
  reversed: false,
  video: null,
};

function reading(state: Reading["state"], overrides: Partial<Reading> = {}): ReadingResult {
  const asked = state !== "not_asked";

  return {
    kind: "reading",
    reading: {
      state,
      deck_size: 22,
      asked_at: asked ? "2026-12-26T10:03:11+00:00" : null,
      question: asked ? "What should I focus on?" : null,
      card: asked ? card : null,
      reading: state === "ready" ? { sections: { card: "…", answer: ["…"], carry: "…" } } : null,
      ...overrides,
    },
  };
}

const rows: [row: string, result: ReadingResult, first: Screen, later: Screen][] = [
  // Anything before the pick is safe to lose, so both visits ask again.
  ["Not asked", reading("not_asked"), "question", "question"],
  ["Writing", reading("writing"), "reveal", "writing-at-rest"],
  ["Ready", reading("ready"), "reveal", "ready-at-rest"],
  // Never an error, and the card stays where one was drawn.
  ["By hand, with a card", reading("by_hand"), "by-hand", "by-hand"],
  // An empty deck at settlement: by hand with no card at all.
  ["By hand, no card", reading("by_hand", { card: null, deck_size: 0 }), "by-hand", "by-hand"],
  ["Unknown link (404)", { kind: "unknown" }, "unknown", "unknown"],
  // A network failure or a 5xx is not a state: the retry screen.
  ["Offline (network or 5xx)", { kind: "offline" }, "offline", "offline"],
  // A throttle says nothing about the reading either, and the answer is to try again.
  ["Busy (429)", { kind: "busy", retryAfter: 30 }, "offline", "offline"],
  ["Busy (429), no Retry-After", { kind: "busy", retryAfter: null }, "offline", "offline"],
  // Only a missing token provokes a 422 on `token`, which is a link with nothing in it.
  ["Invalid token (422)", { kind: "invalid", field: "token" }, "unknown", "unknown"],
  // A refused ask leaves the buyer where they can ask again.
  ["Invalid position (422)", { kind: "invalid", field: "position" }, "question", "question"],
  ["Invalid question (422)", { kind: "invalid", field: "question" }, "question", "question"],
  ["Invalid, no field (422)", { kind: "invalid", field: null }, "question", "question"],
];

for (const [row, result, first, later] of rows) {
  for (const [visit, wanted] of [["first", first], ["later", later]] as [Visit, Screen][]) {
    test(`${row}, ${visit} visit: ${wanted}`, () => {
      assert.equal(screenFor(result, visit), wanted);
    });
  }
}
