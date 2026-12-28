"use client";

import { useId } from "react";

import { Button } from "@/components/ui/Button";
import { yourReadingCopy } from "@/content/your-reading";

const { question: copy } = yourReadingCopy;

/** The contract's limit on `question`: at most 300 characters. */
const QUESTION_LIMIT = 300;

/**
 * **A placeholder, which FE #206 (stage and question) and #208 (the pick)
 * replace.** A plain form that asks and draws, so the page can reach every
 * state before the motion exists.
 *
 * The real pick is a card chosen off the wheel. Until then the position is
 * random, which changes nothing a buyer could tell: the deck is shuffled once
 * at settlement and only its size ever reaches the page, so any position is a
 * card nobody here could have known.
 *
 * The question is optional. An empty box sends `null`, which is "drew without
 * a question" and heads the reading "For this moment".
 */
export function QuestionPlaceholder({
  deckSize,
  asking,
  refused,
  onAsk,
}: {
  deckSize: number;
  asking: boolean;
  refused: boolean;
  onAsk: (position: number, question: string | null) => void;
}) {
  const id = useId();

  return (
    <section data-screen="question" className="mx-auto w-full max-w-[36.25rem] px-6 py-24 text-center">
      <h1 className="font-display text-h1 leading-none text-cream">{copy.heading}</h1>

      {refused ? (
        <p role="alert" className="mt-6 text-note leading-[1.3] text-champagne">
          {copy.refused}
        </p>
      ) : null}

      <form
        className="mt-8 flex flex-col items-stretch gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (asking || deckSize < 1) return;

          const typed = String(new FormData(event.currentTarget).get("question") ?? "").trim();

          onAsk(Math.floor(Math.random() * deckSize), typed === "" ? null : typed);
        }}
      >
        <label htmlFor={id} className="sr-only">
          {copy.label}
        </label>
        <textarea
          id={id}
          name="question"
          rows={3}
          maxLength={QUESTION_LIMIT}
          placeholder={copy.placeholder}
          className="field rounded-[clamp(0.5rem,1.04vw,1.25rem)] border-2 border-gold bg-ink/30 px-[1.35em] py-[0.9em] font-light text-note"
        />
        <p className="text-fine leading-[1.2] font-light text-champagne/73">{copy.optional}</p>

        <Button
          type="submit"
          variant="ghost"
          size="md"
          aria-busy={asking}
          disabled={deckSize < 1}
          className="mt-2 self-center"
        >
          {asking ? copy.drawing : copy.draw}
        </Button>
      </form>
    </section>
  );
}
