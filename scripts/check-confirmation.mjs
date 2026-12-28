/**
 * Drives `/checkout/complete/` through every state a customer can land in.
 *
 * `npm run build && npm run check:confirmation` — serves `out/` and loads the
 * real exported bundle, intercepting `POST /api/v1/orders/status` to answer with
 * each PaymentIntent status in turn. No backend and no real payment: the
 * screen's whole input is an address, a record in the tab, and what our own
 * backend says about the payment, and all three are supplied here.
 *
 * This exists because none of what the ticket asks for can be checked by the
 * type checker or by `node --test`. They are all facts about a rendered page
 * reached by an address: that it says `received` **before** anything is asked
 * of the backend, that it corrects itself when the answer disagrees and stands
 * its ground when the answer is not an answer, that a second purchase in this
 * tab cannot show the first one's result, that landing with nothing recoverable
 * is honest rather than broken — and that **exactly one state on this screen
 * claims the reading is on its way**, which from 30 August 2026 is the received
 * screen's job and is still the one sentence the other six may never contain.
 *
 * That rule inverted rather than relaxed. It was "no state may say it" until
 * the client took the promise on herself — see #51 — so every run now declares
 * which side of the line it belongs on, and a `received` screen that stopped
 * making the promise fails exactly as loudly as a `unpaid` screen that started.
 *
 * The pay token assertion is the other reason. It is a credential, and the
 * check watches every URL the browser visits, not just the one we navigate to.
 *
 * ## The status answer is held, deliberately
 *
 * Every run holds the backend's reply until the screen has been read once. That
 * is what turns "renders optimistically" from a claim about the code into a
 * measurement: the words are read while the request is still in flight, and
 * again after it lands. A screen that waited for the answer would be caught by
 * the first read rather than by nothing at all.
 *
 * ## Both roads land here, and the held answer proves opposite things about them
 *
 * From 29 August 2026 a payment can also arrive from the **wallet**, with
 * `payment_intent` in the address instead of `session_id` and a client secret
 * in the record instead of a Session id.
 *
 * The same held answer is the instrument for both, and what it measures inverts
 * between them. `success_url` is reached only after Stripe has taken the
 * payment, so the first read on the **card** road must already say `received`.
 * `return_url` is reached **whatever happened** — a declined wallet card and an
 * abandoned 3D Secure step land on it exactly as a success does — so the first
 * read on the **wallet** road must say nothing at all. A green tick shown to
 * somebody who was never charged is the one thing a payment surface may never
 * do, and it is invisible to every check that reads the screen only once it has
 * settled.
 *
 * The wallet runs therefore read the screen at a different moment: not "once
 * the heading is no longer `Checking`", which on that road would wait out the
 * hold, but **the instant the backend has been asked** — by which point the
 * screen has done everything it is going to do before the answer arrives.
 *
 * `redirect_status` is in those addresses because Stripe puts it there, and one
 * run sets it to `failed` against a backend saying `succeeded`. The screen is
 * required to believe the backend: that is the party that settles the order,
 * and the query string is the party that was redirected.
 *
 * ## The third road has no payment on it, and that is what its runs measure
 *
 * From 3 September 2026 (#82) a **querent** who spends a gift code lands here
 * too, with `redeemed` in the address naming a record `/redeem/` left in the
 * tab. The held answer measures nothing on that road, because nothing is asked:
 * `POST /orders/status` reports a payment, and the payment behind a redeemed
 * gift happened months earlier to somebody else.
 *
 * So those runs assert the absences as hard as the words — no request, no
 * amount, and none of the seven payment screens reachable — and the one screen
 * that is not a confirmation says something true about the **mail**, which on
 * that road is the durable record. `unknownBody` beside it sends a customer to
 * look for a **receipt**, and a querent was never sent one.
 *
 * ## ~~The claim link on the pass screen, #170~~
 *
 * ~~From 11 November 2026 the status answer can carry a first-time pass buyer's
 * claim link (backend #122), and the pass screen trades ENTER THE VIEWING ROOM
 * for SET YOUR PASSWORD when it does. Those runs answer each state the contract
 * names: `ready` with the link, `not_yet` and then `ready`, `not_yet` for good,
 * `none`, a 503, and a `ready` whose link is not whole.~~ **Retired 14 November
 * 2026** (#185): the pass screen no longer reads the claim link, and those runs
 * became the ones below.
 *
 * ## Entering after payment on the pass screen, #185
 *
 * From 14 November 2026 a signed-out pass buyer is asked about at
 * `POST /api/v1/orders/enter` (backend #128) and, on a 200, taken to
 * `/viewing-room/` signed in. Every run here fakes `/me` and `/orders/enter` as
 * well as `/orders/status`, and records each request to `/orders/enter`, so a
 * reading or a gift that asked would fail on the count. The runs follow the
 * issue's six branches: somebody already signed in (no call, ENTER THE VIEWING
 * ROOM), the one POST with the pay token in its body and in no address, a 200
 * that replaces the address with the room, 409 then 200 and 409 for thirty
 * seconds, the refusals (403, 404, 429, no network) that end on SIGN IN TO
 * ENTER, and "Taking you in" while the answer is held. The thirty seconds are
 * fast-forwarded with Playwright's clock rather than waited out.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { chromium } from "playwright";

const root = join(process.cwd(), "out");
const PORT = 4322;
const PAGE = `http://localhost:${PORT}/checkout/complete/`;

const HEADING = "h1";

/** A pay token, as the backend issues them. It may appear in no address. */
const PAY_TOKEN = "pay-token-that-must-never-be-in-a-url";

const FIRST = { sessionId: "cs_test_First", money: { currency: "EUR", amount: 4900 } };
const SECOND = { sessionId: "cs_test_Second", money: { currency: "EUR", amount: 7500 } };

/**
 * The wallet road's two payments. The **secret** is what the record holds and
 * the **id** is what the address carries; `paymentIntentFrom` derives the second
 * from the first, so these two fields have to agree the way a real pair does or
 * the run is testing the guard against a mismatch it invented.
 */
const WALLET_FIRST = {
  intentId: "pi_3Wallet1",
  clientSecret: "pi_3Wallet1_secret_XyZ789",
  money: { currency: "EUR", amount: 4900 },
};
const WALLET_SECOND = {
  intentId: "pi_3Wallet2",
  clientSecret: "pi_3Wallet2_secret_AbC123",
  money: { currency: "EUR", amount: 7500 },
};

/**
 * What the checkout button wrote before the browser left for Stripe.
 *
 * `productKey` is not decoration here. Since #51 it is what the received screen
 * names the reading from, which is why it is the second parameter: the run that
 * proves the fallback passes a key this repo has no `ReadingPage` for.
 */
function record({ sessionId, money }, productKey = "month-ahead") {
  return { payToken: PAY_TOKEN, money, sessionId, productKey, question: "What next?" };
}

/**
 * The same record, for a gift: the flag, the **recipient**'s address as its own
 * field, and a `question` the screen must never read.
 *
 * **The `question` here is not what the panel writes any more.** `orderNoteIn`
 * composed a gift note into it until 3 September 2026 and now sends the present
 * as `lines[].gift`, so a gift record written today carries no question at all.
 * It is kept in this fixture on purpose, as the shape a record written before
 * that date has and as the trap: it holds a **different** address from
 * `giftRecipient`, so a screen that ever started parsing the prose would fail
 * here rather than pass by luck.
 */
function giftRecord({ sessionId, money }, giftRecipient = "alice@example.com") {
  return {
    payToken: PAY_TOKEN,
    money,
    sessionId,
    productKey: "month-ahead",
    question: "Gift from Mum — send this reading to somebody-elses@example.com",
    gift: true,
    ...(giftRecipient === null ? {} : { giftRecipient }),
  };
}

/** The handle one redemption is reached by, as `freshRedemptionId` mints them. */
const REDEEMED_ID = "0f3a6c2e-4b71-4c0d-9a12-8d5e6f70b1c4";

/**
 * What `/redeem/` wrote before it replaced the address: the answer that spent
 * the code, under the handle the address carries.
 *
 * **No pay token, no Money and no `sessionId`**, because there is no payment on
 * this road to identify or to restate. The `id` is what `redemptionFor`
 * compares, and it is a random handle rather than the gift code — ADR 0003
 * forbids the credential in an address the visitor did not arrive with, and
 * `check:redeem` asserts that end.
 */
function redemption({ id = REDEEMED_ID, productKey = "month-ahead" } = {}) {
  return {
    id,
    productKey,
    question: "What should I focus on this month?",
    querentEmail: "sam@example.com",
    askedAt: "2026-12-24T10:03:11+00:00",
  };
}

/**
 * What the wallet road wrote before it confirmed. **No `sessionId`** — that
 * absence is not tidiness, it is the field `checkoutFor` refuses this record on.
 */
function walletRecord({ clientSecret, money }) {
  return { payToken: PAY_TOKEN, money, productKey: "month-ahead", question: "What next?", clientSecret };
}

/**
 * The address `stripe.confirmPayment` returns to, as Stripe builds it.
 *
 * All three parameters are Stripe's, including the secret — which is in the
 * address whether we like it or not, and is exactly why the screen reads the
 * **id** beside it instead. `redirect_status` is what Stripe thinks happened,
 * and this screen is required not to read it.
 */
function walletQuery({ intentId, clientSecret }, redirectStatus) {
  return {
    payment_intent: intentId,
    payment_intent_client_secret: clientSecret,
    redirect_status: redirectStatus,
  };
}

/*
  ~~`CLAIM_URL`, `CLAIM_HREF`, `linkReady`, `linkNotYet`, `linkNone`,
  `claimLinks` and `expectPassFallback`~~, the #170 claim link's fixtures.
  Removed 14 November 2026 with the claim link itself (#185).
*/

