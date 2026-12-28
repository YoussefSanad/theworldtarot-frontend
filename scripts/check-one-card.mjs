/**
 * Drives `/your-reading/`, the One Card reading page, through its states.
 *
 * `npm run build && npm run check:one-card` serves `out/` and loads the real
 * exported bundle, answering `POST /api/v1/{locale}/readings/lookup` and
 * `.../readings/ask` from fixtures with `page.route`. No backend, no purchase
 * and no real reading link: the page's whole input is its fragment and what the
 * API says about it, and both are supplied here. Every request that would leave
 * for anywhere else is answered or aborted, so a run never touches staging.
 *
 * Pass a word to run only the steps whose id contains it:
 * `npm run check:one-card -- by-hand`.
 *
 * FE #204 starts this harness and FE #214 completes it. **Every motion ticket
 * (FE #206 to #213) adds its steps to `STEPS` below and calls the helpers; none
 * should need to change the runner.**
 *
 * ## The helpers (exported, and the prototype's own three checks among them)
 *
 * - **`watchConsole(page, { allowFailed })`**: collects every console error and
 *   warning and every uncaught exception, and answers them from `problems()`.
 *   The one exemption is Chromium's network log ("Failed to load resource") for
 *   a URL matching `allowFailed`, which a step lists when it refuses that
 *   request on purpose (an unknown link's 404, an offline 503). Anonymous
 *   `GET /api/v1/me` is always allowed: its 401 is the API's normal answer for
 *   somebody not signed in, and the browser logs it whatever the page does.
 * - **`overflow(page)`**: `document.documentElement.scrollWidth` against the
 *   viewport width. The prototype's check is "no horizontal overflow at
 *   390 px", which every step asserts at its 390 px run (`scrollWidth <= 390`).
 * - **`watchMotion(page, ms, { selector = ".tc", limit = 0.2 })`**: samples the
 *   centre of every element matching `selector` (the prototype's card class)
 *   on each `requestAnimationFrame` for `ms` milliseconds, and answers
 *   `{ frames, cards, jumps }`. A jump is a card whose speed changed by more
 *   than `limit` px/ms between two consecutive frames, the prototype's
 *   "no frame-to-frame speed jump above about 0.2 px/ms". The centre is read
 *   from `getBoundingClientRect`, which a rotation or a scale about the card's
 *   own centre leaves where it is, so only travel counts. The `harness` step
 *   proves it on a synthetic card before any real one exists.
 * - **`mockApi(page, answers)`**: routes the CSRF cookie, the site chrome's
 *   reads (`/me`, `/currencies`, `/languages`) and both reading endpoints, and
 *   aborts every other off-origin request. `answers.lookup` and `answers.ask`
 *   are a response, a list of responses answered in turn (the last one
 *   repeats), or `"abort"` for a network failure. Answers what was asked: every
 *   URL requested, every request header, and each write's parsed body.
 * - **`tokenLeaks(requests, token)`**: every URL and header value that
 *   carries the token. Asserted empty after every browser step: the token is a
 *   bearer credential that works forever, and it may travel only in a JSON
 *   body (`API_CONTRACT.md`, "Readings").
 *
 * ## A step
 *
 * `{ id, title, hash?, answers?, allowFailed?, settle?, run?, assert }` runs at
 * both viewports, 1440 x 900 and 390 x 844. `hash` is the fragment (`undefined`
 * for none). `settle` is a selector to wait for (by default any `data-screen`
 * other than `loading`). `run(page, seen)` acts on the page, and
 * `assert(seen, expect)` checks what was seen. After `assert`, the runner
 * itself checks the console, the 390 px overflow, a short `watchMotion` and the
 * token in every URL and header, so a step states only what is its own. A step
 * with `browser: false` gets no page and runs once.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = join(process.cwd(), "out");

/** Fixed, and used by no other check script (4321 to 4325 are taken). */
export const PORT = 4331;
export const PAGE = `http://localhost:${PORT}/your-reading/`;

export const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
];

