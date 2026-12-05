# FAQ, Contact and legal pages: design

**Date:** 2 December 2026 · **Branch:** `legal-and-faq-pages` (with `translation-baseline` merged in, `2a3e848`)

> **Revised after the first review (2 December 2026):**
> - The Refund Policy page is dropped, because the client has none. "No refunds" stays in the Terms and the FAQ, and the footer link is gone.
> - The "last updated" line and the back-to-top link are removed.
> - The FAQ's horizontal group links are replaced by the same sticky "On this page" column the legal pages use (`OnThisPage`). Clicking a link glides to the section.
> - Sticky needed `body` to be `overflow-x: clip` (see `app/layout.tsx`).
> - Eyebrows now match the Readings page tagline style.
>
> Where the text below disagrees, this note wins.

## Intent

Five routes that the footer and nav already link to, all 404 today:
**Contact, FAQ, Refund Policy, Privacy Policy, Terms & Conditions**. They are
the last pages missing from a complete site before launch. There are no client
designs for them, so they must read as part of the app ("Mystical Luxury",
restrained over flashy) using only the existing tokens, fonts, ornaments and
atmospheres. They must work at desktop, tablet and mobile sizes. All their copy
lives in the en/es message catalogue, like every other page.

## Goals

- `/faq/`, `/contact/`, `/privacy/`, `/terms/`, `/refunds/` built, with trailing slashes.
- FAQ: an animated, accessible accordion with an ornament on each item.
- Contact: a new message form posting to a new `POST /api/v1/contact`
  (requested from the backend in `docs/plans/contact-endpoint-request.md`).
  It reuses the footer form's endpoint for an optional "keep me in touch" box,
  and reuses its plumbing (shared write client, honeypot, failure reading,
  dev simulation).
- Every string in `src/content/locales/{en,es}/`, Spanish written in full
  (tú register, accented capitals, brand names untranslated).
- Responsive from 320px to 2000px+.

## Non-goals

- Sending messages through `POST /api/v1/newsletter`. It accepts only `email`,
  `name` and `consent`, so a message would be lost and the sender subscribed
  to marketing. Messages go to the new `/contact` endpoint only.
- Changing the backend contract from here. The request is a document for them.
- Final legal wording. We are not writing legal terms.
- Backend-served FAQ or legal content. The contract lists it under "Still to
  design". The catalogue shape below is meant to map onto it cleanly if it
  ever arrives.

## Anti-goals

- Legal placeholder copy that could be mistaken for final terms and get indexed.
- An accordion that only works with a mouse, or hides its answers from search engines and screen readers.
- Anything flashy: no bounce, glow pulses or spinning.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Copy in the en/es JSON catalogue (`pickCopy`), merged in from `translation-baseline` | Works now and matches all 15 existing modules. Moving to the backend later means swapping the JSON for a fetch. |
| B | Backend fields per language | Endpoint not designed, so this blocks on the backend. |
| C | Hardcoded English | Fastest, but has to be redone for Spanish. |

For Contact, three options were weighed: a page that only offers the
newsletter signup and socials (ships today, but nobody can send a message),
posting a message form to `/newsletter` (rejected: loses every message), and
**a real message form on a new `/contact` endpoint (chosen)**, with the
newsletter endpoint reused for an opt-in box.

## Design

### Shared shell

- `PageAtmosphere variant="card-reference"`, the dark navy sky the sign in
  page uses. The wrapper is a plain `div` with no `relative` (see the note in
  `login/page.tsx`).
- A centred reading column, `shell` measure plus `px-gutter`. Title in
  `font-display` gold, Divider `ornate` beneath it. Body in Gill Sans,
  `text-mist`. Section headings in Cinzel (`font-serif`) gold.
- Tokens only. Any new size comes from the 1920px/19.2 rule in `src/app/README.md`.

### FAQ (`/faq/`)

- Grouped by topic. Each group has a Cinzel label and a list of items. Draft groups:
  **Readings, The Viewing Room, Gifts, Payment & Account.**
- Each item is a `<button aria-expanded aria-controls>` holding the question,
  followed by a `role="region"` answer. The answer stays in the DOM (rendered,
  not lazy), so the text is in the static export for search engines and
  find-in-page. Collapsed answers are `inert` so their links are not tab stops.
- **Animation:** the answer wrapper transitions `grid-template-rows: 0fr → 1fr`
  together with an opacity fade, about 300–400ms, ease-out. Under
  `prefers-reduced-motion` it opens instantly.