/** The customer `/orders/enter` and `/me` answer with, in the wire's shape. */
const NEW_BUYER = {
  id: 31,
  name: null,
  email: "new-buyer@example.com",
  created_at: "2026-11-14T19:00:00+00:00",
  has_viewing_room_access: true,
};

const SIGN_IN_HREF = "/login/?next=/viewing-room/";

const goldLinks = (read) => read.links.filter((link) => link.gold).map((link) => link.to);

/** What `/orders/enter` answers when a run says nothing: never a session. */
const refused = () => api({ message: "Sign in to enter." }, 403);

/**
 * The pass screen once the backend will not take this buyer in: SIGN IN TO
 * ENTER as the one gold button, to `/login/` coming back to the room, under
 * the steps that point at the password link in the ~~receipt~~ welcome email
 * (from 24 November 2026, #192, backend #135). #185, branch 5.
 */
function expectSignInToEnter(state, read) {
  expect(state, "says the pass is ready", /pass is ready/i.test(read.heading), true);
  expect(state, "offers SIGN IN TO ENTER as the one gold button", goldLinks(read), [SIGN_IN_HREF]);
  expect(state, "in the client's capitals", /SIGN IN TO ENTER/.test(read.text), true);
  expect(state, "and never ENTER THE VIEWING ROOM", /ENTER THE VIEWING ROOM/.test(read.text), false);
  expect(state, "under the steps that point at the welcome email's password link", /We have sent you a welcome email with a secure link to set your password/.test(read.text), true);
  expect(state, "and no longer says it is taking them in", /Taking you in/i.test(read.text), false);
  expect(state, "and keeps readings as the quiet second", read.hrefs.includes("/readings/"), true);
}

/**
 * The pass screen while the backend has not answered: "Taking you in" where
 * the gold button goes, and no door of any kind. #185, branch 6.
 */
function expectTakingYouIn(state, read) {
  expect(state, "says it is taking them in", /Taking you in/i.test(read.text), true);
  expect(state, "with no gold button at all", goldLinks(read), []);
  expect(state, "so neither ENTER THE VIEWING ROOM", /ENTER THE VIEWING ROOM/.test(read.text), false);
  expect(state, "nor SIGN IN TO ENTER", /SIGN IN TO ENTER/.test(read.text), false);
  expect(state, "nor any link to the room or the sign in", read.hrefs.filter((href) => href === "/viewing-room/" || href === "/login/"), []);
}

/** Every request a run made to `/orders/enter`, each one a POST of the pay token alone. */
function expectEnterCalls(state, calls, count) {
  expect(state, `asks /orders/enter ${count === 1 ? "once" : `${count} times`}`, calls.length, count);
  expect(state, "always as a POST", calls.every((call) => call.method === "POST"), true);
  expect(state, "with the pay token in the body and nothing else", calls.every((call) => call.body === JSON.stringify({ pay_token: PAY_TOKEN })), true);
  expect(state, "and never in its address", calls.filter((call) => call.url.includes(PAY_TOKEN)), []);
}

/**
 * A promise about the reading itself, as opposed to about the money.
 *
 * Only the backend settles an order, on a verified webhook, and it may not have
 * happened by the time any of these screens paints. **On six of the seven that
 * makes this sentence a lie**, and the run that expects it says so with
 * `claimsTheReading`; everywhere else its presence is the failure.
 */
const FULFILMENT_CLAIMS = /\breading is\b|\breading has\b|on its way to you|\bsent your reading\b|\byour reading\b/i;

/**
 * The received screen's heading, which since #51 is about the reading and no
 * longer about the payment.
 *
 * Read as a heading rather than as a substring of the page: it is what tells
 * `received` apart from the six states that must not say it, and the amount
 * label below carries the payment half of the same screen.
 */
const RECEIVED = /reading is on its way/i;

const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".otf": "font/otf", ".txt": "text/plain", ".ico": "image/x-icon",
  ".mp4": "video/mp4",
};

const server = createServer(async (req, res) => {
  let path = decodeURIComponent(req.url.split("?")[0]);

  if (path.endsWith("/")) path += "index.html";
  if (!extname(path)) path += "/index.html";

  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("Not in the export.");
  }
});

await new Promise((resolve) => server.listen(PORT, resolve));

const browser = await chromium.launch();
const failures = [];

function expect(state, what, actual, wanted) {
  const ok = JSON.stringify(actual) === JSON.stringify(wanted);
  if (!ok) failures.push(`${state}: ${what} was ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`);

  console.log(`  ${ok ? "✓" : "✗"} ${what}: ${JSON.stringify(actual)}`);
}

/** The API is on another origin, so a fulfilled answer needs the CORS headers. */
function api(body, status = 200) {
  return {
    status,
    contentType: "application/json",
    headers: {
      "Access-Control-Allow-Origin": `http://localhost:${PORT}`,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "Content-Type, Accept, X-XSRF-TOKEN",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    },
    body: JSON.stringify(body),
  };
}

/**
 * Pixels of scrollable document below the footer's own bottom edge.
 *
 * The reading backdrop is scoped to the page's own content and hangs below it
 * on purpose, so the observatory floor sits behind the footer.
 * `overflow-y-clip` on the site column is what stops that overhang lengthening
 * the document — the footer stops being the last thing on the page and the
 * scroll runs on into bare artwork below it.
 *
 * **Taken twice per run, and the first time is the one that matters.** The
 * state most likely to show this going wrong is the shortest, where the artwork
 * is taller than everything above it — and the shortest is `Checking`, which
 * exists only before the backend answers and is gone by the time the screen has
 * settled. A measurement taken once, at the end, would never see it.
 *
 * Under two pixels is sub-pixel rounding rather than an overhang. Anything more
 * is reported as itself, so a failure says how far the page runs on.
 */
async function scrollPastFooter(page) {
  return page.evaluate(() => {
    const footer = document.querySelector("footer");

    if (!footer) return "no footer";

    const below = Math.round(
      document.documentElement.scrollHeight - (footer.getBoundingClientRect().bottom + window.scrollY),
    );

    return below > 1 ? below : 0;
  });
}

const settledHeading = () => {
  const heading = document.querySelector("h1");

  return heading !== null && !/^Checking/.test(heading.textContent ?? "");
};

/**
 * Opens a page with a seeded tab, holds the backend's answer until the screen
 * has been read, then reads it again.
 *
 * `stored` is what the checkout button would have written before the browser left; `query`
 * is what Stripe puts in the address on the way back. Either can be absent,
 * which is how the arrival with nothing at all is told apart from the rest.
 */
async function drive(state, { stored, redeemed, query, answer, me = null, enter = refused, settle = 400, readWhileAsking = false, untilAsked = 0 }) {
  console.log(`\n${state}`);

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const visited = [];
  const asked = [];
  const entered = [];

  page.on("request", (request) => {
    visited.push(request.url());
    if (request.url().includes("/api/v1/orders/status")) asked.push(request.postData());
  });
  page.on("framenavigated", (frame) => visited.push(frame.url()));

  if (stored) {
    await page.addInitScript((value) => {
      sessionStorage.setItem("checkout", value);
    }, JSON.stringify(stored));
  }

  /*
    The redemption's own key, which is a second record rather than a second
    shape of the first: no money moves on that road, so there is nothing on it
    the two guards above could compare.
  */
  if (redeemed) {
    await page.addInitScript((value) => {
      sessionStorage.setItem("redemption", value);
    }, JSON.stringify(redeemed));
  }

  let release = () => {};
  const held = new Promise((resolve) => (release = resolve));

  /*
    Resolved the moment the backend is asked, which is the wallet road's answer
    to "when has the screen finished painting what it paints before it knows".
    On that road the answer is "nothing", so there is no heading change to wait
    for and waiting for one would wait out the hold below.
  */
  let sawRequest = () => {};
  const requested = new Promise((resolve) => (sawRequest = resolve));

  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill(api({}, 204)));
  await routeSession(page, { me, enter, entered });

  /*
    `answer` may be a function of how many times the backend has been asked,
    from 0. Written for #170's claim link runs, whose second ask was told
    something the first was not; kept because it costs nothing.
  */
  let asks = 0;

  await page.route("**/api/v1/orders/status", async (route) => {
    sawRequest();
    const n = asks++;
    await held;
    const reply = typeof answer === "function" ? answer(n) : answer;
    await route.fulfill(reply ?? api({ status: "succeeded" }));
  });

  const url = query ? `${PAGE}?${new URLSearchParams(query)}` : PAGE;

  await page.goto(url, { waitUntil: "domcontentloaded" });

  if (readWhileAsking) {
    /*
      The wallet road, where the correct first paint is the `Checking` heading
      the export already ships — so "not `Checking` any more" is a wait that
      only ever expires. What is waited for instead is the **request**: once the
      backend has been asked, everything the screen does before the answer has
      been done, and the short settle after it is the paint that would give a
      premature `received` away.
    */
    await requested;
    await page.waitForTimeout(200);
  } else {
    // Settled is "not the checking heading any more", which is a page-side fact
    // rather than a timeout.
    await page.waitForFunction(settledHeading, null, { timeout: 20000 }).catch(() => {});
  }

  const read = () => readScreen(page);

  /** What the customer sees while the backend is still being asked. */
  const painted = await read();
  const paintedOverhang = await scrollPastFooter(page);

  release();

  /*
    **Waited for by count, where a run says how many asks it expects**, #170.
    A fixed settle measured the machine as much as the screen: under load it
    read the page before a background ask had left. Capped, so a screen that
    never asks still fails on the count rather than hanging the run.
  */
  const deadline = Date.now() + 15000;
  while (asked.length < untilAsked && Date.now() < deadline) await page.waitForTimeout(100);

  // Long enough for the answer to land and the screen to correct itself, and
  // long enough that a screen which polled would have asked a second time.
  await page.waitForTimeout(settle);

  const shown = await read();
  const shownOverhang = await scrollPastFooter(page);
  const verifications = asked.length;
  // Before the reload below, which asks again on a pass screen.
  const enterCalls = [...entered];

  // The reload criterion, taken literally: the same address again, nothing
  // cleared in between, and the same words back.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(settledHeading, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(settle);

  const reloaded = await read();

  await page.close();

  return {
    painted,
    shown,
    reloaded,
    overhang: { painted: paintedOverhang, shown: shownOverhang },
    verifications,
    enterCalls,
    visited,
    stripeJs: visited.filter((url) => url.includes("js.stripe.com")),
  };
}

