import { CardStill } from "@/components/one-card/CardStill";
import { Button, ButtonLink } from "@/components/ui/Button";
import { yourReadingCopy } from "@/content/your-reading";
import type { ReadingCard } from "@/lib/one-card/reading-link";

/**
 * The screens of `/your-reading/` that never move: loading, unknown, by hand
 * and offline. They are this ticket's (FE #204) to keep; the motion tickets
 * replace the placeholders beside them, not these.
 *
 * Each carries `data-screen`, which is what `check:one-card` reads to know
 * which screen is up without matching copy that is Jennifer's to change.
 */

const SECTION = "mx-auto w-full max-w-[36.25rem] px-6 py-24 text-center";

/**
 * **The night sky with nothing in it. No spinner.** The page is `body`'s own
 * night, and FE #206 brings the stars. The words are for a screen reader only:
 * a sighted buyer sees the sky the reading opens into, not a wait.
 */
export function LoadingScreen() {
  return (
    <section data-screen="loading" aria-busy="true" className="min-h-[60vh]">
      <p role="status" className="sr-only">
        {yourReadingCopy.loading}
      </p>
    </section>
  );
}

/**
 * An unknown link, and an address with nothing in its fragment. The backend
 * answers every unknown token the same 404 so a guess learns nothing, and the
 * page says one sentence for all of them.
 */
export function UnknownScreen() {
  return (
    <section data-screen="unknown" className={SECTION}>
      <h1 className="font-display text-h2 leading-tight text-cream">{yourReadingCopy.unknown.heading}</h1>
      <ButtonLink href={yourReadingCopy.contactHref} variant="ghost" size="md" className="mt-10">
        {yourReadingCopy.unknown.contact}
      </ButtonLink>
    </section>
  );
}

/**
 * Jennifer is finishing the reading herself: the writer could not, or the
 * deck was empty at settlement. **Never an error**, so nothing here is styled
 * or worded as one. The card stays if one was drawn.
 */
export function ByHandScreen({ card }: { card: ReadingCard | null }) {
  return (
    <section data-screen="by-hand" className={SECTION}>
      {card ? <CardStill card={card} className="mb-10" /> : null}
      <p className="font-serif text-body leading-[1.25] text-gold">{yourReadingCopy.byHand}</p>
    </section>
  );
}

/**
 * Not a state: a network failure, a 5xx or a throttle. It says nothing about
 * the reading, which is still there, so the one thing offered is to ask again.
 */
export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <section data-screen="offline" className={SECTION}>
      <p role="alert" className="font-serif text-body leading-[1.25] text-champagne">
        {yourReadingCopy.offline.heading}
      </p>
      <Button type="button" variant="ghost" size="md" className="mt-10" onClick={onRetry}>
        {yourReadingCopy.offline.retry}
      </Button>
    </section>
  );
}
