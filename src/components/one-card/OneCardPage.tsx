"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { CardStill } from "@/components/one-card/CardStill";
import { QuestionPlaceholder } from "@/components/one-card/QuestionPlaceholder";
import { ReadingPanelPlaceholder } from "@/components/one-card/ReadingPanelPlaceholder";
import { RevealPlaceholder } from "@/components/one-card/RevealPlaceholder";
import { ByHandScreen, LoadingScreen, OfflineScreen, UnknownScreen } from "@/components/one-card/StateScreens";
import { pollReading } from "@/lib/one-card/poll";
import { askReading, lookupReading, tokenFromHash, type ReadingResult } from "@/lib/one-card/reading-link";
import { screenFor, type Visit } from "@/lib/one-card/screen";

/**
 * `/your-reading/`: everything a One Card buyer sees after paying, reached by
 * their **reading link**, `/your-reading/#<token>`.
 *
 * This component owns the state and nothing that moves. It reads the token off
 * the fragment, looks the reading up, and hands the answer to `screenFor`,
 * which picks the screen. The question, the reveal and the reading panel are
 * placeholders (`QuestionPlaceholder`, `RevealPlaceholder`,
 * `ReadingPanelPlaceholder`) that FE #206, #209 and #210 replace; each is one
 * file and one prop list, so a replacement touches nothing here but an import.
 *
 * ## The token never leaves the fragment except in a request body
 *
 * It is read from `location.hash` on the client, because a static export has
 * no server and a fragment never reaches one, and it goes to the API only
 * through `lib/one-card/reading-link.ts`. It is never logged, stored, or put
 * in any other address: nothing on this page writes to `console`, storage or
 * history.
 */

/** What the page last heard, for which link and which attempt, and how the buyer arrived. */
type Answer = { key: string; result: ReadingResult; visit: Visit };

/**
 * The fragment, as an external store. `null` on the server and in the exported
 * HTML, which is what makes the export the loading screen: the night sky, with
 * nothing decided until the browser has read its own address.
 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const readHash = () => window.location.hash;
const noHash = () => null;

export function OneCardPage() {
  const hash = useSyncExternalStore(subscribe, readHash, noHash);
  const token = hash === null ? undefined : tokenFromHash(hash);

  /*
    Bumped by the offline screen's retry. Part of the key, so a retry is a new
    lookup and the screen goes back to the night sky while it runs.
  */
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState(false);

  const key = token ? `${token}\n${attempt}` : null;

  /*
    One lookup per link and attempt. A new fragment (another link pasted into
    the same tab) is a new key, and an answer for an old key is ignored by the
    `current` check rather than raced.
  */
  useEffect(() => {
    if (!token || key === null) return;

    let current = true;

    void lookupReading(token).then((result) => {
      if (current) setAnswer({ key, result, visit: "later" });
    });

    return () => {
      current = false;
    };
  }, [token, key]);

  const ask = useCallback(
    (position: number, question: string | null) => {
      if (!token || key === null || asking) return;

      setAsking(true);
      setRefused(false);

      void askReading(token, position, question).then((result) => {
        setAsking(false);

        /*
          A refused ask (a 422 on `position` or `question`) keeps the question
          on screen with a line saying so. Anything before the pick is safe to
          lose, so nothing else needs keeping.
        */
        if (result.kind === "invalid" && result.field !== "token") {
          setRefused(true);
          return;
        }

        /*
          **The pick happened here**, on a page that saw `not_asked`: from now
          on this load is the buyer's first visit, and `screenFor` draws the
          reveal rather than the reading at rest.
        */
        setAnswer({ key, result, visit: "first" });
      });
    },
    [token, key, asking],
  );

  const shown = answer !== null && answer.key === key ? answer : null;
  const reading = shown?.result.kind === "reading" ? shown.result.reading : null;
  const writing = reading?.state === "writing";

  /*
    Poll while the reading is being written, on either visit. A poll's reading
    or unknown link replaces what is on screen; a failed poll does not, because
    the reading on screen is still true and `pollReading` backs off and asks
    again by itself. FE #210 decides what, if anything, to say about it.
  */
  useEffect(() => {
    if (!writing || !token || key === null) return;

    return pollReading(token, (result) => {
      if (result.kind === "reading" || result.kind === "unknown") {
        setAnswer((previous) => (previous && previous.key === key ? { ...previous, result } : previous));
      }
    });
  }, [writing, token, key]);

  // No fragment at all: the same screen as a link the backend does not know.
  if (token === null) return <UnknownScreen />;

  if (token === undefined || shown === null) return <LoadingScreen />;

  const screen = screenFor(shown.result, shown.visit);

  switch (screen) {
    case "unknown":
      return <UnknownScreen />;
    case "offline":
      return <OfflineScreen onRetry={() => setAttempt((count) => count + 1)} />;
    case "by-hand":
      return <ByHandScreen card={reading?.card ?? null} />;
    case "question":
      return (
        <QuestionPlaceholder deckSize={reading?.deck_size ?? 0} asking={asking} refused={refused} onAsk={ask} />
      );
    case "reveal":
    case "writing-at-rest":
    case "ready-at-rest":
      if (!reading) return <OfflineScreen onRetry={() => setAttempt((count) => count + 1)} />;

      return (
        <section data-screen={screen} className="py-16">
          {reading.card ? (
            screen === "reveal" ? <RevealPlaceholder card={reading.card} /> : <CardStill card={reading.card} />
          ) : null}
          <ReadingPanelPlaceholder reading={reading} />
        </section>
      );
  }
}
