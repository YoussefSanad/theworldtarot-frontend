import { yourReadingCopy } from "@/content/your-reading";
import { cn } from "@/lib/cn";
import type { ReadingCard } from "@/lib/one-card/reading-link";

/**
 * The drawn card at rest: its still, its name, and "Reversed" when it was dealt
 * that way. No motion, and no film.
 *
 * Shared by the by-hand screen, which keeps the card if one was drawn, and by
 * the placeholders below until FE #209 and #210 replace them.
 *
 * **A plain `<img>`, not `next/image`**: the still is the backend's URL, and a
 * static export with `images.unoptimized` has nothing to optimise it with.
 * Reversed is the same still turned half a turn, which is how the prototype
 * shows it.
 */
export function CardStill({ card, className }: { card: ReadingCard; className?: string }) {
  return (
    <figure data-card-still className={cn("mx-auto flex w-full max-w-[16.25rem] flex-col items-center", className)}>
      <img
        src={card.image}
        alt={card.name}
        width={449}
        height={743}
        className={cn("block h-auto w-full max-w-[min(16.25rem,64vw)] rounded-[5px]", card.reversed && "rotate-180")}
      />

      <figcaption className="mt-5 text-center">
        <span className="block font-display text-h3 leading-none text-cream">{card.name}</span>
        {card.reversed ? (
          <span className="mt-2 block font-serif text-fine tracking-[0.12em] text-gold uppercase">
            {yourReadingCopy.card.reversed}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