/** What one confirmation screen shows, as a run reads it. */
async function readScreen(page) {
  return {
    heading: (await page.locator(HEADING).first().innerText().catch(() => "")).trim(),
    text: (await page.locator("main").innerText().catch(() => "")).trim(),
    /*
      The night sky, read as a fact about the rendered page rather than about
      the source. It is one class on one element, so a state that lost its
      artwork — or a screen that grew a state outside the panel — shows up here
      and nowhere else.

      **`library`, not `reading`.** This screen drew `<ReadingBackdrop>` until
      the panel landed, and that backdrop is floor-anchored: above `lg` the
      observatory stands at the bottom of the page and nothing reaches the top,
      so a short centred panel left the masthead in a band of flat
      `--color-night`. The rotunda is top-anchored and reaches the header the
      way the Library, World Tarot and Viewing Room mastheads do. The selector
      follows the component; `Panel` in `CheckoutComplete.tsx` argues the swap.
    */
    sky: (await page.locator("main .page-atmosphere-library").count()) > 0,
    /** The One Card threshold (#205), which only a One Card purchase draws. */
    threshold: (await page.locator("main [data-threshold]").count()) > 0,
    /*
      Where this screen offers to send somebody next, as rendered.

      Added with the pass screen, which is the first state to offer two doors:
      every other one has a single BACK TO READINGS ghost button, so until now
      the destination was not a thing a run could get wrong. Read as hrefs
      rather than as labels because the label is the client's copy and may be
      reworded, while the address is the behaviour.
    */
    hrefs: await page.locator("main a[href]").evaluateAll((links) =>
      links.map((link) => new URL(link.href).pathname),
    ),
    /*
      The same links with their query strings, and the gold ones apart. Added
      with #170, whose criterion was **one** gold button, and kept for #185,
      whose SIGN IN TO ENTER carries its `next` in the query.
    */
    links: await page.locator("main a[href]").evaluateAll((links) =>
      links.map((link) => {
        const url = new URL(link.href);
        return { to: url.pathname + url.search, gold: link.classList.contains("btn-gold") };
      }),
    ),
  };
}

/**
 * `/me` and `/orders/enter`, faked on every run (#185), because the pass screen
 * asks both and a request left to the network would reach whatever the build
 * was pointed at. `me` is the customer `/me` answers, or `null` for a 401.
 * `enter` is one reply, or a function of how many times it has been asked from
 * 0, and `"abort"` is a network failure. `hold` is awaited before answering.
 */
async function routeSession(page, { me, enter, entered, hold = Promise.resolve() }) {
  await page.route("**/api/v1/me", (route) =>
    route.fulfill(me === null ? api({ message: "Unauthenticated." }, 401) : api(me)),
  );

  await page.route("**/api/v1/orders/enter", async (route) => {
    const request = route.request();

    // A CORS preflight, if the browser sends one, is not an ask.
    if (request.method() === "OPTIONS") return route.fulfill(api({}, 204));

    const n = entered.length;
    entered.push({ method: request.method(), url: request.url(), body: request.postData() });
    await hold;

    const reply = typeof enter === "function" ? enter(n) : enter;

    if (reply === "abort") return route.abort("failed");

    return route.fulfill(reply);
  });
}

/**
 * Drives a pass screen that may leave for the room (#185, branches 3, 4 and
 * 6), which `drive` cannot: its reload and its second read assume the screen
 * stays. `/orders/status` answers `succeeded` at once, so what is measured is
 * the entering alone.
 *
 * `holdEnter` keeps the first `/orders/enter` answer back until the screen has
 * been read, which is the "Taking you in" read. `fastForward` installs
 * Playwright's clock and jumps it past each retry delay, so thirty seconds of
 * 409s take none; `asks` is how many asks to wait for before reading.
 */
async function driveEntry(state, { stored, query, me = null, enter, holdEnter = false, fastForward = false, asks = 1 }) {
  console.log(`\n${state}`);

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const visited = [];
  const entered = [];

  page.on("request", (request) => visited.push(request.url()));
  page.on("framenavigated", (frame) => visited.push(frame.url()));

  await page.addInitScript((value) => {
    sessionStorage.setItem("checkout", value);
  }, JSON.stringify(stored));

  if (fastForward) await page.clock.install();

  let release = () => {};
  const held = holdEnter ? new Promise((resolve) => (release = resolve)) : Promise.resolve();

  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill(api({}, 204)));
  await page.route("**/api/v1/orders/status", (route) => route.fulfill(api({ status: "succeeded" })));
  await routeSession(page, { me, enter, entered, hold: held });

  await page.goto(`${PAGE}?${new URLSearchParams(query)}`, { waitUntil: "domcontentloaded" });
  const historyBefore = await page.evaluate(() => history.length);

  const until = async (count) => {
    const deadline = Date.now() + 20000;
    while (entered.length < count && Date.now() < deadline) {
      if (fastForward) await page.clock.fastForward(16000);
      await page.waitForTimeout(100);
    }
  };

  await until(1);

  let waiting = null;

  if (holdEnter) {
    // Everything the screen does before the answer has been done once it has asked.
    await page.waitForTimeout(300);
    waiting = await readScreen(page);
    release();
  }

  await until(asks);

  // Either the room, or a door on the pass screen; whichever comes first.
  await page
    .waitForFunction(
      () => location.pathname === "/viewing-room/" || document.querySelector("main a.btn-gold") !== null,
      null,
      { timeout: 20000 },
    )
    .catch(() => {});
  await page.waitForTimeout(400);

  const path = new URL(page.url()).pathname;
  const historyAfter = await page.evaluate(() => history.length);
  const shown = path === "/checkout/complete/" ? await readScreen(page) : null;
  const header = (await page.locator("header").first().innerText().catch(() => "")).trim();

  await page.close();

  return { waiting, shown, path, historyBefore, historyAfter, header, enterCalls: entered, visited };
}

