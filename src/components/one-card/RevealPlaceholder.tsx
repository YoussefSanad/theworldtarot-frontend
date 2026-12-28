import { CardStill } from "@/components/one-card/CardStill";
import type { ReadingCard } from "@/lib/one-card/reading-link";

/**
 * **A placeholder, which FE #209 (draw, film loading, reveal) replaces.**
 *
 * The first visit's reveal, as a plain still: the real one plays the signed
 * film the ask answered with, turns the card over, and turns it again if it
 * was dealt reversed. The film URL is not touched here, so nothing on this
 * page requests a film yet.
 */
export function RevealPlaceholder({ card }: { card: ReadingCard }) {
  return (
    <div data-reveal>
      <CardStill card={card} />
    </div>
  );
}
