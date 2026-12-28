import { drawnOn, yourReadingCopy } from "@/content/your-reading";
import type { Reading } from "@/lib/one-card/reading-link";

const { reading: copy } = yourReadingCopy;

/**
 * **A placeholder, which FE #210 (reading panel and polling) replaces.**
 *
 * The question of record (or "For this moment"), "Drawn {date}", and then
 * either the waiting line while `writing` or the reading's three sections once
 * `ready`. No shimmer, no 45 s line and no section-by-section entrance: those
 * are #210's.
 *
 * **Plain text, never HTML.** The reading's words are rendered as React text
 * nodes, which escape them; the contract says the same of the API's answer.
 */
export function ReadingPanelPlaceholder({ reading }: { reading: Reading }) {
  const drawn = drawnOn(reading.asked_at);
  const sections = reading.reading?.sections;

  return (
    <section data-reading-panel className="mx-auto mt-10 w-full max-w-[40rem] px-6 text-center">
      <h2 className="font-display text-h3 leading-tight text-cream break-words">
        {reading.question ?? copy.forThisMoment}
      </h2>
      {drawn ? (
        <p className="mt-3 font-serif text-fine tracking-[0.14em] text-gold uppercase">{drawn}</p>
      ) : null}

      {reading.state === "writing" ? (
        <p role="status" className="mt-8 font-serif text-note text-champagne">
          {copy.writing}
        </p>
      ) : null}

      {sections ? (
        <div className="mt-8 space-y-5 text-left font-light text-note leading-[1.45] text-mist">
          <p>{sections.card}</p>
          {sections.answer.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          <p className="pt-4 text-center font-serif text-fine tracking-[0.14em] text-gold uppercase">
            {copy.carry}
          </p>
          <p className="text-center font-serif text-champagne">{sections.carry}</p>
        </div>
      ) : null}
    </section>
  );
}