const runs = [
  {
    state: "Back from Stripe having paid, which is the only way this address is reached",
    input: { stored: record(FIRST), query: { session_id: FIRST.sessionId } },
    claimsTheReading: true,
    assert: ({ painted, shown }) => {
      // The whole of "no spinner": the words are already true before anything
      // has been asked of anybody.
      expect("paid", "says the reading is on its way before the backend answers", RECEIVED.test(painted.heading), true);
      expect("paid", "and restates the amount from the record", /€49/.test(painted.text), true);
      expect("paid", "under the label the client wrote", /Payment received:/.test(painted.text), true);
      /*
        Read off the record's product key, which has survived the redirect since
        the record was written — the cancel-and-restore guard has needed it all
        along. A screen that hardcoded the name would pass this and fail the
        fallback run below.
      */
      expect("paid", "names the reading that was bought", /Month Ahead Reading/.test(painted.text), true);
      expect("paid", "and gives the delivery time with it", /within 24 hours/.test(painted.text), true);
      expect("paid", "and still says all of it once the backend has answered", RECEIVED.test(shown.heading), true);
      /*
        The account sentence is gone with the client's line, and the page must
        not have kept half of it: a password mentioned on a screen that no
        longer explains what the mail is for is worse than either version.
      */
      expect("paid", "points at the mail", /confirmation email is on its way/i.test(shown.text), true);
      expect("paid", "and offers no password", /password/i.test(shown.text), false);
      /*
        Rendered text, so a `text-transform` that swallowed the client's
        capitals would be caught here rather than in a screenshot.
      */
      expect("paid", "offers the way back in her capitals", /BACK TO READINGS/.test(shown.text), true);
    },
  },
  {
    state: "The backend disagrees — the payment is still processing",
    input: {
      stored: record(FIRST),
      query: { session_id: FIRST.sessionId },
      answer: api({ status: "processing" }),
    },
    assert: ({ painted, shown }) => {
      expect("processing", "paints received first, as every arrival does", RECEIVED.test(painted.heading), true);
      expect("processing", "then corrects itself", /going through/i.test(shown.heading), true);
      expect("processing", "and takes the promise back with it", RECEIVED.test(shown.heading), false);
    },
  },
  {
    state: "The backend disagrees harder — nothing was collected",
    input: {
      stored: record(FIRST),
      query: { session_id: FIRST.sessionId },
      answer: api({ status: "requires_payment_method" }),
    },
    assert: ({ painted, shown }) => {
      /*
        **The card road's optimism, measured at its most expensive.** Since #51
        the first paint is a promise about the reading, so a customer whose
        payment turns out to have collected nothing is told their reading is on
        its way and then told it is not — where before #51 they were told the
        same thing about their money.

        It is recorded here rather than fixed, and the two halves of why are
        both in `CheckoutComplete.tsx`: `success_url` is reached only after
        Stripe has taken the payment, so this run is an anomaly rather than a
        road anybody travels, and the alternative is a spinner in front of a
        payment that has already happened for every customer who is fine. What
        the fix would cost, and whether it is worth it, is the judgement on #51
        rather than a detail — and the way that goes wrong is silently, which is
        the one thing an assertion can prevent.
      */
      expect("unpaid", "promises the reading on the optimistic paint", FULFILMENT_CLAIMS.test(painted.text), true);
      expect("unpaid", "says no payment was taken", /no payment was taken/i.test(shown.heading), true);
      expect("unpaid", "says nothing has been charged", /nothing has been charged/i.test(shown.text), true);
      expect("unpaid", "and has taken the promise back with it", FULFILMENT_CLAIMS.test(shown.text), false);
    },
  },
  {
    state: "The backend cannot reach Stripe — a 503",
    input: {
      stored: record(FIRST),
      query: { session_id: FIRST.sessionId },
      answer: api({ message: "Stripe could not be reached." }, 503),
    },
    claimsTheReading: true,
    assert: ({ shown }) => {
      /*
        A 503 says nothing whatsoever about the payment, and the payment is one
        Stripe had already taken before it sent the customer here. Replacing
        `received` with a hedge on the strength of not knowing would be the
        worst of both.
      */
      expect("503", "the optimistic paint stands", RECEIVED.test(shown.heading), true);
      expect("503", "and nothing hedges", /could not check|cannot show/i.test(shown.text), false);
    },
  },
  {
    state: "A status this build has never heard of",
    input: {
      stored: record(FIRST),
      query: { session_id: FIRST.sessionId },
      answer: api({ status: "requires_something_stripe_adds_in_2027" }),
    },
    claimsTheReading: true,
    assert: ({ shown }) => {
      expect("unknown status", "the optimistic paint stands", RECEIVED.test(shown.heading), true);
    },
  },
  {
    state: "A typed address, with a record from a real purchase sitting in the tab",
    input: { stored: record(FIRST) },
    assert: ({ shown, verifications }) => {
      expect("typed", "does not error", shown.heading !== "", true);
      expect("typed", "does not read as a confirmation", /received|thank you/i.test(shown.text), false);
      expect("typed", "says plainly it cannot show the payment", /cannot show/i.test(shown.heading), true);
      // Nothing names a payment, so there is nothing to ask about. The pay
      // token in that record is not a reason to go looking.
      expect("typed", "and asks the backend nothing", verifications, 0);
    },
  },
  {
    state: "A second purchase in this tab, with the first purchase's address",
    input: {
      // The record is the second purchase; the URL is the first. This is the
      // back button pressed part-way through buying again.
      stored: record(SECOND),
      query: { session_id: FIRST.sessionId },
    },
    assert: ({ shown }) => {
      expect("two purchases", "shows nothing of the other purchase", /cannot show/i.test(shown.heading), true);
      expect("two purchases", "and never its amount", /€75/.test(shown.text), false);
    },
  },
  {
    state: "A reading whose page does not exist yet, bought by product key alone",
    /*
      `one-card` is in the backend's catalogue and has no `ReadingPage` here, so
      there is no name to look up. That is the ordinary case for a product the
      backend learns about before the site does, and the screen answers it with
      the product-neutral sentence rather than with a blank, a key, or the last
      name it happens to know.

      ~~`in-depth`~~ **until 3 September 2026**, when that reading got a page of
      its own (#60) and this run started proving the opposite of what it says:
      the key resolved, the screen named the product, and both assertions below
      inverted. It is the one run in this file whose subject is "a key this
      build has never drawn", so it goes stale every time the site draws one
      more — which is a reason to pick the key that is furthest from being
      drawn. ~~`one-card` is not sold on a page of its own and is not giftable,
      and the day it is, this run moves again.~~ **Moved 28 December 2026**
      (#205): `one-card` now lands on its own threshold, and FE #203 draws its
      page. Every key the backend sells today has a screen here, so the run
      names one it does not sell, `five-card`, which is exactly what the run is
      about: a product the backend learns of before the site does.
    */
    input: { stored: record(FIRST, "five-card"), query: { session_id: FIRST.sessionId } },
    claimsTheReading: true,
    assert: ({ shown }) => {
      expect("unsold reading", "still says the reading is on its way", RECEIVED.test(shown.heading), true);
      expect("unsold reading", "falls back to naming no product", /Your reading has been received/i.test(shown.text), true);
      expect("unsold reading", "and never renders the key itself", /five-card/i.test(shown.text), false);
      // The one name this build does know, on a screen that was not sold it.
      expect("unsold reading", "nor some other reading's name", /Month Ahead/i.test(shown.text), false);
    },
  },
  {
    state: "A Three Card Reading was bought, which shows exactly what it showed before the One Card threshold",
    /*
      #205's first box, from the other side: the threshold is One Card's alone,
      so a three-card buyer still gets the received panel, its amount, its
      steps and its one way back, and nothing of the threshold.
    */
    input: { stored: record(FIRST, "three-card"), query: { session_id: FIRST.sessionId } },
    claimsTheReading: true,
    assert: ({ painted, shown, verifications }) => {
      expect("three-card", "says the reading is on its way before the backend answers", RECEIVED.test(painted.heading), true);
      expect("three-card", "names the reading that was bought", /3 Card Reading/.test(shown.text), true);
      expect("three-card", "restates the amount", /€49/.test(shown.text), true);
      expect("three-card", "and draws no threshold", shown.threshold, false);
      expect("three-card", "offers BACK TO READINGS and no gold button", goldLinks(shown), []);
      expect("three-card", "and asks the backend once", verifications, 1);
    },
  },
  {
    state: "The Viewing Room pass was bought, which is not a reading and is not delivered, by somebody already signed in",
    /*
      **The run this screen was missing, and the gap was not theoretical.**

      `PaymentPanel` buys the pass through `ExpressCheckout` and
      `HostedCheckoutButton` — the reading pages' own two roads, reused because
      they take a product key and know nothing about readings — so a pass buyer
      landed on `received` like everybody else and was told their *reading* was
      on its way and would arrive *within 24 hours*. Neither is true of a pass:
      nothing is written, nothing is sent, and the access is already theirs.
      The product also has no `ReadingPage`, so `unnamedReading` named it
      "reading" into the bargain, and BACK TO READINGS was the only way on.

      `claimsTheReading: false` is the assertion that matters most here, and it
      is the file's own rule rather than a new one: this screen is on the side
      of the line that may not make the promise, and the shared check above
      proves it against every spelling in `FULFILMENT_CLAIMS`.
    */
    /*
      **Bought by somebody already signed in**, from 14 November 2026: #185's
      first branch. The masthead has a customer, so nothing is asked of
      `/orders/enter` and the door is ENTER THE VIEWING ROOM, as it always was.
      The signed-out buyer's screens are the runs after this one.
    */
    input: { stored: record(FIRST, "viewing-room-pass"), query: { session_id: FIRST.sessionId }, me: NEW_BUYER },
    claimsTheReading: false,
    assert: ({ painted, shown, enterCalls }) => {
      expect("pass", "says the pass is ready", /pass is ready/i.test(painted.heading), true);
      expect("pass", "and still does once the backend has answered", /pass is ready/i.test(shown.heading), true);
      // The card road's optimism applies here as it does to a reading: Stripe
      // reached `success_url`, so the money moved and the amount is restated.
      expect("pass", "restates the amount that was paid", /€49/.test(shown.text), true);
      expect("pass", "promises the access that was bought", /lifetime access/i.test(shown.text), true);
      /*
        The two falsehoods this run exists for. The delivery window belongs to
        a reading that gets written and sent; a pass is neither.
      */
      expect("pass", "never promises delivery within 24 hours", /24 hours/i.test(shown.text), false);
      expect("pass", "and never renders the key itself", /viewing-room-pass/i.test(shown.text), false);
      /*
        The next steps are the backend's own behaviour: `API_CONTRACT.md`
        sends the set-password ~~claim mail~~ welcome email (from 24 November
        2026, backend #135) only for an order granting Viewing Room access, so
        this is the one screen that can state it.
      */
      expect("pass", "tells them to expect the welcome email", /welcome email with a secure link to set your password/i.test(shown.text), true);
      // The door. A reading cannot be opened here and a pass can.
      expect("pass", "offers ENTER THE VIEWING ROOM as the one gold button", goldLinks(shown), ["/viewing-room/"]);
      expect("pass", "in the client's capitals", /ENTER THE VIEWING ROOM/.test(shown.text), true);
      expect("pass", "and keeps readings as the quiet second", shown.hrefs.includes("/readings/"), true);
      // #185, branch 1: already signed in, so no call at all.
      expect("pass", "and asks /orders/enter nothing", enterCalls.length, 0);
    },
  },
  /*
    ~~Seven #170 claim link runs: `ready`, `not_yet` then `ready`, `not_yet`
    for good, `none`, a 503, a `ready` that was not whole, and the wallet's
    `ready`~~. Retired 14 November 2026 with the claim link (#185). What
    follows are the signed-out pass buyer's screens that stay on this page;
    the ones that leave it for the room are `entryRuns`, below the loop.
  */
  ...[
    ["403", refused()],
    ["404", { ...api({}, 404), body: "" }],
    ["429", api({ message: "Too Many Attempts." }, 429)],
    ["a network failure", "abort"],
  ].map(([kind, reply]) => ({
    state: `A signed-out pass buyer the backend will not take in: ${kind}`,
    input: { stored: record(FIRST, "viewing-room-pass"), query: { session_id: FIRST.sessionId }, enter: reply },
    claimsTheReading: false,
    enters: 1,
    assert: ({ painted, shown, enterCalls }) => {
      /*
        **Branch 6 on the card road's first paint**: the status answer is held
        here, so this read is the pass screen before anything has been asked
        about entering. `received` is already true and the door is not.
      */
      expect(`enter ${kind}, before the answer`, "says the pass is ready", /pass is ready/i.test(painted.heading), true);
      expectTakingYouIn(`enter ${kind}, before the answer`, painted);
      // Branch 5, then branch 2's one POST.
      expectSignInToEnter(`enter ${kind}`, shown);
      expectEnterCalls(`enter ${kind}`, enterCalls, 1);
    },
  })),
  {
    state: "A signed-out pass buyer whose status call fails",
    /*
      The card road's pass screen stands on a 503, and a failed status ask says
      nothing about entering, so `/orders/enter` is asked all the same.
    */
    input: {
      stored: record(FIRST, "viewing-room-pass"),
      query: { session_id: FIRST.sessionId },
      answer: api({ message: "Stripe could not be reached." }, 503),
    },
    claimsTheReading: false,
    enters: 1,
    assert: ({ shown, enterCalls }) => {
      expectSignInToEnter("status fails", shown);
      expectEnterCalls("status fails", enterCalls, 1);
    },
  },
  {
    state: "A signed-out pass buyer whose payment collected nothing",
    input: {
      stored: record(FIRST, "viewing-room-pass"),
      query: { session_id: FIRST.sessionId },
      answer: api({ status: "requires_payment_method" }),
    },
    claimsTheReading: false,
    assert: ({ shown, enterCalls }) => {
      // Corrected away from the pass screen, so there is nothing to enter from.
      expect("pass unpaid", "says no payment was taken", /no payment was taken/i.test(shown.heading), true);
      expect("pass unpaid", "and asks /orders/enter nothing", enterCalls.length, 0);
      expect("pass unpaid", "nor offers any door to the room", goldLinks(shown), []);
    },
  },
  {
    state: "A pass bought by wallet, by a buyer the backend will not take in",
    input: {
      stored: { ...walletRecord(WALLET_FIRST), productKey: "viewing-room-pass" },
      query: walletQuery(WALLET_FIRST, "succeeded"),
      readWhileAsking: true,
    },
    claimsTheReading: false,
    enters: 1,
    assert: ({ painted, shown, enterCalls }) => {
      // The wallet road asks before it says anything, and asks nothing about entering first.
      expect("wallet pass refused", "says nothing before the backend answers", /Checking/i.test(painted.heading), true);
      expect("wallet pass refused", "and offers no door while it waits", goldLinks(painted), []);
      expectSignInToEnter("wallet pass refused", shown);
      expectEnterCalls("wallet pass refused", enterCalls, 1);
    },
  },
  {
    state: "A reading bought, by a signed-out buyer",
    input: { stored: record(FIRST), query: { session_id: FIRST.sessionId }, enter: () => api(NEW_BUYER) },
    claimsTheReading: true,
    assert: ({ shown }) => {
      expect("reading, signed out", "still says the reading is on its way", RECEIVED.test(shown.heading), true);
      expect("reading, signed out", "and offers no password", /password/i.test(shown.text), false);
      expect("reading, signed out", "nor says it is taking anybody in", /Taking you in/i.test(shown.text), false);
    },
  },
  {
    state: "A gift bought, by a signed-out buyer",
    input: { stored: giftRecord(FIRST), query: { session_id: FIRST.sessionId }, enter: () => api(NEW_BUYER) },
    claimsTheReading: false,
    assert: ({ shown }) => {
      expect("gift, signed out", "offers no password", /password/i.test(shown.text), false);
      expect("gift, signed out", "nor says it is taking anybody in", /Taking you in/i.test(shown.text), false);
    },
  },
  {
    state: "A gift was bought, so there is no reading on its way to anybody",
    input: { stored: giftRecord(FIRST), query: { session_id: FIRST.sessionId } },
    /*
      **The one `received` screen that may not make the promise**, which is why
      this run sits on the same side of the line as the six that report
      unfinished money. A gift is not a reading until somebody redeems it: the
      recipient has asked nothing, nothing is being written, and a screen saying
      otherwise would be promising delivery of a thing that does not exist. See
      `giftReceived` in `content/checkout.ts`.
    */
    assert: ({ painted, shown }) => {
      expect("gift", "says the gift is on its way", /gift is on its way/i.test(painted.heading), true);
      /*
        Read on the optimistic paint as well as after the answer, because the
        card road paints before it asks and a gift screen that only became a
        gift screen on verification would show a buyer the wrong sentence first.
      */
      expect("gift", "before the backend answers, as every card arrival does", /has been received/i.test(painted.text), false);
      expect("gift", "names the address it went to", /alice@example\.com/.test(shown.text), true);
      /*
        The address on the record's own field, never one found in a question.
        They are two different addresses in this run precisely so that a screen
        parsing the prose would fail here rather than pass by luck — which
        matters more now than it did: a gift record written since 3 September
        2026 has no question on it, so a screen that read one would be reading
        a record from before the present had a field of its own.
      */
      expect("gift", "and not one found in the question", /somebody-elses@example\.com/.test(shown.text), false);
      expect("gift", "restates the amount that was paid", /€49/.test(shown.text), true);
      expect("gift", "under the label the client wrote", /Payment received:/.test(shown.text), true);
      // The reading that was gifted is on the record, and naming it here would
      // be the promise this screen exists to avoid making.
      expect("gift", "names no reading at all", /Month Ahead Reading/.test(shown.text), false);
      expect("gift", "and quotes no delivery window", /within 24 hours/.test(shown.text), false);
    },
  },
  {
    state: "A gift bought before the recipient was kept on the record",
    /*
      A record written by an older build, which is the ordinary way this field
      is missing; a gift order placed with the address blank is the other, and
      `orderFormAccepts` refuses that at the press. Either way the screen says
      exactly as much as it knows rather than naming an address it does not
      have.
    */
    input: { stored: giftRecord(FIRST, null), query: { session_id: FIRST.sessionId } },
    assert: ({ shown }) => {
      expect("gift, no address", "still says the gift is on its way", /gift is on its way/i.test(shown.heading), true);
      expect("gift, no address", "and says only what it knows", /the address you gave/i.test(shown.text), true);
      expect("gift, no address", "naming no address of its own", /@example\.com/.test(shown.text), false);
    },
  },
  {
    state: "A gift whose payment collected nothing",
    input: {
      stored: giftRecord(FIRST),
      query: { session_id: FIRST.sessionId },
      answer: api({ status: "requires_payment_method" }),
    },
    assert: ({ shown }) => {
      /*
        **The other six states are untouched by gifting**, and this is where
        that is measured. A screen that hedges about a payment has nothing to
        add about who a present went to, so `unpaid` says what it has always
        said and names nobody.
      */
      expect("gift unpaid", "says no payment was taken", /no payment was taken/i.test(shown.heading), true);
      expect("gift unpaid", "says nothing has been charged", /nothing has been charged/i.test(shown.text), true);
      expect("gift unpaid", "and names no recipient on a screen about money", /alice@example\.com/.test(shown.text), false);
    },
  },
  /*
    ## The wallet road

    Everything from here down lands on `return_url` rather than `success_url`,
    and the difference between those two addresses is the whole reason these
    runs exist. See the header.
  */
  {
    state: "Back from a wallet payment, on an address that is reached whatever happened",
    input: {
      stored: walletRecord(WALLET_FIRST),
      query: walletQuery(WALLET_FIRST, "succeeded"),
      readWhileAsking: true,
    },
    claimsTheReading: true,
    assert: ({ painted, shown, verifications }) => {
      /*
        The assertion this whole road exists for, and the inverse of the card
        road's first one. Read after the backend has been asked and before it
        has answered: at that instant the screen knows nothing, and a screen
        that has painted a green tick has painted it on the strength of a
        redirect that happens to failed payments too.
      */
      expect("wallet paid", "says nothing until the backend has answered", /^Checking/.test(painted.heading), true);
      expect("wallet paid", "and paints no receipt on the strength of the redirect", /has been received/i.test(painted.text), false);
      /*
        Since #51 the received screen promises the reading as well as the money,
        which makes this road's silence the more valuable of the two: the
        premature paint it must never make is now a promise about a reading, to
        somebody a declined wallet card charged nothing.
      */
      expect("wallet paid", "nor any promise about the reading", FULFILMENT_CLAIMS.test(painted.text), false);
      expect("wallet paid", "nor the amount it is holding in the record", /€49/.test(painted.text), false);
      expect("wallet paid", "then says the reading is on its way", RECEIVED.test(shown.heading), true);
      expect("wallet paid", "and names it from the record it held across the redirect", /Month Ahead Reading/.test(shown.text), true);
      expect("wallet paid", "and restates the amount from the record", /€49/.test(shown.text), true);
      expect("wallet paid", "having asked exactly once", verifications, 1);
    },
  },
  {
    state: "Stripe's redirect says failed and our backend says succeeded",
    input: {
      stored: walletRecord(WALLET_FIRST),
      query: walletQuery(WALLET_FIRST, "failed"),
      readWhileAsking: true,
    },
    claimsTheReading: true,
    assert: ({ shown }) => {
      /*
        `redirect_status` is Stripe telling the browser what it thinks happened.
        The backend is the party that settles the order, and it is the only one
        this screen trusts about money — so a disagreement is resolved in its
        favour, in the direction that is easy to get wrong by reading the
        address because the address is right there.
      */
      expect("wallet redirect", "believes the backend rather than the address", RECEIVED.test(shown.heading), true);
    },
  },
  {
    state: "A wallet card declined — the backend says nothing was collected",
    input: {
      stored: walletRecord(WALLET_FIRST),
      query: walletQuery(WALLET_FIRST, "failed"),
      answer: api({ status: "requires_payment_method" }),
      readWhileAsking: true,
    },
    assert: ({ painted, shown }) => {
      // The customer this road's caution is for: charged nothing, and never
      // shown a word suggesting otherwise, not even for the half second the
      // card road would have.
      expect("wallet declined", "showed no receipt on the way past", /has been received/i.test(painted.text), false);
      expect("wallet declined", "and no promise about a reading either", FULFILMENT_CLAIMS.test(painted.text), false);
      expect("wallet declined", "says no payment was taken", /no payment was taken/i.test(shown.heading), true);
      expect("wallet declined", "and says nothing has been charged", /nothing has been charged/i.test(shown.text), true);
    },
  },
  {
    state: "The backend cannot reach Stripe — a 503, on the road with nothing to stand on",
    input: {
      stored: walletRecord(WALLET_FIRST),
      query: walletQuery(WALLET_FIRST, "succeeded"),
      answer: api({ message: "Stripe could not be reached." }, 503),
      readWhileAsking: true,
    },
    assert: ({ shown }) => {
      /*
        The one asymmetry on this screen, measured. The card road stands its
        ground on a 503 because it already has something true on screen; this
        road has painted nothing, so it has nothing to stand on and hedges
        instead. Both are the same rule — never say more than is known — and
        they produce opposite screens.
      */
      expect("wallet 503", "says it could not check the payment", /could not check your payment/i.test(shown.heading), true);
      expect("wallet 503", "and that this says nothing about whether you were charged", /says nothing about whether you were charged/i.test(shown.text), true);
      expect("wallet 503", "and claims no receipt", /has been received/i.test(shown.text), false);
    },
  },
  {
    state: "A status this build has never heard of, on the road that cannot assume",
    input: {
      stored: walletRecord(WALLET_FIRST),
      query: walletQuery(WALLET_FIRST, "succeeded"),
      answer: api({ status: "requires_something_stripe_adds_in_2027" }),
      readWhileAsking: true,
    },
    assert: ({ shown }) => {
      /*
        The card road leaves its true screen alone here. This road has no screen
        to leave alone, so the unrecognised status is mapped like any other
        unfinished one: not finished, nothing charged yet, and no claim either
        way.
      */
      expect("wallet unknown status", "says the payment is not finished", /payment is not finished/i.test(shown.heading), true);
      expect("wallet unknown status", "and never that it was received", /has been received/i.test(shown.text), false);
    },
  },
  {
    state: "A second wallet payment in this tab, with the first one's address",
    input: {
      stored: walletRecord(WALLET_SECOND),
      query: walletQuery(WALLET_FIRST, "succeeded"),
    },
    assert: ({ shown, verifications }) => {
      expect("two wallet payments", "shows nothing of the other payment", /cannot show/i.test(shown.heading), true);
      expect("two wallet payments", "and never its amount", /€75/.test(shown.text), false);
      expect("two wallet payments", "and asks the backend nothing", verifications, 0);
    },
  },
  {
    state: "A wallet address, with a card purchase's record in the tab",
    input: { stored: record(FIRST), query: walletQuery(WALLET_FIRST, "succeeded") },
    assert: ({ shown, verifications }) => {
      /*
        The two guards refusing each other's records, which is what having two
        of them buys. A card record has no client secret to derive an intent id
        from, so there is no comparison to make and nothing to show — rather
        than a comparison against a field that happens to be absent.
      */
      expect("card record, wallet address", "refuses the other road's record", /cannot show/i.test(shown.heading), true);
      expect("card record, wallet address", "and never its amount", /€49/.test(shown.text), false);
      expect("card record, wallet address", "and asks the backend nothing", verifications, 0);
    },
  },
  {
    state: "A card address, with a wallet payment's record in the tab",
    input: { stored: walletRecord(WALLET_FIRST), query: { session_id: FIRST.sessionId } },
    assert: ({ shown, verifications }) => {
      expect("wallet record, card address", "refuses the other road's record", /cannot show/i.test(shown.heading), true);
      expect("wallet record, card address", "and asks the backend nothing", verifications, 0);
    },
  },
  {
    state: "A gift bought with a wallet, on the road that paints nothing first",
    input: {
      stored: { ...walletRecord(WALLET_FIRST), gift: true, giftRecipient: "alice@example.com" },
      query: walletQuery(WALLET_FIRST, "succeeded"),
      readWhileAsking: true,
    },
    assert: ({ painted, shown }) => {
      // The two records are built separately in `lib/buy.ts`, which is why the
      // gift screen is proved on both roads rather than on the one that was
      // convenient to write.
      expect("wallet gift", "says nothing until the backend has answered", /^Checking/.test(painted.heading), true);
      expect("wallet gift", "then says the gift is on its way", /gift is on its way/i.test(shown.heading), true);
      expect("wallet gift", "and names the address it went to", /alice@example\.com/.test(shown.text), true);
    },
  },
  /*
    ## The redemption road

    No payment, no record of one, and nothing asked of the backend. See the
    header: what these four runs measure is mostly what is absent.
  */
  {
    state: "A gift redeemed, which is a road with no payment on it at all",
    input: { redeemed: redemption(), query: { redeemed: REDEEMED_ID } },
    /*
      **It may promise the reading**, and it is the one gift surface that may:
      the querent has asked, the reading exists as a row and Jennifer has been
      told. The gift *buyer*'s screen above promises nothing for the opposite
      reason — at that moment nobody has asked anything.
    */
    claimsTheReading: true,
    assert: ({ shown, verifications }) => {
      expect("redeemed", "says the reading is on its way", RECEIVED.test(shown.heading), true);
      /*
        The four things the querent is owed, which are the four the panel on
        `/redeem/` used to draw. The reading is named from the **product key**
        on the record through `readingPageFor`, exactly as the card road names
        what was bought.
      */
      expect("redeemed", "names the reading it was for", /Month Ahead Reading/.test(shown.text), true);
      expect("redeemed", "names where the reading goes", /sam@example\.com/.test(shown.text), true);
      expect("redeemed", "reads the question back", /What should I focus on this month\?/.test(shown.text), true);
      /*
        Stated as a property of the reading rather than as a promise this screen
        makes — the rule for anything shown against `asked_at`, which is on the
        record for exactly that reason. The promise is made once, in the mail.
      */
      expect("redeemed", "states the reading's delivery window", /within 24 hours/.test(shown.text), true);
      /*
        **And asks nothing.** `POST /orders/status` reports a payment, and the
        payment behind a redeemed gift happened months earlier to somebody else.
        `API_CONTRACT.md` says so in as many words.
      */
      expect("redeemed", "asks the backend nothing", verifications, 0);
      // No money moved here, so there is no amount and no label for one.
      expect("redeemed", "restates no amount", /€|\$|£/.test(shown.text), false);
      expect("redeemed", "under no payment label", /Payment received:/.test(shown.text), false);
      /*
        And none of the seven payment screens is reachable from it. A querent
        told "no payment was taken" would be told something true about a
        payment they never made and false about their reading.
      */
      expect(
        "redeemed",
        "and none of the payment screens is reachable",
        /no payment was taken|going through|is not finished|cannot show your payment|could not check your payment/i.test(shown.text),
        false,
      );
    },
  },
  {
    state: "A redemption whose reading this build has drawn no page for",
    /*
      `one-card` is in the backend's catalogue and has no `ReadingPage` here —
      the same key the unsold-reading run above uses, and the same fallback at
      the other end of the record. It is not giftable today, which makes this
      the state a *withdrawn* product reaches: a code for one still redeems,
      because the person paid.
    */
    input: { redeemed: redemption({ productKey: "one-card" }), query: { redeemed: REDEEMED_ID } },
    claimsTheReading: true,
    assert: ({ shown }) => {
      expect("redeemed, no page", "still says the reading is on its way", RECEIVED.test(shown.heading), true);
      expect("redeemed, no page", "falls back to naming no reading", /Your reading is being written/i.test(shown.text), true);
      expect("redeemed, no page", "never renders the key itself", /one-card/i.test(shown.text), false);
      expect("redeemed, no page", "nor some other reading's name", /Month Ahead/i.test(shown.text), false);
      // No page here means no delivery line to state, and a window stated
      // without one would be this screen inventing a promise.
      expect("redeemed, no page", "and states no window it has no line for", /within 24 hours/.test(shown.text), false);
      // What it does still say is where the reading goes, which is on the
      // record rather than on any page.
      expect("redeemed, no page", "and still names the address", /sam@example\.com/.test(shown.text), true);
    },
  },
  {
    state: "A redemption handle this tab has no record for",
    /*
      `sessionStorage` dies with the tab: a reload is fine, a link opened
      somewhere else is not. This is the road's `unknown`, and it is a screen of
      its own because `unknownBody` sends a customer to look for a **receipt** —
      and nobody sent a querent one. Nobody took their money.
    */
    input: { query: { redeemed: REDEEMED_ID } },
    assert: ({ shown, verifications }) => {
      expect("lost redemption", "says plainly it cannot show the redemption", /cannot show you this redemption/i.test(shown.heading), true);
      expect("lost redemption", "points at the mail, which is the record that counts here", /email confirming it is on its way/i.test(shown.text), true);
      expect("lost redemption", "and never at a receipt they were never sent", /receipt/i.test(shown.text), false);
      // It knows nothing, so it claims nothing: not that a code was spent, and
      // not that a reading is being written.
      expect("lost redemption", "claims no reading", /is being written/i.test(shown.text), false);
      expect("lost redemption", "and asks the backend nothing", verifications, 0);
    },
  },
  {
    state: "A second gift redeemed in this tab, with the first one's address",
    /*
      The third guard, doing what the two above it do: a record naming a
      different redemption than the address does describes some other
      redemption, and none of it may be shown. What that would cost here is one
      querent's question and address on another's screen.
    */
    input: { redeemed: redemption({ id: "the-second-redemption" }), query: { redeemed: REDEEMED_ID } },
    assert: ({ shown }) => {
      expect("two redemptions", "shows nothing of the other redemption", /cannot show you this redemption/i.test(shown.heading), true);
      expect("two redemptions", "and neither its question", /What should I focus on this month\?/.test(shown.text), false);
      expect("two redemptions", "nor the address it goes to", /sam@example\.com/.test(shown.text), false);
    },
  },
  {
    state: "Paid in a tab that could not keep the record",
    input: { query: { session_id: FIRST.sessionId } },
    assert: ({ shown }) => {
      /*
        Storage off, or the address opened somewhere else. There is no pay
        token, so there is nothing to ask and no amount to restate — and the
        receipt is the record that counts, which is what this copy says.
      */
      expect("no record", "is honest rather than broken", /cannot show/i.test(shown.heading), true);
      expect("no record", "and points at the receipt", /receipt/i.test(shown.text), true);
    },
  },
];

