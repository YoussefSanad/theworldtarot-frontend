"use client";

import { useCallback, useEffect, useState } from "react";

import { InfoHero } from "@/components/info/InfoHero";
import { OnThisPage } from "@/components/info/OnThisPage";
import { StarMark } from "@/components/info/StarMark";
import { ButtonLink } from "@/components/ui/Button";
import { faqContactHref, faqCopy, type FaqItem } from "@/content/faq";

/**
 * `/faq/`: the questions in topic groups, each an accordion row.
 *
 * **More than one answer may be open.** Closing one when another opens moves
 * the page under the reader's eye, and comparing two answers is a fair thing
 * to want.
 *
 * **Answers are always in the DOM.** Collapsed is a zero-height grid track
 * plus `inert`, never an unmounted node, so every answer is in the static
 * export for search and find-in-page, and the `FAQPage` structured data on
 * the route describes text that is actually on the page.
 *
 * **`/faq/#<item-id>` opens that answer** and scrolls to it, on arrival and on
 * a later hash change, so any page can link to one answer.
 */
export function FaqPage() {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = useCallback((id: string) => {
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    const ids = new Set(faqCopy.groups.flatMap((group) => group.items.map((item) => item.id)));

    function openFromHash() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!ids.has(id)) return;

      setOpen((previous) => new Set(previous).add(id));
      // After the open state paints, so the row is measured at its open height.
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    }

    const arrival = requestAnimationFrame(openFromHash);
    window.addEventListener("hashchange", openFromHash);

    return () => {
      cancelAnimationFrame(arrival);
      window.removeEventListener("hashchange", openFromHash);
    };
  }, []);

  return (
    <div className="pb-[clamp(4rem,8vw,8rem)]">
      <InfoHero eyebrow={faqCopy.eyebrow} title={faqCopy.title}>
        <p className="info-prose mx-auto max-w-[40rem] text-center">{faqCopy.intro}</p>
      </InfoHero>

      <div className="mx-auto mt-[clamp(2.5rem,4vw,4.5rem)] grid w-full max-w-[min(76rem,100%)] gap-[clamp(1.75rem,3vw,3.5rem)] px-gutter lg:grid-cols-[minmax(13rem,17rem)_1fr] lg:items-start">
        <OnThisPage
          label={faqCopy.contentsLabel}
          items={faqCopy.groups.map((group) => ({ id: group.id, label: group.heading }))}
        />

        <div className="flex min-w-0 flex-col gap-[clamp(2.5rem,4vw,4.5rem)]">
          {faqCopy.groups.map((group) => (
            <section key={group.id} id={group.id} aria-labelledby={`${group.id}-heading`} className="scroll-mt-8">
              <h2
                id={`${group.id}-heading`}
                className="info-rule-heading font-serif text-card-lead tracking-[0.12em] text-gold uppercase"
              >
                {group.heading}
              </h2>

              <div className="info-panel mt-[clamp(1rem,1.6vw,1.75rem)] px-[clamp(1.1rem,3vw,2.75rem)] py-[clamp(0.25rem,0.6vw,0.75rem)]">
                {group.items.map((item) => (
                  <FaqRow key={item.id} item={item} isOpen={open.has(item.id)} onToggle={toggle} />
                ))}
              </div>
            </section>
          ))}

          <section className="flex flex-col items-center text-center">
            <h2 className="font-display text-h3 text-champagne">{faqCopy.closing.heading}</h2>
            <p className="info-prose mt-[0.4em]">{faqCopy.closing.body}</p>
            <ButtonLink href={faqContactHref} className="mt-[clamp(1.25rem,1.8vw,2rem)]">
              {faqCopy.closing.linkLabel}
            </ButtonLink>
          </section>
        </div>
      </div>
    </div>
  );
}

function FaqRow({
  item,
  isOpen,
  onToggle,
}: {
  item: FaqItem;
  isOpen: boolean;
  onToggle: (id: string) => void;
}) {
  const questionId = `${item.id}-question`;
  const answerId = `${item.id}-answer`;

  return (
    <div id={item.id} className="faq-item scroll-mt-8" data-open={isOpen}>
      <h3>
        <button
          type="button"
          id={questionId}
          aria-expanded={isOpen}
          aria-controls={answerId}
          onClick={() => onToggle(item.id)}
          className="faq-trigger"
        >
          <StarMark />
          <span className="faq-question">{item.question}</span>
          <span aria-hidden className="faq-toggle" />
        </button>
      </h3>

      <div id={answerId} role="region" aria-labelledby={questionId} className="faq-answer" inert={!isOpen}>
        <div className="faq-answer-inner">
          {/*
            From `sm` up, indented to the question's own left edge: the star
            (1.35em of the question's size) plus the trigger's grid gap. On a
            phone that indent is width the answer cannot spare.
          */}
          <div className="info-prose pb-[clamp(1.1rem,1.6vw,1.6rem)] sm:pl-[calc(var(--text-card-label)*1.35+clamp(0.75rem,1.2vw,1.25rem))]">
            {item.answer.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
