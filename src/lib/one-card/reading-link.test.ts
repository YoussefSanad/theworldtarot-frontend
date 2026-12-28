import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";

import { askReading, lookupReading, readingLinkUrl, tokenFromHash } from "./reading-link.ts";

/**
 * The client for a **reading link**: the token off the page address, and the
 * two writes the page is made of.
 *
 * Stubbed at the network for the reason `gifts.test.ts` gives: the request that
 * actually leaves the browser, CSRF handshake included, is the thing being
 * pinned. **The token is a bearer credential that works forever**, so the one
 * rule here that cannot regress quietly is where it travels: in a JSON body,
 * and in no URL and no header, whatever the API answers.
 */

type Call = { url: string; init: RequestInit };

const realFetch = globalThis.fetch;
const realDocument = globalThis.document;

/** 48 characters of `A-Z`, `a-z` and `0-9`, as `API_CONTRACT.md` describes it. */
const TOKEN = "Ab3dEf6hIj9lMn2pQr5tUv8xYz1bCd4fGh7jKl0nPq3sTu6w";

let calls: Call[] = [];

function stubFetch(...responses: (Response | Error)[]): void {
  const queue = [...responses];

  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });

    const next = queue.shift();
    if (!next) throw new Error(`Unexpected fetch to ${String(input)}.`);
    if (next instanceof Error) throw next;

    return next;
  }) as typeof fetch;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/** The handshake every write makes first, so the write itself is `calls[1]`. */
const handshake = () => new Response(null, { status: 204 });

/** The contract's own worked examples, so the shape comes from the spec. */
const notAsked = { state: "not_asked", deck_size: 22, asked_at: null, question: null, card: null, reading: null };

const writing = {
  state: "writing",
  deck_size: 22,
  asked_at: "2026-12-26T10:03:11+00:00",
  question: "What should I focus on in my work this month?",
  card: {
    id: 18,
    number: 17,
    name: "The Star",
    short_description: "Hope.",
    long_description: "Hope, renewal and a quiet faith.",
    image: "https://staging-api.theworldtarot.com/storage/the-star.webp",
    in_viewing_room: true,
    reversed: true,
    video: {
      url: "https://vz-example.b-cdn.net/bcdn_token=abc/playlist.m3u8",
      expires_at: "2026-12-26T10:33:11+00:00",
    },
  },
  reading: null,
};

function sent(): unknown {
  return JSON.parse(String(calls[1].init.body));
}

beforeEach(() => {
  calls = [];
  process.env.NEXT_PUBLIC_API_BASE_URL = "https://staging-api.theworldtarot.com";
  globalThis.document = { cookie: "XSRF-TOKEN=token" } as Document;
});

after(() => {
  globalThis.fetch = realFetch;
  globalThis.document = realDocument;
});

test("the token is read off the fragment, without its hash or any whitespace", () => {
  assert.equal(tokenFromHash(`#${TOKEN}`), TOKEN);
  // A link pasted with a trailing newline, or wrapped by a mail client.
  assert.equal(tokenFromHash(`#  ${TOKEN}\n`), TOKEN);
  assert.equal(tokenFromHash(`#${TOKEN.slice(0, 20)} ${TOKEN.slice(20)}`), TOKEN);
  // `location.hash` always carries the `#`, but a bare value is the same token.
  assert.equal(tokenFromHash(TOKEN), TOKEN);
});

test("no fragment, or a fragment of nothing, is no token at all", () => {
  /*
    Nothing is validated beyond "is there one". `API_CONTRACT.md` asks for
    exactly that: a format rule on our side would be a second implementation of
    the backend's alphabet, and the backend applies none either.
  */
  assert.equal(tokenFromHash(""), null);
  assert.equal(tokenFromHash("#"), null);
  assert.equal(tokenFromHash("#   "), null);
  assert.equal(tokenFromHash("#\n"), null);
  // `location.hash` keeps a typed or pasted space percent-encoded.
  assert.equal(tokenFromHash("#%20%20"), null);
});

test("a percent-encoded fragment is decoded before the whitespace goes", () => {
  assert.equal(tokenFromHash(`#${TOKEN}%0A`), TOKEN);
  assert.equal(tokenFromHash(`#%20${TOKEN}`), TOKEN);
  // A stray `%` that is not an escape is left as it was rather than throwing.
  assert.equal(tokenFromHash("#abc%"), "abc%");
});

test("a lookup posts the token in the body, behind the API's language segment", async () => {
  stubFetch(handshake(), json(notAsked));

  const result = await lookupReading(TOKEN, { locale: "en" });

  assert.equal(calls[0].url, "https://staging-api.theworldtarot.com/sanctum/csrf-cookie");
  assert.equal(calls[1].url, "https://staging-api.theworldtarot.com/api/v1/en/readings/lookup");
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[1].init.credentials, "include");
  assert.equal((calls[1].init.headers as Record<string, string>)["X-XSRF-TOKEN"], "token");
  assert.deepEqual(sent(), { token: TOKEN });
  assert.deepEqual(result, { kind: "reading", reading: notAsked });
});

test("the language segment defaults to apiLocale(), which is English outside a browser", async () => {
  stubFetch(handshake(), json(notAsked));

  await lookupReading(TOKEN);

  assert.equal(calls[1].url, "https://staging-api.theworldtarot.com/api/v1/en/readings/lookup");
});

test("the reading object comes back exactly as the contract shapes it", async () => {
  // Snake case and every key, `null` where absent: nothing is renamed between
  // the wire and the page, so the contract table is the type's documentation.
  stubFetch(handshake(), json(writing));

  assert.deepEqual(await lookupReading(TOKEN, { locale: "en" }), { kind: "reading", reading: writing });
});

