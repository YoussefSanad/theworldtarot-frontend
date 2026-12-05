/**
 * The FAQ's ornament: an eight-pointed star, a long four-point star over a
 * shorter diagonal one, drawn in gold line. The fill layer is separate so CSS
 * can light it without redrawing the outline (`.faq-star-fill`).
 *
 * SVG rather than a crop of the frame ornaments, because those exports are
 * about 20px bitmaps and this has to turn and scale with the question's type.
 * Decorative: the button beside it carries the meaning, so it is hidden from
 * assistive technology.
 *
 * `className` **replaces** `faq-star` rather than adding to it: the contents
 * panel's heading uses a small, still, filled copy (`.toc-star`) and must not
 * inherit the accordion's dimmed, animated state.
 */
export function StarMark({ className = "faq-star" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={className}>
      <g className="faq-star-fill" fill="currentColor">
        <path d="M12 1 14.2 9.8 23 12 14.2 14.2 12 23 9.8 14.2 1 12 9.8 9.8Z" />
        <path d="M12 5 13.3 10.7 19 12 13.3 13.3 12 19 10.7 13.3 5 12 10.7 10.7Z" transform="rotate(45 12 12)" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinejoin="round">
        <path d="M12 1 14.2 9.8 23 12 14.2 14.2 12 23 9.8 14.2 1 12 9.8 9.8Z" />
        <path d="M12 5 13.3 10.7 19 12 13.3 13.3 12 19 10.7 13.3 5 12 10.7 10.7Z" transform="rotate(45 12 12)" />
      </g>
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    </svg>
  );
}