for (const run of runs) {
  const result = await drive(run.state, run.input);

  run.assert(result);

  expect(run.state, "says the same thing after a reload", result.reloaded, result.shown);
  /*
    #185: only a pass screen asks to enter, and only for a signed-out buyer.
    Every other run, readings, gifts, redemptions and the six unfinished-money
    screens, must ask nothing, which is counted here rather than trusted.
  */
  expect(run.state, "asks /orders/enter only from a signed-out pass screen", result.enterCalls.length, run.enters ?? 0);
  /*
    The ground the screen stands on, on both reads. `/redeem/` stands under the
    reading pages' own night sky and this address is the one a customer reaches
    straight from a payment, so it stands under the same one — including on the
    wallet road, where the first paint is the `Checking` screen and is the only
    thing a customer sees for as long as the backend takes to answer.
  */
  expect(run.state, "stands under the reading sky before the backend answers", result.painted.sky, true);
  expect(run.state, "and still does once it has", result.shown.sky, true);
  /*
    Both moments, because the short screen only exists at the first one. On the
    wallet road that is `Checking`, which is a heading and nothing else — the
    least content this address ever has under the tallest the artwork ever is.
  */
  expect(run.state, "ends the document at the footer rather than in bare artwork", result.overhang.painted, 0);
  expect(run.state, "and still does with a full screen of words on it", result.overhang.shown, 0);
  /*
    The rule this file has always carried, now with a side. Six of the seven
    payment states may not promise the reading — four of them say no money was
    taken — and the seventh is required to, because the client took that promise
    on herself. A run that stops declaring which it is fails on whichever half
    it lands the wrong side of.

    **The redemption road is inside the rule and on the other side of it**, from
    #82: a querent who has asked is owed the promise, because the reading exists
    as a row and Jennifer has been told. What is not owed it is the screen
    reached by a handle with no record, which knows of no redemption at all. So
    the declaration is per run rather than per road, and it always was.
  */
  if (run.claimsTheReading) {
    expect(run.state, "promises the reading, which only a received or redeemed screen may", FULFILMENT_CLAIMS.test(result.shown.text), true);
  } else {
    expect(run.state, "never claims a reading is on its way", FULFILMENT_CLAIMS.test(result.shown.text), false);
  }
  expect(
    run.state,
    "puts the pay token in no address the browser visits",
    result.visited.filter((url) => url.includes(PAY_TOKEN)),
    [],
  );
  /*
    Stripe.js is not loaded on this road. The confirmation was its other caller
    on the reading page's side of the flow, and a request to js.stripe.com
    appearing here again is the same accident `check:panel` watches for.
  */
  expect(run.state, "asks js.stripe.com for nothing", result.stripeJs, []);
}

