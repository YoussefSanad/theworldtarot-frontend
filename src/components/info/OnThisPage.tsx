"use client";

import { useEffect, useState } from "react";

import { StarMark } from "@/components/info/StarMark";

/**
 * The contents column the legal pages and the FAQ share.
 *
 * A panel of its own, a quieter sibling of the content panel beside it (same
 * gold hairline and deep blue, less shadow, smaller radius), so it reads as
 * a made thing rather than text floating on the sky. From `lg` up it rides
 * along beside the text (`sticky`, which works only because `body` is
 * `overflow-x: clip`; see `app/layout.tsx`) and marks the section being read
 * with a gold bar. On a short window it scrolls inside itself. Below `lg` the
 * same panel sits above the text, unstuck: a sticky column would cost a phone
 * half its width.
 *
 * **A click glides rather than jumps**, and the address still changes to the
 * section's hash, so the link stays shareable and Back behaves. Under
 * `prefers-reduced-motion` the move is instant.
 *
 * Numbered in Roman numerals, the way the Major Arcana are.
 */
export function OnThisPage({ label, items }: { label: string; items: readonly { id: string; label: string }[] }) {
  const active = useActiveSection(items.map((item) => item.id));

  function glideTo(event: React.MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) return;

    event.preventDefault();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    window.history.pushState(null, "", `#${id}`);
  }

  return (
    <nav aria-label={label} className="toc-panel lg:sticky lg:top-8">
      <h2 className="flex items-center gap-[0.6em] border-b border-gold/20 pb-[0.75em] font-serif text-fine tracking-[0.22em] text-gold-soft uppercase">
        <StarMark className="toc-star" />
        {label}
      </h2>
      <ol className="mt-[0.6em] text-note">
        {items.map((item, index) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={(event) => glideTo(event, item.id)}
              aria-current={active === item.id ? "true" : undefined}
              className="legal-toc-link"
            >
              <span className="legal-numeral text-right">{toRoman(index + 1)}.</span>
              <span>{item.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The section the reader is in: the first one whose box crosses the upper
 * third of the viewport. An IntersectionObserver rather than a scroll handler,
 * so nothing runs while the page is still.
 */
function useActiveSection(ids: readonly string[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(undefined);
  const key = ids.join("|");

  useEffect(() => {
    const sections = key
      .split("|")
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);

    const visible = new Set<string>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const first = sections.find((section) => visible.has(section.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "0px 0px -66% 0px" },
    );

    for (const section of sections) observer.observe(section);

    return () => observer.disconnect();
  }, [key]);

  return active;
}

const NUMERALS: [number, string][] = [
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

/** 1 to 39 is all a contents list here will ever need. */
export function toRoman(value: number): string {
  let rest = value;
  let out = "";
  for (const [amount, numeral] of NUMERALS) {
    while (rest >= amount) {
      out += numeral;
      rest -= amount;
    }
  }
  return out;
}
