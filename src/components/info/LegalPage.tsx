"use client";

import Link from "next/link";

import { InfoHero } from "@/components/info/InfoHero";
import { OnThisPage, toRoman } from "@/components/info/OnThisPage";
import { legalChrome, legalContactHref, legalPage, type LegalSlug } from "@/content/legal";

/**
 * `/privacy/` and `/terms/`: one layout, two sets of words.
 *
 * **Sections are numbered in Roman numerals**, the way the Major Arcana are,
 * which is the one flourish this page allows itself: legal copy should read
 * as plainly as anything on the site. The contents ride along beside the text
 * on desktop; see `OnThisPage`.
 */
export function LegalPage({ slug }: { slug: LegalSlug }) {
  const page = legalPage(slug);

  return (
    <div className="pb-[clamp(4rem,8vw,8rem)]">
      <InfoHero title={page.title} />

      <div className="mx-auto mt-[clamp(2.5rem,4vw,4.5rem)] grid w-full max-w-[min(76rem,100%)] gap-[clamp(1.75rem,3vw,3.5rem)] px-gutter lg:grid-cols-[minmax(13rem,17rem)_1fr] lg:items-start">
        <OnThisPage
          label={legalChrome.contentsLabel}
          items={page.sections.map((section) => ({ id: section.id, label: section.heading }))}
        />

        <article className="info-panel px-[clamp(1.25rem,4vw,4rem)] py-[clamp(1.75rem,4vw,3.75rem)]">
          <div className="info-prose">
            {page.intro.map((paragraph) => (
              <p key={paragraph} className="text-champagne">
                {paragraph}
              </p>
            ))}
          </div>

          {page.sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-heading`}
              className="mt-[clamp(2rem,3vw,3rem)] scroll-mt-8 border-t border-gold/20 pt-[clamp(1.5rem,2.4vw,2.5rem)]"
            >
              <h2
                id={`${section.id}-heading`}
                className="flex items-baseline gap-[0.6em] font-serif text-card-lead tracking-[0.04em] text-gold"
              >
                <span className="legal-numeral text-card-label">{toRoman(index + 1)}.</span>
                <span>{section.heading}</span>
              </h2>
              <div className="info-prose mt-[0.8em]">
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}

          <p className="mt-[clamp(2.5rem,4vw,4rem)] border-t border-gold/20 pt-[clamp(1.5rem,2.4vw,2.5rem)] text-center text-note text-ash">
            {legalChrome.questionsLead}{" "}
            <Link href={legalContactHref} className="text-champagne underline underline-offset-4 transition-colors hover:text-gold">
              {legalChrome.questionsLink}
            </Link>
          </p>
        </article>
      </div>
    </div>
  );
}