/*
  ## The pass screens that leave for the room, #185

  Branches 3, 4 and 6, driven by `driveEntry` because a 200 replaces this
  address with `/viewing-room/`, and there is then no confirmation to reload
  or read again.
*/
const passRecord = record(FIRST, "viewing-room-pass");
const cardQuery = { session_id: FIRST.sessionId };

/** A 200 that lands in the room, by `replace`: `history.length` does not grow. */
function expectInTheRoom(state, result) {
  expect(state, "ends in the Viewing Room", result.path, "/viewing-room/");
  expect(state, "by replacing the address, so Back does not return to the confirmation", result.historyAfter, result.historyBefore);
  expect(state, "with the masthead showing the customer it answered", result.header.includes(NEW_BUYER.email), true);
}

const entryRuns = [
  {
    state: "A signed-out pass buyer the backend takes in at once",
    input: { stored: passRecord, query: cardQuery, enter: () => api(NEW_BUYER) },
    assert: (result) => {
      expectInTheRoom("entered", result);
      expectEnterCalls("entered", result.enterCalls, 1);
      expect("entered", "and sends the enter request to the API's own address", result.enterCalls[0]?.url.endsWith("/api/v1/orders/enter"), true);
    },
  },
  {
    state: "A signed-out pass buyer, paid by wallet, taken in at once",
    input: {
      stored: { ...walletRecord(WALLET_FIRST), productKey: "viewing-room-pass" },
      query: walletQuery(WALLET_FIRST, "succeeded"),
      enter: () => api(NEW_BUYER),
    },
    assert: (result) => {
      expectInTheRoom("wallet entered", result);
      expectEnterCalls("wallet entered", result.enterCalls, 1);
    },
  },
  {
    state: "A signed-out pass buyer who arrives before the webhook: 409, then 200",
    input: {
      stored: passRecord,
      query: cardQuery,
      enter: (n) => (n === 0 ? api({ message: "Not settled yet." }, 409) : api(NEW_BUYER)),
      asks: 2,
    },
    assert: (result) => {
      expectInTheRoom("409 then 200", result);
      expectEnterCalls("409 then 200", result.enterCalls, 2);
    },
  },
  {
    state: "A signed-out pass buyer whose order never settles in thirty seconds",
    input: {
      stored: passRecord,
      query: cardQuery,
      enter: () => api({ message: "Not settled yet." }, 409),
      fastForward: true,
      // The first ask and one after each of the five delays.
      asks: 6,
    },
    assert: (result) => {
      expect("409 exhausted", "stays on the confirmation", result.path, "/checkout/complete/");
      if (result.shown) expectSignInToEnter("409 exhausted", result.shown);
      expectEnterCalls("409 exhausted", result.enterCalls, 6);
    },
  },
  {
    state: "A signed-out pass buyer, read while the backend is deciding",
    input: { stored: passRecord, query: cardQuery, enter: () => api(NEW_BUYER), holdEnter: true },
    assert: (result) => {
      expect("taking you in", "is the pass screen", /pass is ready/i.test(result.waiting?.heading ?? ""), true);
      expectTakingYouIn("taking you in", result.waiting);
      expectInTheRoom("taking you in, then", result);
      expectEnterCalls("taking you in", result.enterCalls, 1);
    },
  },
];

