import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { pollReading } from "./poll.ts";
import type { Reading, ReadingResult } from "./reading-link.ts";

/**
 * Polling `readings/lookup` while a reading is being written.
 *
 * Driven through injected seams rather than fake global timers, because the
 * thing being pinned is a schedule: which delay follows which answer. The
 * scheduler records every delay it is handed and runs nothing until the test
 * says so, and the document is an `EventTarget` whose `hidden` the test flips.
 */

const TOKEN = "Ab3dEf6hIj9lMn2pQr5tUv8xYz1bCd4fGh7jKl0nPq3sTu6w";

function reading(state: Reading["state"]): ReadingResult {
  return {
    kind: "reading",
    reading: { state, deck_size: 22, asked_at: null, question: null, card: null, reading: null },
  };
}

class FakeDocument extends EventTarget {
  hidden = false;

  show(): void {
    this.hidden = false;
    this.dispatchEvent(new Event("visibilitychange"));
  }

  hide(): void {
    this.hidden = true;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

type Timer = { run: () => void; ms: number; cancelled: boolean };

let timers: Timer[] = [];
let answers: ReadingResult[] = [];
let lookups: string[] = [];
let delivered: ReadingResult[] = [];
let doc: FakeDocument;

/** Lets the lookup's promise and the handler after it settle. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

function pending(): Timer[] {
  return timers.filter((timer) => !timer.cancelled);
}

/** Fires the one pending timer and waits for what it started. */
async function fire(): Promise<void> {
  const live = pending();
  assert.equal(live.length, 1, `expected one pending timer, found ${live.length}`);

  live[0].cancelled = true;
  live[0].run();
  await settle();
}

function start(): () => void {
  return pollReading(TOKEN, (result) => delivered.push(result), {
    lookup: async (token) => {
      lookups.push(token);
      const next = answers.shift();
      if (!next) throw new Error("No answer queued.");
      return next;
    },
    schedule: (run, ms) => {
      const timer = { run, ms, cancelled: false };
      timers.push(timer);
      return timer;
    },
    cancel: (handle) => {
      (handle as Timer).cancelled = true;
    },
    document: doc as unknown as Document,
  });
}

beforeEach(() => {
  timers = [];
  answers = [];
  lookups = [];
  delivered = [];
  doc = new FakeDocument();
});

test("it asks every 2 s while the reading is writing", async () => {
  answers = [reading("writing"), reading("writing"), reading("writing")];
  start();

  // The page already holds a `writing` answer, so the first lookup waits 2 s.
  assert.equal(lookups.length, 0);
  assert.deepEqual(pending().map((timer) => timer.ms), [2000]);

  await fire();
  await fire();
  await fire();

  assert.deepEqual(lookups, [TOKEN, TOKEN, TOKEN]);
  assert.deepEqual(timers.map((timer) => timer.ms), [2000, 2000, 2000, 2000]);
  assert.equal(delivered.length, 3);
});

test("it stops on ready", async () => {
  answers = [reading("writing"), reading("ready")];
  start();

  await fire();
  await fire();

  assert.deepEqual(delivered.map((result) => result.kind === "reading" && result.reading.state), ["writing", "ready"]);
  assert.equal(pending().length, 0);
});

test("it stops on by_hand", async () => {
  answers = [reading("by_hand")];
  start();

  await fire();

  assert.equal(delivered.length, 1);
  assert.equal(pending().length, 0);
});

test("it stops on an unknown link, which no retry changes", async () => {
  answers = [{ kind: "unknown" }];
  start();

  await fire();

  assert.deepEqual(delivered, [{ kind: "unknown" }]);
  assert.equal(pending().length, 0);
});

test("errors back off 2, 4, 8, then 10 s, and a good answer resets the cadence", async () => {
  answers = [
    { kind: "offline" },
    { kind: "offline" },
    { kind: "offline" },
    { kind: "offline" },
    { kind: "offline" },
    reading("writing"),
  ];
  start();

  for (let i = 0; i < 6; i += 1) await fire();

  assert.deepEqual(
    timers.map((timer) => timer.ms),
    // The first wait, five errors, then a `writing` answer back at 2 s.
    [2000, 2000, 4000, 8000, 10000, 10000, 2000],
  );
  // Every answer reaches the page, errors included, so it can say so.
  assert.equal(delivered.length, 6);
});

test("a 429 waits at least as long as Retry-After says", async () => {
  answers = [{ kind: "busy", retryAfter: 30 }, { kind: "busy", retryAfter: null }];
  start();

  await fire();
  await fire();

  assert.deepEqual(timers.map((timer) => timer.ms), [2000, 30000, 4000]);
});

test("a hidden tab asks nothing, and showing it again asks at once", async () => {
  answers = [reading("writing"), reading("ready")];
  start();

  doc.hide();
  await fire();

  assert.equal(lookups.length, 0, "a hidden tab looked the reading up");
  assert.equal(pending().length, 0, "a hidden tab kept a timer running");

  doc.show();
  await settle();

  assert.equal(lookups.length, 1);
  assert.equal(pending().length, 1);
  assert.equal(pending()[0].ms, 2000);

  await fire();
  assert.equal(lookups.length, 2);
  assert.equal(pending().length, 0);
});

test("showing a tab that was never paused does not ask twice", async () => {
  answers = [reading("writing")];
  start();

  doc.show();
  await settle();

  assert.equal(lookups.length, 0);
  assert.equal(pending().length, 1);
});

test("stop cancels the timer, delivers nothing more, and stops listening", async () => {
  answers = [reading("writing"), reading("writing")];
  const stop = start();

  stop();

  assert.equal(pending().length, 0);

  doc.hide();
  doc.show();
  await settle();

  assert.equal(lookups.length, 0);
  assert.equal(delivered.length, 0);
});

test("an answer that arrives after stop is dropped", async () => {
  let release: (result: ReadingResult) => void = () => {};
  const stop = pollReading(TOKEN, (result) => delivered.push(result), {
    lookup: () => new Promise<ReadingResult>((resolve) => (release = resolve)),
    schedule: (run, ms) => {
      const timer = { run, ms, cancelled: false };
      timers.push(timer);
      return timer;
    },
    cancel: (handle) => {
      (handle as Timer).cancelled = true;
    },
    document: doc as unknown as Document,
  });

  await fire();
  stop();
  release(reading("writing"));
  await settle();

  assert.equal(delivered.length, 0);
  assert.equal(pending().length, 0);
});
