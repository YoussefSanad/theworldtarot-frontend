"use client";

import { PageAtmosphere } from "@/components/layout/PageAtmosphere";
import { Container, Section } from "@/components/layout/Section";
import { BeyondTheGate } from "@/components/reading/BeyondTheGate";
import { ReadingFeatures } from "@/components/reading/ReadingFeatures";
import { ReadingHero } from "@/components/reading/ReadingHero";
import { ReadingOrder } from "@/components/reading/ReadingOrder";
import { ReadingPanel } from "@/components/reading/ReadingPanel";
import { ReadingTestimonial } from "@/components/reading/ReadingTestimonial";
import { WhatYouGet } from "@/components/reading/WhatYouGet";
import { ClosingSaying } from "@/components/readings/ClosingSaying";
import { monthAhead, readingPageChrome } from "@/content/reading-pages";

/**
 * The Month Ahead page, which no longer shares `ReadingPresentation`'s layout:
 * the client draws it as two panels side by side, the reading and its checkout
 * on the left, what arrives on the right.
 *
 * **A client component for `ReadingForSale`'s reason.** The route is a server
 * component, so a `monthAhead` it rendered would be resolved once, at build
 * time, in English. Imported here, it comes from this bundle's copy and reads
 * in the visitor's language. See `LanguageBoundary`.
 */
export function MonthAheadForSale() {
  /*
    The backdrop is scoped to the page's own content, as it is on the readings
    index and for the same reason — the client's frames draw no site footer and
    ours is opaque, so a room anchored to the layout column would spend its
    height behind the footer and never be seen. See the note in
    `../page.tsx`; `isolate` keeps its `-z-10` inside this box.

    No mobile offset here, unlike the index. That page hangs a night sky from
    the top of this box and needs to clear a transparent masthead; this one
    stands its room on the floor and opens on flat colour, so there is no edge
    at the top to hide.
  */
  return (
    <div className="relative isolate">
      <PageAtmosphere variant="reading" />

      {/*
        Figma sets the pair 144px under a frame that draws no masthead; ours
        renders one, so this is only the air between the two. 79px of floor
        under the panels before the props.
      */}
      <Section padding="none" className="pt-[clamp(1rem,2.6vw,3.125rem)]">
        <Container width="reading">
          {/*
            687 + 58 + 686. `items-start` because the two panels are different
            heights and the client draws them that way — the left one runs 54px
            longer. Below `lg` they stack in source order, which is the order
            the desktop frame reads in too.
          */}
          <div className="grid gap-y-[clamp(2rem,4.17vw,5rem)] lg:grid-cols-2 lg:items-start lg:gap-x-[calc(min(3.021vw,3.625rem)*0.81)]">
            {/*
              Left: the reading, then the order — the question or, in gift
              mode, the recipient, and the payment under it. That is the one
              stateful thing on the page; see `ReadingOrder`.

              Top padding is 78px of the 687px panel, which also clears the
              half of the moon hanging below the border. See `ReadingPanel`.

              The sky is this panel's fill, the way the wash is the other
              one's — Figma draws it behind the page, cut to this panel's box.
              See `.reading-panel-sky`.
            */}
            <ReadingPanel moon bodyClassName="reading-panel-sky px-[4.44cqw] pt-[11.35cqw] pb-[8.59cqw]">
              <ReadingHero reading={monthAhead} />
              <ReadingOrder reading={monthAhead} />
            </ReadingPanel>

            {/*
              Right: what arrives, where it leads, and somebody who bought it.
              The wash is Figma's `right-panel-bg` — a flat `#0a1421` at 51%,
              which is `--color-ink`, so it ships as a colour rather than a
              682x1987 export. Both panels are filled, and neither the same
              way: the left one holds weather, this one settles the room
              behind the half of the page that explains.
            */}
            <ReadingPanel
              /*
                Her PSD steps this panel below the other one so the pair
                reads in order rather than as two equals — the reading and
                its checkout first, then what arrives. The drop is the
                gutter between them, so the stagger is one unit of the
                grid's own rhythm and scales with it. `lg` only: stacked,
                the order is the source order and a top margin would just
                be a wider gap.
              */
              className="lg:mt-[calc(min(3.021vw,3.625rem)*0.81)]"
              bodyClassName="bg-ink/50 px-[4.37cqw] pt-[17.93cqw] pb-[5.69cqw]"
            >
              <WhatYouGet reading={monthAhead} />
              <BeyondTheGate />
              <ReadingTestimonial reading={monthAhead} />
            </ReadingPanel>
          </div>
        </Container>
      </Section>

      {/*
        The compass row at the size the other two reading pages draw it. This
        page left `.reading-page` when it took its own layout — its panels
        carry their own factors — but `ReadingFeatures` sizes its compasses and
        gaps off `--reading-scale`, and at 1 a 132px compass leaves the column
        beside it short of "Each reading unfolds through the": that prop ran to
        three lines and the row stopped lining up. The scale only, not the
        rhythm, so the air above the row stays this page's own.
      */}
      <div className="[--reading-scale:0.85]">
        <ReadingFeatures />
      </div>

      {/*
        The frame draws this button and gives it nowhere to go. On a page that
        sells one reading it belongs at that reading's checkout, and that
        checkout is on this page — so it returns to the panel rather than
        leaving for one. The pages that sell nothing in particular send the
        same button to the readings index instead; see `content/site.ts` and
        `closingCta` in `content/home.ts`.
      */}
      <ClosingSaying
        saying={monthAhead.closing}
        action={{ label: readingPageChrome.closingAction, href: `#${readingPageChrome.checkout.anchor}` }}
        tone="champagne"
        width="reading"
      />
    </div>
  );
}