for (const run of entryRuns) {
  const result = await driveEntry(run.state, run.input);

  run.assert(result);

  expect(
    run.state,
    "puts the pay token in no address the browser visits",
    result.visited.filter((url) => url.includes(PAY_TOKEN)),
    [],
  );
}

/*
  ## The One Card threshold, #205

  A One Card buyer's `received` is the prototype's "Arrive" scene, whose gold
  button opens the reading link `POST /orders/status` answers once the order
  is settled (`reading_url`, backend #146). Until then the button is disabled;
  after thirty seconds with no link the email line replaces it. These runs
  answer `reading_url` as the contract allows: null then a link, null for good,
  a link at once, and a 503 on the way. The thirty seconds are fast-forwarded
  with Playwright's clock, as the entry runs do, so nothing in the screen's own
  timing is shortened for the check.

  Each run also reads the threshold at 390px as well as 1440px, for overflow,
  and fails on any console error or warning.
*/
const READING_LINK = `http://localhost:${PORT}/your-reading/#the-reading-links-own-token`;
const oneCardRecord = record(FIRST, "one-card");
const noLinkYet = () => api({ status: "succeeded", reading_url: null });
const linked = () => api({ status: "succeeded", reading_url: READING_LINK });

/** What the threshold shows, as a buyer reads it. */
async function readThreshold(page) {
  const scope = page.locator("main [data-threshold]");

  return {
    threshold: (await scope.count()) > 0,
    heading: (await page.locator(HEADING).first().innerText().catch(() => "")).trim().replace(/\s+/g, " "),
    text: (await page.locator("main").innerText().catch(() => "")).trim(),
    button: await scope.locator("button").evaluateAll((buttons) =>
      buttons.map((button) => ({ text: button.innerText.trim(), disabled: button.disabled })),
    ),
    links: await scope.locator("a").evaluateAll((links) =>
      links.map((link) => ({
        href: link.href,
        text: link.innerText.trim(),
        target: link.getAttribute("target"),
        gold: link.classList.contains("btn-gold"),
      })),
    ),
    email: (await scope.locator("[data-threshold-email]").count()) > 0,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  };
}

/**
 * Opens a One Card confirmation with Playwright's clock installed, holds the
 * first status answer until the screen has been read once, then fast-forwards
 * until `asks` status requests have been made, and reads it again.
 *
 * `answer` is a function of how many times `/orders/status` has been asked,
 * from 0. `readWhileAsking` is the wallet road's first read, as in `drive`.
 */
