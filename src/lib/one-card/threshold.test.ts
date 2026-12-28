import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";

import {
  confirmationScreenFor,
  followReadingLink,
  READING_LINK_RETRY_DELAYS_MS,
  thresholdDoorFor,
} from "./threshold.ts";

/*
  #205, the One Card threshold on `/checkout/complete/`: which screen a paid
  order lands on, and the threshold's button while `POST /orders/status` is
  asked again for `reading_url` (backend #146).
*/

type Call = { url: string; init: RequestInit };
type Answer = () => Response | Promise<Response>;

const BASE = "https://staging-api.theworldtarot.com";
const PAY_TOKEN = "kQ3rN8xvT1sLb0Zy-the-pay-token";
const LINK = "https://theworldtarot.com/your-reading/#rT9vX2kQ8mLp4ZsN";
const realFetch = globalThis.fetch;
const realDocument = globalThis.document;

let calls: Call[] = [];
let waited: number[] = [];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** `/orders/status` answers each of `answers` in turn, the last one for good. */
function stubStatus(answers: Answer[]): void {
  let asked = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });

    if (url.endsWith("/sanctum/csrf-cookie")) return new Response(null, { status: 204 });

    if (url.endsWith("/api/v1/orders/status")) {
      const answer = answers[Math.min(asked, answers.length - 1)];
      asked += 1;
      return answer();
    }

    throw new Error(`Unexpected fetch to ${url}.`);
  }) as typeof fetch;
}

const statusCalls = () => calls.filter((call) => call.url.endsWith("/api/v1/orders/status"));

/** Records each delay instead of sleeping it, so thirty seconds take none. */
const wait = async (ms: number) => {
  waited.push(ms);
};

const noLinkYet: Answer = () => json({ status: "succeeded", reading_url: null });
const linked: Answer = () => json({ status: "succeeded", reading_url: LINK });
const unreachable: Answer = () => json({ message: "Stripe could not be reached." }, 503);
const offline: Answer = () => {
  throw new TypeError("Failed to fetch");
};

beforeEach(() => {
  calls = [];
  waited = [];
  process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
  globalThis.document = { cookie: "XSRF-TOKEN=a%2Bcsrf%3Dtoken" } as Document;
});

after(() => {
  globalThis.fetch = realFetch;
  globalThis.document = realDocument;
});

// The outcome-to-screen choice

test("a One Card purchase in the received outcome lands on the threshold", () => {
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "one-card", gift: false }), "threshold");
});

test("a One Card purchase whose payment is not received shows that outcome's screen, as today", () => {
  for (const outcome of ["pending", "unpaid", "unfinished"] as const) {
    assert.equal(confirmationScreenFor({ outcome, productKey: "one-card", gift: false }), "outcome", outcome);
  }
});

test("a One Card gift is a gift screen, not the threshold: the buyer has no reading to begin", () => {
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "one-card", gift: true }), "gift");
});

test("three-card, the other readings, pass and gift purchases show exactly what they show today", () => {
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "three-card", gift: false }), "outcome");
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "month-ahead", gift: false }), "outcome");
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "in-depth", gift: false }), "outcome");
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "viewing-room-pass", gift: false }), "pass");
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "month-ahead", gift: true }), "gift");
  // Gift wins over pass, as it did before the threshold existed.
  assert.equal(confirmationScreenFor({ outcome: "received", productKey: "viewing-room-pass", gift: true }), "gift");
  assert.equal(confirmationScreenFor({ outcome: "pending", productKey: "viewing-room-pass", gift: false }), "outcome");
  assert.equal(confirmationScreenFor({ outcome: "unpaid", productKey: "month-ahead", gift: true }), "outcome");
});

// Following the reading link

test("the schedule is the confirmation's existing one: doubling from one second, thirty seconds in all", () => {
  assert.deepEqual(READING_LINK_RETRY_DELAYS_MS, [1000, 2000, 4000, 8000, 15000]);
  assert.equal(READING_LINK_RETRY_DELAYS_MS.reduce((sum, ms) => sum + ms, 0), 30000);
});

test("null, then a URL: asks again on the schedule and stops at the first link", async () => {
  stubStatus([noLinkYet, linked]);

  const link = await followReadingLink(PAY_TOKEN, { wait });

  assert.deepEqual(link, { url: LINK });
  assert.deepEqual(waited, [1000, 2000], "waits before each ask, and asks no more once the link is in");
  assert.equal(statusCalls().length, 2);
});

test("null for thirty seconds: gives up after the last ask, and asks nothing more", async () => {
  stubStatus([noLinkYet]);

  const link = await followReadingLink(PAY_TOKEN, { wait });

  assert.equal(link, "gave-up");
  assert.deepEqual(waited, [1000, 2000, 4000, 8000, 15000]);
  assert.equal(statusCalls().length, 5, "one ask after each delay");
});

test("a 503 or no network on the way is 'we do not know yet', and the asking goes on", async () => {
  stubStatus([unreachable, offline, linked]);

  assert.deepEqual(await followReadingLink(PAY_TOKEN, { wait }), { url: LINK });
  assert.equal(statusCalls().length, 3);
});

test("a 429 is not an answer either: the asking goes on", async () => {
  stubStatus([() => json({ message: "Too many requests." }, 429), linked]);

  assert.deepEqual(await followReadingLink(PAY_TOKEN, { wait }), { url: LINK });
});

test("a 404 will not change in thirty seconds: the email line at once, and no further ask", async () => {
  stubStatus([() => json({ message: "Not found." }, 404), linked]);

  assert.equal(await followReadingLink(PAY_TOKEN, { wait }), "gave-up");
  assert.equal(statusCalls().length, 1);
});

test("an answer with no reading_url key keeps waiting, and ends in the email line like a null", async () => {
  stubStatus([() => json({ status: "succeeded" })]);

  assert.equal(await followReadingLink(PAY_TOKEN, { wait }), "gave-up");
});

test("the pay token goes in each request body and in no URL", async () => {
  stubStatus([noLinkYet, noLinkYet, linked]);

  await followReadingLink(PAY_TOKEN, { wait });

  assert.ok(calls.length > 0);
  for (const call of calls) assert.ok(!call.url.includes(PAY_TOKEN), `${call.url} carries the pay token`);
  for (const call of statusCalls()) {
    assert.equal(call.init.method, "POST");
    assert.deepEqual(JSON.parse(String(call.init.body)), { pay_token: PAY_TOKEN });
  }
});

test("a screen that has gone stops the asking at its next turn and is answered nothing", async () => {
  stubStatus([noLinkYet]);
  let wanted = true;

  const link = await followReadingLink(PAY_TOKEN, {
    wait: async (ms) => {
      waited.push(ms);
      if (waited.length === 2) wanted = false;
    },
    stillWanted: () => wanted,
  });

  assert.equal(link, null);
  assert.equal(statusCalls().length, 1, "the ask after the second wait is never made");
});

// The button's three states

test("until the link arrives the button is disabled, 'Preparing your reading'", () => {
  assert.deepEqual(thresholdDoorFor("waiting"), { kind: "preparing" });
});

test("once the link arrives the button opens it, as it is", () => {
  assert.deepEqual(thresholdDoorFor({ url: LINK }), { kind: "begin", href: LINK });
});

test("with no link after thirty seconds the email line replaces the button", () => {
  assert.deepEqual(thresholdDoorFor("gave-up"), { kind: "on-its-way" });
});
