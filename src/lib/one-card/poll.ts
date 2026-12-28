/**
 * Polling `readings/lookup` while a reading is being written.
 *
 * The cadence is the contract's: every 2 s while `writing`, backing off on a
 * network failure or a 5xx. The lookup throttle (`readings-lookup`, 60 a
 * minute per address) is loose because of this loop, so the cadence here and
 * that number move together.
 *
 * - **Stops** on any answer that is not `writing` (`ready`, `by_hand`, and
 *   `not_asked`, which no poll should meet), and on an unknown link or a 422,
 *   which no retry changes
 * - **Backs off** on `offline` and `busy`: 2, 4, 8, then 10 s and 10 s after
 *   that, and a 429's `Retry-After` when that is longer. A good answer resets it
 * - **Pauses** while the tab is hidden, and asks at once when it is shown
 *   again. A background tab polling for minutes spends the buyer's allowance on
 *   a screen nobody is looking at
 *
 * Every answer reaches `onResult`, errors included, so the page decides what to
 * say about a failed poll. The scheduler, the lookup and the document are
 * injectable so `poll.test.ts` can pin the schedule without real time.
 */

import { lookupReading, type ReadingResult } from "./reading-link.ts";

/** The cadence while writing. */
export const POLL_MS = 2000;

/** Waits after the first, second, third and every later consecutive failure. */
export const BACKOFF_MS = [2000, 4000, 8000, 10000] as const;

export type PollOptions = {
  lookup?: (token: string) => Promise<ReadingResult>;
  schedule?: (run: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
  document?: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
};

/**
 * Starts polling and answers the function that stops it.
 *
 * The first lookup waits `POLL_MS`: the page calls this holding a `writing`
 * answer it has just rendered, so asking again at once would learn nothing.
 */
export function pollReading(
  token: string,
  onResult: (result: ReadingResult) => void,
  {
    lookup = (held) => lookupReading(held),
    schedule = (run, ms) => setTimeout(run, ms),
    cancel = (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    document: doc = document,
  }: PollOptions = {},
): () => void {
  let stopped = false;
  let paused = false;
  let failures = 0;
  let timer: unknown = null;

  function wait(ms: number): void {
    timer = schedule(tick, ms);
  }

  function tick(): void {
    timer = null;
    if (stopped) return;

    // Hidden: ask nothing and keep no timer. `onVisibility` resumes.
    if (doc.hidden) {
      paused = true;
      return;
    }

    // `lookupReading` never throws; an injected lookup that does is a failed poll.
    void lookup(token)
      .catch((): ReadingResult => ({ kind: "offline" }))
      .then((result) => {
        if (stopped) return;

        onResult(result);
        next(result);
      });
  }

  function next(result: ReadingResult): void {
    if (result.kind === "reading") {
      failures = 0;
      if (result.reading.state === "writing") wait(POLL_MS);
      else stop();
      return;
    }

    if (result.kind === "offline" || result.kind === "busy") {
      const backoff = BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)];
      failures += 1;

      const told = result.kind === "busy" && result.retryAfter !== null ? result.retryAfter * 1000 : 0;
      wait(Math.max(backoff, told));
      return;
    }

    // `unknown` and `invalid`: no retry changes either.
    stop();
  }

  function onVisibility(): void {
    if (stopped || doc.hidden || !paused) return;

    paused = false;
    tick();
  }

  function stop(): void {
    stopped = true;
    if (timer !== null) cancel(timer);
    timer = null;
    doc.removeEventListener("visibilitychange", onVisibility);
  }

  doc.addEventListener("visibilitychange", onVisibility);
  wait(POLL_MS);

  return stop;
}