test("an ask posts the token, the picked position and the question in the body", async () => {
  stubFetch(handshake(), json(writing));

  const result = await askReading(TOKEN, 7, "What should I focus on in my work this month?", { locale: "en" });

  assert.equal(calls[1].url, "https://staging-api.theworldtarot.com/api/v1/en/readings/ask");
  assert.equal(calls[1].init.method, "POST");
  assert.deepEqual(sent(), {
    token: TOKEN,
    position: 7,
    question: "What should I focus on in my work this month?",
  });
  assert.deepEqual(result, { kind: "reading", reading: writing });
});

test("drawing without a question sends null, which the reading heads 'For this moment'", async () => {
  stubFetch(handshake(), json(writing));

  await askReading(TOKEN, 0, null, { locale: "en" });

  assert.deepEqual(sent(), { token: TOKEN, position: 0, question: null });
});

test("a 404 is an unknown link, the only kind of 404 there is", async () => {
  stubFetch(handshake(), json({ message: "We can't find this reading." }, 404));

  assert.deepEqual(await lookupReading(TOKEN, { locale: "en" }), { kind: "unknown" });
});

test("a 422 is invalid, naming the field the backend named", async () => {
  stubFetch(
    handshake(),
    json({ message: "The position is out of range.", errors: { position: ["The position is out of range."] } }, 422),
  );

  assert.deepEqual(await askReading(TOKEN, 99, null, { locale: "en" }), { kind: "invalid", field: "position" });
});

test("a 422 with no field named is still invalid, with no field", async () => {
  stubFetch(handshake(), json({ message: "Invalid." }, 422));

  assert.deepEqual(await lookupReading(TOKEN, { locale: "en" }), { kind: "invalid", field: null });
});

test("a 429 is busy, carrying Retry-After in seconds", async () => {
  stubFetch(handshake(), json({ message: "Too many attempts." }, 429, { "Retry-After": "30" }));

  assert.deepEqual(await lookupReading(TOKEN, { locale: "en" }), { kind: "busy", retryAfter: 30 });
});

test("a 429 without Retry-After is busy with no wait named", async () => {
  stubFetch(handshake(), json({ message: "Too many attempts." }, 429));

  assert.deepEqual(await askReading(TOKEN, 3, null, { locale: "en" }), { kind: "busy", retryAfter: null });
});

test("a 5xx is offline: it says nothing about the reading", async () => {
  stubFetch(handshake(), json({ message: "Server error." }, 500));
  assert.deepEqual(await lookupReading(TOKEN, { locale: "en" }), { kind: "offline" });

  calls = [];
  stubFetch(handshake(), json({ message: "Unavailable." }, 503));
  assert.deepEqual(await askReading(TOKEN, 1, null, { locale: "en" }), { kind: "offline" });
});

test("a network failure is offline, on the handshake or on the write", async () => {
  stubFetch(new TypeError("Failed to fetch"));
  assert.deepEqual(await lookupReading(TOKEN, { locale: "en" }), { kind: "offline" });

  calls = [];
  stubFetch(handshake(), new TypeError("Failed to fetch"));
  assert.deepEqual(await askReading(TOKEN, 1, null, { locale: "en" }), { kind: "offline" });
});

test("a 200 whose body cannot be read is offline rather than a thrown error", async () => {
  stubFetch(handshake(), new Response("<html>gateway</html>", { status: 200 }));

  assert.deepEqual(await lookupReading(TOKEN, { locale: "en" }), { kind: "offline" });
});

test("no request URL and no request header ever carries the token, whatever the answer", async () => {
  /*
    **The done-when this file exists for.** Every road both calls can take,
    including each refusal, and then one assertion over every request that left:
    a path or a query string lands in every access log between the browser and
    the API, Cloudflare's included, and the token works forever.
  */
  stubFetch(
    handshake(), json(notAsked),
    handshake(), json(writing),
    handshake(), json({ message: "We can't find this reading." }, 404),
    handshake(), json({ message: "Invalid.", errors: { token: ["Required."] } }, 422),
    handshake(), json({ message: "Too many attempts." }, 429, { "Retry-After": "5" }),
    handshake(), json({ message: "Server error." }, 500),
    handshake(), new Response(null, { status: 419 }), handshake(), json(writing),
  );

  await lookupReading(TOKEN, { locale: "en" });
  await askReading(TOKEN, 7, "A question", { locale: "en" });
  await lookupReading(TOKEN, { locale: "en" });
  await askReading(TOKEN, 7, null, { locale: "en" });
  await lookupReading(TOKEN, { locale: "en" });
  await askReading(TOKEN, 7, null, { locale: "en" });
  await lookupReading(TOKEN, { locale: "en" });

  assert.equal(calls.length, 16);

  for (const call of calls) {
    assert.ok(!call.url.includes(TOKEN), `${call.url} carries the token`);

    for (const [name, value] of Object.entries((call.init.headers ?? {}) as Record<string, string>)) {
      assert.ok(!value.includes(TOKEN), `header ${name} carries the token`);
    }
  }

  // And it did travel, in the body of every write.
  const writes = calls.filter((call) => call.init.method === "POST");
  assert.equal(writes.length, 8);
  for (const write of writes) assert.equal(JSON.parse(String(write.init.body)).token, TOKEN);
});

test("the reading link is this site's origin, the page, and the token in the fragment", () => {
  assert.equal(
    readingLinkUrl(TOKEN, "https://staging.theworldtarot.com"),
    `https://staging.theworldtarot.com/your-reading/#${TOKEN}`,
  );
});