/** 48 characters of `A-Z`, `a-z` and `0-9`, the shape the backend mints. */
export const TOKEN = "Ab3dEf6hIj9lMn2pQr5tUv8xYz1bCd4fGh7jKl0nPq3sTu6w";

/** The prototype's speed-jump limit, in px/ms. */
export const SPEED_JUMP_LIMIT = 0.2;

// ---------------------------------------------------------------------------
// Fixtures: the contract's reading object, one per state.
// ---------------------------------------------------------------------------

export const CARD = {
  id: 18,
  number: 17,
  name: "The Star",
  short_description: "Hope.",
  long_description: "Hope, renewal and a quiet faith.",
  // A data URI, so no fixture ever asks the network for a still.
  image:
    "data:image/svg+xml;utf8," +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="449" height="743"><rect width="449" height="743" fill="#1b2a44"/></svg>'),
  in_viewing_room: true,
  reversed: false,
  video: null,
};

export const READINGS = {
  notAsked: { state: "not_asked", deck_size: 22, asked_at: null, question: null, card: null, reading: null },
  writing: {
    state: "writing",
    deck_size: 22,
    asked_at: "2026-12-26T10:03:11+00:00",
    question: "What should I focus on in my work this month?",
    card: { ...CARD, reversed: true },
    reading: null,
  },
  ready: {
    state: "ready",
    deck_size: 22,
    asked_at: "2026-12-26T10:03:11+00:00",
    question: "What should I focus on in my work this month?",
    card: { ...CARD, reversed: true },
    reading: {
      sections: {
        card: "The Star turned over is hope that has gone quiet rather than hope that has gone.",
        answer: ["Your work this month asks for one small, steady step.", "Take it before you feel ready."],
        carry: "Hope returns with the first small step.",
      },
    },
  },
  byHand: {
    state: "by_hand",
    deck_size: 22,
    asked_at: "2026-12-26T10:03:11+00:00",
    question: null,
    card: CARD,
    reading: null,
  },
  // The deck was empty at settlement: by hand with no card at all.
  byHandNoCard: { state: "by_hand", deck_size: 0, asked_at: null, question: null, card: null, reading: null },
};

const NOT_FOUND = { message: "We can't find this reading." };

// ---------------------------------------------------------------------------
// Serving `out/`.
// ---------------------------------------------------------------------------

const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".otf": "font/otf", ".txt": "text/plain", ".ico": "image/x-icon",
  ".mp4": "video/mp4",
};

export async function serveOut(port = PORT) {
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

  await new Promise((resolve) => server.listen(port, resolve));

  return server;
}

// ---------------------------------------------------------------------------
// The API, faked.
// ---------------------------------------------------------------------------

/** A fulfilled answer. The API is on another origin, so it needs the CORS headers. */
export function api(body, status = 200, headers = {}) {
  return {
    status,
    contentType: "application/json",
    headers: {
      "Access-Control-Allow-Origin": `http://localhost:${PORT}`,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "Content-Type, Accept, X-XSRF-TOKEN",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Expose-Headers": "Retry-After",
      "Cache-Control": "no-store",
      ...headers,
    },
    body: body === null ? "" : JSON.stringify(body),
  };
}

/** Answers a list in turn, repeating the last; `"abort"` is a network failure. */
function answerer(answers) {
  const queue = Array.isArray(answers) ? [...answers] : [answers];

  return async (route) => {
    const next = queue.length > 1 ? queue.shift() : queue[0];

    if (next === "abort") return route.abort("failed");
    if (typeof next === "function") return next(route);

    return route.fulfill(next);
  };
}

/**
 * Routes every off-origin request the page makes. What is not named here is
 * aborted, so nothing reaches a real server, and an aborted request shows up
 * in the console check as a failure nobody allowed.
 */