- **Ornament:** `ornaments.stud` (or `ruleEnd`, whichever reads better at
  that size) sits before each question. Closed, it is dimmed. Open, it turns
  full gold and rotates a quarter turn. A gold hairline separates items.
  Hovering and focus keep the site's gold focus ring.
- More than one item can be open at a time. Each item has an `id`, and
  `/faq/#<id>` opens that item and scrolls to it. Other pages can then link to
  a specific answer.
- `FAQPage` JSON-LD from the same copy.
- **Draft answers** use facts already established in the project and contract:
  readings fulfilled offline as a PDF by email, lifetime Viewing Room access,
  gifts never expire, no refunds, card and wallet payments via Stripe, sign in
  with the emailed link. They are flagged for client review.

### Legal pages (`/privacy/`, `/terms/`, `/refunds/`)

- One `LegalPage` component and one JSON shape:
  `{ title, updated, intro, sections: [{ id, heading, body: string[] }] }`.
- Desktop (≥ `lg`): two columns. On the left, a sticky "On this page" list
  linking to section ids. On the right, numbered sections. Tablet and mobile:
  the contents list sits above the sections as a compact list.
- **Placeholder wording**, marked `draft: true` in the copy. While it is
  draft, the page is `index: false` (out of search and the sitemap) and shows
  a discreet "Draft wording, awaiting review" line under the date. Changing
  that one flag publishes the page.
- The refund page's draft states the contract's position: readings are
  personal and delivered digitally, so there are no refunds. It invites
  contact through the Contact page.

### Contact (`/contact/`)

- **Layout:** heading and a short invitation. Desktop: the form in an
  `OrnateFrame` panel on the left, an aside on the right with the social
  links ("or find us on…") and a pointer to the FAQ. Tablet and mobile: stacked,
  form first.
- **Form:** name (required, max 40), email (required, max 254), subject
  (optional, max 120), message (textarea, required, 10–5000, with a live
  character count near the limit), an optional "Keep me in touch" checkbox
  carrying the footer's consent wording, the hidden `website` honeypot and a
  gold submit button. Field styles match the footer form's controls (ghost
  fill, gold focus).
- **`lib/contact.ts`**, modelled on `lib/newsletter.ts`: `sendContactMessage()`
  through `apiWrite`, a `next dev` simulation (`contact-sim.ts`,
  dynamically imported) so no developer mails the client, and
  `readContactFailure()` mapping a 422 to the fields it names, 429 to
  rate-limited, everything else to unknown. Unit-tested like `newsletter.test.ts`.
- **The opt-in box:** after `/contact` succeeds, and only if ticked, call the
  existing `subscribeToNewsletter()`. If that second call fails it fails
  silently. The confirmation only ever speaks about the message, and the
  newsletter contract forbids promising list membership anyway.
- **States:** idle, sending (button relabelled, as the footer does), sent (the
  form is replaced by a confirmation that promises no reply time), failed
  (an inline message by field for 422; for rate-limited/unknown, a sentence
  pointing at Instagram/Facebook DMs). **The typed message is kept on any
  failure.**
- **Until the backend ships `/contact`**, deployed builds land in the
  unknown-failure state. That is honest and keeps what was typed. The request
  is `docs/plans/contact-endpoint-request.md`.
- **Reuse:** the footer's social `<ul>` is extracted into `SocialLinks`
  (`components/ui/`), used by both. The footer's output does not change.

### Wiring

- `site.ts`: `/faq`, `/contact`, `/terms`, `/privacy`, `/refunds` become
  slashed hrefs (nav and footer). `nav-active` already normalises.
- `lib/routes.ts` `PUBLIC_ROUTES`: add `/faq/` and `/contact/`. Legal routes
  join it only once they are no longer draft.
- New catalogue modules: `faq`, `legal`, `contact`, each `pickCopy(en, { es })`.
  `check:translations` should stay at about 97%.
- Tests in the existing node:test style: copy shapes, unique FAQ/section ids,
  slashed hrefs, draft pages kept out of `PUBLIC_ROUTES`, es keys mirroring en.

## Left to the builder

The exact ornament crop and size, the easing curve, the column widths
(derived from the token rules), the final FAQ question list within the
groups above, and the placeholder legal section headings.

## Verification

`npx tsc --noEmit`, `npm test`, `npm run lint` (11 warnings baseline),
`npm run check:translations`. No dev-server or browser checks: the user
reviews the visuals.
