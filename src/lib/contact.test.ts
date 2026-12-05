import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";

import { ApiError, ApiRateLimitError, ApiValidationError } from "./api-write.ts";
import { readContactFailure, sendContactMessage } from "./contact.ts";

/*
  The shape under test is the one proposed in
  `docs/plans/contact-endpoint-request.md`. When the backend publishes theirs
  in `API_CONTRACT.md`, these follow it.
*/

type Call = { url: string; init: RequestInit };

const realFetch = globalThis.fetch;
const realDocument = globalThis.document;
const realSessionStorage = globalThis.sessionStorage;
const realNodeEnv = process.env.NODE_ENV;

let calls: Call[] = [];

function stubFetch(...responses: Response[]): void {
  const queue = [...responses];

  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });

    const next = queue.shift();
    if (!next) throw new Error(`Unexpected fetch to ${String(input)}.`);

    return next;
  }) as typeof fetch;
}

function received(): Response {
  return new Response(JSON.stringify({ received: true }), {
    status: 202,
    headers: { "Content-Type": "application/json" },
  });
}

function csrfCookie(): Response {
  return new Response(null, { status: 204 });
}

function writtenBody(): Record<string, unknown> {
  return JSON.parse(String(calls[1].init.body));
}

function setNodeEnv(value: string | undefined): void {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
}

const message = {
  name: "Jennifer",
  email: "jennifer@example.com",
  message: "My reading has not arrived yet.",
};

beforeEach(() => {
  calls = [];
  process.env.NEXT_PUBLIC_API_BASE_URL = "https://staging-api.theworldtarot.com";
  globalThis.document = { cookie: "XSRF-TOKEN=token" } as Document;
  setNodeEnv("production");
});

after(() => {
  globalThis.fetch = realFetch;
  globalThis.document = realDocument;
  globalThis.sessionStorage = realSessionStorage;
  setNodeEnv(realNodeEnv);
});

test("posts to the flat contact route, with no locale segment", async () => {
  stubFetch(csrfCookie(), received());

  await sendContactMessage(message);

  assert.equal(calls[1].url, "https://staging-api.theworldtarot.com/api/v1/contact");
  assert.equal(calls[1].init.method, "POST");
});

test("sends the fields trimmed, and leaves a blank subject out rather than sending it empty", async () => {
  stubFetch(csrfCookie(), received());

  await sendContactMessage({
    name: "  Jennifer ",
    email: " jennifer@example.com ",
    subject: "   ",
    message: "  My reading has not arrived yet.  ",
  });

  assert.deepEqual(writtenBody(), {
    name: "Jennifer",
    email: "jennifer@example.com",
    message: "My reading has not arrived yet.",
  });
});

test("a subject and the reader's locale travel when given", async () => {
  stubFetch(csrfCookie(), received());

  await sendContactMessage({ ...message, subject: " Where is my reading? ", locale: "es" });

  assert.equal(writtenBody().subject, "Where is my reading?");
  assert.equal(writtenBody().locale, "es");
});

test("never sends the honeypot or a consent flag: the list is a separate request", async () => {
  stubFetch(csrfCookie(), received());

  await sendContactMessage(message);

  assert.equal("website" in writtenBody(), false);
  assert.equal("consent" in writtenBody(), false);
});

test("a 422 naming form fields reads as those fields, in the form's order", () => {
  const failure = readContactFailure(
    new ApiValidationError("The given data was invalid.", {
      message: ["The message field must be at least 10 characters."],
      email: ["The email field must be a valid email address."],
    }),
  );

  assert.deepEqual(failure, { kind: "fields", fields: ["email", "message"] });
});

test("a 422 naming nothing the form has is unknown, so nobody edits a correct field", () => {
  const failure = readContactFailure(new ApiValidationError("The given data was invalid.", { website: ["x"] }));

  assert.deepEqual(failure, { kind: "unknown" });
});

test("a 429 is rate-limited, with or without a wait", () => {
  assert.deepEqual(readContactFailure(new ApiRateLimitError("Too many attempts.", 30)), { kind: "rate-limited" });
  assert.deepEqual(readContactFailure(new ApiRateLimitError("Too many attempts.", undefined)), {
    kind: "rate-limited",
  });
});

test("an endpoint that is not deployed yet (404), a 500 and an offline browser are all unknown", () => {
  assert.deepEqual(readContactFailure(new ApiError(404, "Not Found")), { kind: "unknown" });
  assert.deepEqual(readContactFailure(new ApiError(500, "Server Error")), { kind: "unknown" });
  assert.deepEqual(readContactFailure(new TypeError("Failed to fetch")), { kind: "unknown" });
});

/*
  This endpoint mails the client's own inbox, so the assertion worth making is
  the negative one: under `next dev`, nothing reaches the network.
*/
test("in development nothing is sent at all, and the message is simulated instead", async () => {
  setNodeEnv("development");
  stubFetch();
  globalThis.sessionStorage = {
    getItem: () => null,
    setItem: () => {},
  } as unknown as Storage;

  await sendContactMessage(message);

  assert.equal(calls.length, 0);
});