export async function mockApi(page, { lookup = api(READINGS.notAsked), ask = api(READINGS.writing) } = {}) {
  const seen = { requests: [], lookups: [], asks: [] };

  page.on("request", (request) => seen.requests.push({ url: request.url(), headers: request.headers() }));
  page.on("framenavigated", (frame) => seen.requests.push({ url: frame.url(), headers: {} }));

  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => route.abort("blockedbyclient"),
  );

  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill(api(null, 204)));
  await page.route("**/api/v1/me", (route) => route.fulfill(api({ message: "Unauthenticated." }, 401)));
  await page.route("**/api/v1/currencies", (route) =>
    route.fulfill(api({ available: [{ code: "USD", symbol: "$" }], detected: "USD" })),
  );
  await page.route("**/api/v1/languages", (route) =>
    route.fulfill(api([{ code: "en", label: "English", native_name: "English" }])),
  );

  const answerLookup = answerer(lookup);
  await page.route("**/api/v1/*/readings/lookup", async (route) => {
    seen.lookups.push(JSON.parse(route.request().postData() ?? "null"));
    await answerLookup(route);
  });

  const answerAsk = answerer(ask);
  await page.route("**/api/v1/*/readings/ask", async (route) => {
    seen.asks.push(JSON.parse(route.request().postData() ?? "null"));
    await answerAsk(route);
  });

  return seen;
}

/** Every URL and header value that carries the token. */
export function tokenLeaks(requests, token = TOKEN) {
  const leaks = [];

  for (const { url, headers } of requests) {
    // The page's own address carries it in the fragment, which is the design:
    // a fragment is never sent to any server. Anything else is a leak.
    const sent = url.startsWith(PAGE) ? url.split("#")[0] : url;

    if (sent.includes(token)) leaks.push(`url ${url}`);

    for (const [name, value] of Object.entries(headers)) {
      if (String(value).includes(token)) leaks.push(`header ${name} on ${url}`);
    }
  }

  return leaks;
}

// ---------------------------------------------------------------------------
// The prototype's three checks.
// ---------------------------------------------------------------------------

const NETWORK_LOG = /^Failed to load resource/;

/** Console errors and warnings, and uncaught exceptions. See the header. */
export function watchConsole(page, { allowFailed = [] } = {}) {
  const allowed = [/\/api\/v1\/me$/, ...allowFailed];
  const problems = [];

  page.on("pageerror", (error) => problems.push(`uncaught: ${error.message.split("\n")[0]}`));
  page.on("console", (message) => {
    const type = message.type();
    if (type !== "error" && type !== "warning") return;

    const text = message.text();
    const at = message.location()?.url ?? "";

    if (NETWORK_LOG.test(text) && allowed.some((pattern) => pattern.test(at))) return;

    problems.push(`${type}: ${text.split("\n")[0]}${at ? ` (${at})` : ""}`);
  });

  return { problems: () => [...problems] };
}

/** `scrollWidth` against the viewport. Overflow is `scrollWidth > width`. */
export async function overflow(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
}

/** Frame-to-frame speed jumps, sampled on `requestAnimationFrame`. See the header. */
export async function watchMotion(page, ms, { selector = ".tc", limit = SPEED_JUMP_LIMIT } = {}) {
  return page.evaluate(
    ({ ms, selector, limit }) =>
      new Promise((resolve) => {
        const last = new Map();
        const ids = new Map();
        const jumps = [];
        let frames = 0;
        let start = null;

        function frame(now) {
          start ??= now;
          frames += 1;

          for (const element of document.querySelectorAll(selector)) {
            if (!ids.has(element)) ids.set(element, ids.size);

            const box = element.getBoundingClientRect();
            const x = box.left + box.width / 2;
            const y = box.top + box.height / 2;
            const before = last.get(element);
            let speed = null;

            if (before && now > before.at) {
              speed = Math.hypot(x - before.x, y - before.y) / (now - before.at);

              if (before.speed !== null && Math.abs(speed - before.speed) > limit) {
                jumps.push({
                  card: ids.get(element),
                  atMs: Math.round(now - start),
                  from: Number(before.speed.toFixed(3)),
                  to: Number(speed.toFixed(3)),
                });
              }
            }

            last.set(element, { x, y, at: now, speed: speed ?? before?.speed ?? null });
          }

          if (now - start < ms) requestAnimationFrame(frame);
          else resolve({ frames, cards: ids.size, jumps });
        }

        requestAnimationFrame(frame);
      }),
    { ms, selector, limit },
  );
}