async function driveThreshold(state, { stored, query, answer, width = 1440, asks = 1, readWhileAsking = false }) {
  console.log(`\n${state} (${width}px)`);

  const page = await browser.newPage({ viewport: { width, height: width < 640 ? 844 : 900 } });
  const visited = [];
  const statusBodies = [];
  const consoleProblems = [];

  page.on("request", (request) => {
    visited.push(request.url());
    if (request.url().includes("/api/v1/orders/status")) statusBodies.push(request.postData());
  });
  page.on("framenavigated", (frame) => visited.push(frame.url()));
  page.on("console", (message) => {
    if (message.type() !== "error" && message.type() !== "warning") return;
    /*
      The two expected lines, both the browser's own report of a status the
      run chose: it logs every 4xx and 5xx resource, `/me` answers a signed-out
      buyer 401 by contract, and one run answers `/orders/status` a 503 on
      purpose. Matched by the resource's own address, so the same status from
      anywhere else, or anything the page itself logs, still fails.
    */
    const from = message.location().url;
    if (/^Failed to load resource/.test(message.text()) && (from.endsWith("/api/v1/me") || from.endsWith("/api/v1/orders/status"))) return;
    consoleProblems.push(message.text());
  });
  page.on("pageerror", (error) => consoleProblems.push(String(error)));

  await page.addInitScript((value) => {
    sessionStorage.setItem("checkout", value);
  }, JSON.stringify(stored));

  await page.clock.install();

  /*
    The catalogue, which the confirmation asks for a product's live name. Left
    to the network it would reach whatever the build points at and log that
    origin's CORS refusal, which is not the threshold's console.
  */
  await page.route(/\/api\/v1\/[a-z]{2}\/products(\?|$)/, (route) => route.fulfill(api({ data: [] })));
  // The masthead's two controls, faked for the same reason, as `check:currency` answers them.
  await page.route("**/api/v1/currencies", (route) =>
    route.fulfill(api({ available: [{ code: "EUR", symbol: "€" }], detected: "EUR" })),
  );
  await page.route("**/api/v1/languages", (route) =>
    route.fulfill(api([{ code: "en", label: "English", native_name: "English" }])),
  );
  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill(api({}, 204)));
  await routeSession(page, { me: null, enter: refused, entered: [] });

  let release = () => {};
  const held = new Promise((resolve) => (release = resolve));
  let sawRequest = () => {};
  const requested = new Promise((resolve) => (sawRequest = resolve));
  let asked = 0;

  await page.route("**/api/v1/orders/status", async (route) => {
    sawRequest();
    const n = asked++;
    await held;
    await route.fulfill(answer(n));
  });

  await page.goto(`${PAGE}?${new URLSearchParams(query)}`, { waitUntil: "domcontentloaded" });

  if (readWhileAsking) {
    await requested;
    await page.waitForTimeout(200);
  } else {
    await page.waitForFunction(settledHeading, null, { timeout: 20000 }).catch(() => {});
    // The stage is measured after the first paint, so give the deck a frame.
    await page.waitForTimeout(200);
  }

  /** Before the backend has answered anything. */
  const painted = await readThreshold(page);

  release();

  const deadline = Date.now() + 20000;
  while (asked < asks && Date.now() < deadline) {
    await page.clock.fastForward(16000);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(400);

  const shown = await readThreshold(page);

  // A minute more on the clock: a screen that kept asking would ask again.
  await page.clock.fastForward(60000);
  await page.waitForTimeout(300);
  const asksAtTheEnd = asked;

  /*
    The button, pressed: the reading opens in this tab, and nothing else does.
    The export has no `/your-reading/` on this branch (FE #204 draws it), so
    what is read is the address the tab went to, not the page.
  */
  /*
    Taken before the press: the export has no `/your-reading/` page on this
    branch, and the 404 the tab lands on is not the threshold's console.
  */
  const consoleBeforeLeaving = [...consoleProblems];

  let opened = null;
  const link = page.locator("main [data-threshold] a.btn-gold");
  if ((await link.count()) === 1) {
    const pagesBefore = browser.contexts().flatMap((context) => context.pages()).length;
    await Promise.all([page.waitForURL(READING_LINK, { timeout: 10000 }).catch(() => {}), link.click()]);
    opened = {
      url: page.url(),
      newPages: browser.contexts().flatMap((context) => context.pages()).length - pagesBefore,
    };
  }

  await page.close();

  return { painted, shown, asks: asksAtTheEnd, statusBodies, visited, consoleProblems: consoleBeforeLeaving, opened };
}

/** The threshold with its gold button disabled, reading "Preparing your reading…". */
function expectPreparing(state, read) {
  expect(state, "draws the threshold", read.threshold, true);
  expect(state, "with the prototype's display line", /Your reading Is Ready to Begin/i.test(read.heading), true);
  expect(state, "and its copy, verbatim", /Find a quiet moment\. Your card will be drawn here, and this page will keep your reading\. We have emailed you its link\./.test(read.text), true);
  expect(state, "under 'Payment received'", /PAYMENT RECEIVED/.test(read.text), true);
  expect(state, "and the button disabled, preparing", read.button, [{ text: "PREPARING YOUR READING…", disabled: true }]);
  expect(state, "with nowhere to go yet", read.links, []);
  expect(state, "and no email line", read.email, false);
}

/** The threshold's door open: one gold link, to the reading, in this tab. */
function expectBegin(state, read) {
  expect(state, "draws the threshold", read.threshold, true);
  expect(state, "and opens the reading link as the backend wrote it", read.links, [
    { href: READING_LINK, text: "BEGIN YOUR READING", target: null, gold: true },
  ]);
  expect(state, "with no disabled button left", read.button, []);
  expect(state, "and no email line", read.email, false);
}

/** Thirty seconds and no link: the email line, and no button at all. */
function expectOnItsWay(state, read) {
  expect(state, "draws the threshold", read.threshold, true);
  expect(state, "says the link is on its way by email", /Your reading link is on its way to your email\./.test(read.text), true);
  expect(state, "in place of the button", read.button, []);
  expect(state, "and of any link", read.links, []);
}

const thresholdQuery = { session_id: FIRST.sessionId };

const thresholdRuns = [
  {
    state: "A One Card buyer back from Stripe before the webhook: no link, no link, then the link",
    input: { stored: oneCardRecord, query: thresholdQuery, answer: (n) => (n < 2 ? noLinkYet() : linked()), asks: 3 },
    assert: (result) => {
      expectPreparing("null then a URL, first paint", result.painted);
      expectBegin("null then a URL", result.shown);
      expect("null then a URL", "stops asking at the first link", result.asks, 3);
      expect("null then a URL", "and the button opens it in this tab", result.opened, { url: READING_LINK, newPages: 0 });
    },
  },
  {
    state: "A One Card buyer whose order is not settled for thirty seconds",
    input: { stored: oneCardRecord, query: thresholdQuery, answer: noLinkYet, asks: 6 },
    assert: (result) => {
      expectPreparing("null for 30 s, first paint", result.painted);
      expectOnItsWay("null for 30 s", result.shown);
      // The first ask and one after each of the five delays, and no more.
      expect("null for 30 s", "asks six times in all and then stops", result.asks, 6);
      expect("null for 30 s", "and forwards nowhere", result.opened, null);
    },
  },
  {
    state: "A One Card buyer whose order is settled by the time they land",
    input: { stored: oneCardRecord, query: thresholdQuery, answer: linked },
    assert: (result) => {
      expectPreparing("link at once, first paint", result.painted);
      expectBegin("link at once", result.shown);
      expect("link at once", "asks once and never again", result.asks, 1);
      expect("link at once", "and the button opens it in this tab", result.opened, { url: READING_LINK, newPages: 0 });
    },
  },
  {
    state: "A One Card buyer whose first status ask is a 503, then the link",
    input: {
      stored: oneCardRecord,
      query: thresholdQuery,
      answer: (n) => (n === 0 ? api({ message: "Stripe could not be reached." }, 503) : linked()),
      asks: 2,
    },
    assert: (result) => {
      expectPreparing("503 then a URL, first paint", result.painted);
      expectBegin("503 then a URL", result.shown);
      expect("503 then a URL", "asks again on the schedule", result.asks, 2);
    },
  },
  {
    state: "A One Card buyer paid by wallet, on the road that paints nothing first",
    input: {
      stored: { ...walletRecord(WALLET_FIRST), productKey: "one-card" },
      query: walletQuery(WALLET_FIRST, "succeeded"),
      answer: (n) => (n === 0 ? noLinkYet() : linked()),
      asks: 2,
      readWhileAsking: true,
    },
    assert: (result) => {
      expect("wallet", "draws nothing before the backend answers", result.painted.threshold, false);
      expect("wallet", "but the checking heading", /^Checking/.test(result.painted.heading), true);
      expectBegin("wallet", result.shown);
    },
  },
  {
    state: "A One Card payment the backend says is still processing",
    input: { stored: oneCardRecord, query: thresholdQuery, answer: () => api({ status: "processing" }) },
    assert: (result) => {
      expectPreparing("processing, first paint", result.painted);
      expect("processing", "corrects to the processing screen, as any reading does", /going through/i.test(result.shown.heading), true);
      expect("processing", "and draws no threshold", result.shown.threshold, false);
      expect("processing", "and asks nothing more", result.asks, 1);
    },
  },
  {
    state: "A One Card bought as a gift",
    input: { stored: { ...giftRecord(FIRST), productKey: "one-card" }, query: thresholdQuery, answer: linked },
    assert: (result) => {
      expect("one-card gift", "is the gift screen", /gift is on its way/i.test(result.shown.heading), true);
      expect("one-card gift", "and never the threshold", result.painted.threshold || result.shown.threshold, false);
      expect("one-card gift", "and asks once", result.asks, 1);
    },
  },
];

for (const width of [1440, 390]) {
  for (const run of thresholdRuns) {
    const result = await driveThreshold(run.state, { ...run.input, width });

    run.assert(result);

    expect(run.state, "has no horizontal overflow, first paint", result.painted.overflow, 0);
    expect(run.state, "nor once the backend has answered", result.shown.overflow, 0);
    expect(run.state, "logs no console error or warning", result.consoleProblems, []);
    expect(
      run.state,
      "puts the pay token in no address the browser visits",
      result.visited.filter((url) => url.includes(PAY_TOKEN)),
      [],
    );
    expect(
      run.state,
      "and sends it to /orders/status in the body, and nothing else",
      [...new Set(result.statusBodies)],
      [JSON.stringify({ pay_token: PAY_TOKEN })],
    );
  }
}

/**
 * The divergence from the contract, measured rather than asserted in prose.
 *
 * `API_CONTRACT.md` says to poll `POST /orders/status` — a short interval for a
 * few seconds after the return, then back off. This screen does not, because it
 * starts at `received` rather than at "we do not know", and a poll could only
 * confirm what is on screen or mutate a message under somebody reading it.
 *
 * Three seconds is inside the window the contract's own advice describes, so a
 * screen that polled at all would have asked again by the time this reads.
 */
const patient = await drive("Three seconds later, having asked once", {
  stored: record(FIRST),
  query: { session_id: FIRST.sessionId },
  settle: 3000,
});

expect("no poll", "verifies exactly once and does not poll", patient.verifications, 1);
expect("no poll", "and still says the reading is on its way", RECEIVED.test(patient.shown.heading), true);

await browser.close();
server.close();

if (failures.length) {
  console.log(`\n${failures.length} failure(s):`);
  for (const failure of failures) console.log(`  ✗ ${failure}`);
  process.exit(1);
}

console.log("\nAll good.");