// ---------------------------------------------------------------------------
// The steps. Later tickets append here.
// ---------------------------------------------------------------------------

/** The screen on show, by its `data-screen`. */
async function screenOf(page) {
  return page.locator("[data-screen]").first().getAttribute("data-screen").catch(() => null);
}

async function mainText(page) {
  return (await page.locator("main").innerText().catch(() => "")).trim();
}

/** For `allowFailed`, in a step that refuses one of the two endpoints on purpose. */
export const LOOKUP = /\/readings\/lookup$/;
export const ASK = /\/readings\/ask$/;

export const STEPS = [
  {
    id: "harness",
    title: "watchMotion catches a speed jump on a synthetic card, and passes a steady one",
    browser: "blank",
    run: async (page, seen) => {
      /*
        No card moves on any screen FE #204 owns, so the helper is proved here
        on a card that does: steady at 0.3 px/ms, then the same card jumping to
        1.2 px/ms halfway through. Without this, a `watchMotion` that sampled
        nothing would pass every step for ever.
      */
      await page.setContent(`
        <div class="tc" style="position:absolute;left:0;top:0;width:70px;height:116px;background:#123"></div>
        <script>
          const card = document.querySelector('.tc');
          let start = null;
          window.mode = 'steady';
          function step(now) {
            start ??= now;
            const t = now - start;
            const x = window.mode === 'jump' && t > 250 ? 0.3 * 250 + 1.2 * (t - 250) : 0.3 * t;
            card.style.transform = 'translate3d(' + (x % 800) + 'px,0,0) rotate(' + t / 10 + 'deg)';
            requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
        </script>`);

      seen.steady = await watchMotion(page, 400);
      await page.evaluate(() => {
        window.mode = "jump";
      });
      seen.jumping = await watchMotion(page, 600);
    },
    assert: (seen, expect) => {
      expect("samples the card", seen.steady.cards, 1);
      expect("over many frames", seen.steady.frames > 10, true);
      expect("finds no jump in a steady card", seen.steady.jumps, []);
      expect("finds the jump", seen.jumping.jumps.length > 0, true);
    },
  },
  {
    id: "static",
    title: "The export: noindex, out of the sitemap, and the Referrer-Policy for this path",
    browser: false,
    run: async (seen) => {
      seen.html = await readFile(join(root, "your-reading/index.html"), "utf8");
      seen.sitemap = await readFile(join(root, "sitemap.xml"), "utf8");
      seen.robots = await readFile(join(root, "robots.txt"), "utf8");
      seen.headers = await readFile(join(root, "_headers"), "utf8");
    },
    assert: (seen, expect) => {
      expect("is noindex", /<meta name="robots" content="noindex, nofollow"\/>/.test(seen.html), true);
      expect("is absent from the sitemap", seen.sitemap.includes("/your-reading/"), false);
      expect("is disallowed in robots.txt", /Disallow: \/your-reading\//.test(seen.robots), true);
      /*
        Cloudflare's static assets read `_headers` from `out/`; the local server
        here does not, so the rule is read off the file. Exactly this policy:
        `no-referrer` breaks every film (the video CDN refuses a request with no
        `Referer`) and `unsafe-url` would send the path. The fragment is never
        sent under any policy.
      */
      const rule = seen.headers.match(/^\/your-reading\/\n((?:[ \t]+.+\n?)+)/m)?.[1] ?? "";
      expect(
        "carries Referrer-Policy: strict-origin-when-cross-origin",
        rule.split("\n").map((line) => line.trim()).filter(Boolean),
        ["Referrer-Policy: strict-origin-when-cross-origin"],
      );
      expect("and no rule anywhere sets no-referrer", /no-referrer\b(?!-)/i.test(seen.headers.replace(/^#.*$/gm, "")), false);
    },
  },
  {
    id: "loading",
    title: "Loading: the night sky with nothing in it",
    hash: TOKEN,
    answers: {
      // Held for longer than the check looks, so the loading screen is what it sees.
      lookup: (route) =>
        new Promise((resolve) => setTimeout(() => resolve(route.fulfill(api(READINGS.byHand)).catch(() => {})), 3000)),
    },
    settle: "[data-screen='loading']",
    assert: (seen, expect) => {
      expect("shows the loading screen", seen.screen, "loading");
      expect("with nothing visible in it", seen.visible, "");
      expect("and no spinner", seen.spinners, 0);
    },
    run: async (page, seen) => {
      // `innerText` includes `sr-only` text, which is for a screen reader and
      // is not something on the sky, so it is left out here.
      seen.visible = await page.evaluate(() =>
        [...document.querySelectorAll("[data-screen='loading'] *")]
          .filter((element) => !element.closest(".sr-only") && element.children.length === 0)
          .map((element) => element.textContent.trim())
          .join(""),
      );
      seen.spinners = await page.locator("[role='progressbar'], svg[class*='spin'], [class*='animate-spin']").count();
    },
  },
  {
    id: "unknown",
    title: "An unknown link: one sentence and a way to contact us",
    hash: TOKEN,
    answers: { lookup: api(NOT_FOUND, 404) },
    allowFailed: [LOOKUP],
    run: async (page, seen) => {
      seen.contact = await page.locator("main a[href='/contact/']").count();
    },
    assert: (seen, expect) => {
      expect("shows the unknown screen", seen.screen, "unknown");
      expect("says it cannot find the reading", seen.text.includes("We can't find this reading."), true);
      expect("links to /contact/", seen.contact, 1);
      expect("having looked the token up once, in the body", seen.lookups, [{ token: TOKEN }]);
    },
  },
  {
    id: "empty-hash",
    title: "No fragment at all: the unknown screen, and nothing asked",
    hash: undefined,
    run: async (page, seen) => {
      seen.contact = await page.locator("main a[href='/contact/']").count();
    },
    assert: (seen, expect) => {
      expect("shows the unknown screen", seen.screen, "unknown");
      expect("says it cannot find the reading", seen.text.includes("We can't find this reading."), true);
      expect("links to /contact/", seen.contact, 1);
      expect("asks the API nothing", seen.lookups.length, 0);
    },
  },
  {
    id: "empty-fragment",
    title: "A fragment of nothing but whitespace: the same",
    hash: "%20%20",
    assert: (seen, expect) => {
      expect("shows the unknown screen", seen.screen, "unknown");
      expect("asks the API nothing", seen.lookups.length, 0);
    },
  },
  {
    id: "by-hand",
    title: "By hand, with a card: the card stays, and nothing reads as an error",
    hash: TOKEN,
    answers: { lookup: api(READINGS.byHand) },
    run: async (page, seen) => {
      seen.cardAlt = await page.locator("[data-screen='by-hand'] img").getAttribute("alt");
      // Inside `main`: Next's route announcer is a `role="alert"` of its own.
      seen.alerts = await page.locator("main [role='alert']").count();
    },
    assert: (seen, expect) => {
      expect("shows the by-hand screen", seen.screen, "by-hand");
      expect(
        "says Jennifer is finishing it",
        seen.text.includes("Jennifer is finishing your reading personally. It will reach you by email."),
        true,
      );
      expect("keeps the card's still", seen.cardAlt, "The Star");
      expect("and its name", seen.text.includes("The Star"), true);
      expect("and is never an error", seen.alerts, 0);
    },
  },
  {
    id: "by-hand-no-card",
    title: "By hand, with no card (the deck was empty)",
    hash: TOKEN,
    answers: { lookup: api(READINGS.byHandNoCard) },
    run: async (page, seen) => {
      seen.images = await page.locator("[data-screen='by-hand'] img").count();
    },
    assert: (seen, expect) => {
      expect("shows the by-hand screen", seen.screen, "by-hand");
      expect("says Jennifer is finishing it", seen.text.includes("Jennifer is finishing your reading personally."), true);
      expect("and draws no card", seen.images, 0);
    },
  },
  {
    id: "offline-retry",
    title: "Offline (a 503), then the retry reaches the reading",
    hash: TOKEN,
    answers: { lookup: [api({ message: "Service unavailable." }, 503), api(READINGS.byHand)] },
    allowFailed: [LOOKUP],
    run: async (page, seen) => {
      seen.first = await screenOf(page);
      seen.firstText = await mainText(page);
      await page.getByRole("button", { name: "Try again" }).click();
      await page.waitForSelector("[data-screen='by-hand']", { timeout: 10000 }).catch(() => {});
      seen.screen = await screenOf(page);
    },
    assert: (seen, expect) => {
      expect("shows the offline screen first", seen.first, "offline");
      expect("saying it could not reach the reading", seen.firstText.includes("We couldn't reach your reading. Try again."), true);
      expect("then the reading after the retry", seen.screen, "by-hand");
      expect("having looked it up twice", seen.lookups.length, 2);
    },
  },
  {
    id: "network-retry",
    title: "A network failure, then the retry reaches the reading",
    hash: TOKEN,
    answers: { lookup: ["abort", api(READINGS.notAsked)] },
    allowFailed: [LOOKUP],
    run: async (page, seen) => {
      seen.first = await screenOf(page);
      await page.getByRole("button", { name: "Try again" }).click();
      await page.waitForSelector("[data-screen='question']", { timeout: 10000 }).catch(() => {});
      seen.screen = await screenOf(page);
    },
    assert: (seen, expect) => {
      expect("shows the offline screen first", seen.first, "offline");
      expect("then the question after the retry", seen.screen, "question");
    },
  },
  {
    id: "throttled",
    title: "A 429 says nothing about the reading: the retry screen",
    hash: TOKEN,
    answers: { lookup: api({ message: "Too many attempts." }, 429, { "Retry-After": "30" }) },
    allowFailed: [LOOKUP],
    assert: (seen, expect) => {
      expect("shows the offline screen", seen.screen, "offline");
      expect("and does not call the link unknown", seen.text.includes("We can't find this reading."), false);
    },
  },
  {
    id: "first-visit",
    title: "Not asked, then the pick here: the reveal, polling until ready",
    hash: TOKEN,
    answers: {
      lookup: [api(READINGS.notAsked), api(READINGS.writing), api(READINGS.ready)],
      ask: api(READINGS.writing),
    },
    run: async (page, seen) => {
      seen.first = await screenOf(page);
      await page.fill("[data-screen='question'] textarea", "What should I focus on in my work this month?");
      await page.getByRole("button", { name: "Draw your card" }).click();
      await page.waitForSelector("[data-screen='reveal']", { timeout: 10000 }).catch(() => {});
      seen.reveal = await screenOf(page);
      seen.writingText = await mainText(page);
      // Two polls at 2 s: `writing`, then `ready`.
      await page.waitForFunction(() => document.body.innerText.includes("Hope returns"), null, { timeout: 10000 }).catch(() => {});
      seen.screen = await screenOf(page);
      seen.text = await mainText(page);
    },
    assert: (seen, expect) => {
      expect("asks the question first", seen.first, "question");
      expect("draws once, with the token, a position and the question in the body", seen.asks.length, 1);
      expect("the body's token", seen.asks[0]?.token, TOKEN);
      expect("the body's question", seen.asks[0]?.question, "What should I focus on in my work this month?");
      expect("a position on the wheel", Number.isInteger(seen.asks[0]?.position) && seen.asks[0].position >= 0 && seen.asks[0].position < 22, true);
      expect("then shows the reveal", seen.reveal, "reveal");
      expect("saying the reading is being written", seen.writingText.includes("Your reading is being written"), true);
      expect("and stays on the reveal once ready", seen.screen, "reveal");
      expect("with the reading's words", seen.text.includes("Hope returns with the first small step."), true);
      expect("having polled until ready", seen.lookups.length, 3);
    },
  },
  {
    id: "later-writing",
    title: "A later visit while writing: the card at rest, polling",
    hash: TOKEN,
    answers: { lookup: api(READINGS.writing) },
    assert: (seen, expect) => {
      expect("shows the card at rest", seen.screen, "writing-at-rest");
      // Case-blind: `innerText` applies the `uppercase` the line is set in.
      expect("with the date it was drawn", /Drawn December 26, 2026/i.test(seen.text), true);
      expect("and the waiting line", seen.text.includes("Your reading is being written"), true);
    },
  },
  {
    id: "later-ready",
    title: "A later visit once ready: the card and the full reading at rest",
    hash: TOKEN,
    answers: { lookup: api(READINGS.ready) },
    assert: (seen, expect) => {
      expect("shows the reading at rest", seen.screen, "ready-at-rest");
      expect("with the reading", seen.text.includes("Hope returns with the first small step."), true);
      expect("and the card dealt reversed", /\bReversed\b/i.test(seen.text), true);
    },
  },
];

// ---------------------------------------------------------------------------
// The runner.
// ---------------------------------------------------------------------------

async function runStep(browser, step, viewport, failures) {
  const label = `${step.id} @ ${viewport.name}`;
  const expect = (what, actual, wanted) => {
    const ok = JSON.stringify(actual) === JSON.stringify(wanted);
    if (!ok) failures.push(`${label}: ${what} was ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`);
    console.log(`  ${ok ? "✓" : "✗"} ${what}: ${JSON.stringify(actual)}`);
  };

  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  const console_ = watchConsole(page, { allowFailed: step.allowFailed });

  if (step.browser === "blank") {
    const seen = {};
    await step.run(page, seen);
    step.assert(seen, expect);
    expect("no console errors or warnings", console_.problems(), []);
    await context.close();
    return;
  }

  const seen = await mockApi(page, step.answers);
  const address = step.hash === undefined ? PAGE : `${PAGE}#${step.hash}`;

  await page.goto(address, { waitUntil: "load" });
  await page
    .waitForSelector(step.settle ?? "[data-screen]:not([data-screen='loading'])", { timeout: 10000 })
    .catch(() => {});

  seen.screen = await screenOf(page);
  seen.text = await mainText(page);

  if (step.run) await step.run(page, seen);

  step.assert(seen, expect);

  // What every step owes, whatever it is about.
  const motion = await watchMotion(page, 300);
  expect("no frame-to-frame speed jump above 0.2 px/ms", motion.jumps, []);

  if (viewport.width === 390) {
    const { scrollWidth } = await overflow(page);
    expect("no horizontal overflow at 390 px (scrollWidth <= 390)", scrollWidth <= 390, true);
  }

  // The quiet header, and a page that sells nothing.
  expect("draws no checkout button", await page.locator("[data-hosted-checkout]").count(), 0);
  expect("quotes no price", /[$€£¥]\s?\d/.test(await mainText(page)), false);

  expect("no console errors or warnings", console_.problems(), []);
  expect("the token is in no URL and no header", tokenLeaks(seen.requests), []);

  await context.close();
}

export async function main(filter = process.argv[2]) {
  const steps = filter ? STEPS.filter((step) => step.id.includes(filter)) : STEPS;
  const server = await serveOut();
  const browser = await chromium.launch();
  const failures = [];

  try {
    for (const step of steps) {
      console.log(`\n${step.title}`);

      if (step.browser === false) {
        const seen = {};
        const expect = (what, actual, wanted) => {
          const ok = JSON.stringify(actual) === JSON.stringify(wanted);
          if (!ok) failures.push(`${step.id}: ${what} was ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`);
          console.log(`  ${ok ? "✓" : "✗"} ${what}: ${JSON.stringify(actual)}`);
        };
        await step.run(seen);
        step.assert(seen, expect);
        continue;
      }

      for (const viewport of VIEWPORTS) {
        console.log(` ${viewport.width} x ${viewport.height}`);
        await runStep(browser, step, viewport, failures);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.log(`\n${failures.length} failure(s):`);
    for (const failure of failures) console.log(`  ✗ ${failure}`);
    process.exit(1);
  }

  console.log(`\nAll good (${steps.length} steps).`);
}

// Run only when executed, so a later script can import the helpers.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
