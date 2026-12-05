import assert from "node:assert/strict";
import { test } from "node:test";

import { PUBLIC_ROUTES } from "../lib/routes.ts";
import { CONTACT_LIMITS, contactCopy, fill } from "./contact.ts";
import { faqCopy, faqStructuredData } from "./faq.ts";
import { LEGAL_PAGES, legalPage, type LegalSlug } from "./legal.ts";
import enContact from "./locales/en/contact.json" with { type: "json" };
import esContact from "./locales/es/contact.json" with { type: "json" };
import enFaq from "./locales/en/faq.json" with { type: "json" };
import esFaq from "./locales/es/faq.json" with { type: "json" };
import enLegal from "./locales/en/legal.json" with { type: "json" };
import esLegal from "./locales/es/legal.json" with { type: "json" };

/*
  FAQ, Contact and the two legal pages, December 2026.

  Ids are anchors (`/faq/#gift-expiry`, `/privacy/#your-rights`), so they must
  be unique on their page and identical in every language: an id that differed
  in Spanish would be a link that works in one language only.
*/

const SLUGS = Object.keys(LEGAL_PAGES) as LegalSlug[];

/** Group and item ids, in file order. They are keys in the JSON, never values. */
function faqIds(faq: typeof enFaq): string[] {
  return Object.entries(faq.groups).flatMap(([id, group]) => [id, ...Object.keys(group.items)]);
}

test("every FAQ group and item id is unique across the page", () => {
  const ids = faqIds(enFaq);
  assert.equal(new Set(ids).size, ids.length);
});

test("the Spanish FAQ carries exactly the English ids, in the same order", () => {
  assert.deepEqual(faqIds(esFaq), faqIds(enFaq));
});

test("every FAQ answer has at least one paragraph, and no paragraph is blank", () => {
  for (const group of faqCopy.groups) {
    for (const item of group.items) {
      assert.ok(item.answer.length > 0, item.id);
      for (const paragraph of item.answer) assert.ok(paragraph.trim().length > 0, item.id);
    }
  }
});

test("the FAQ's delivery times match the reading pages: 24 hours, and 48 for In-Depth", () => {
  const answer = enFaq.groups.readings.items["how-long-readings-take"].answer.join(" ");

  assert.ok(answer.includes("within 24 hours"));
  assert.ok(answer.includes("In-Depth Reading is delivered within 48 hours"));
});

test("the structured data describes every English question", () => {
  const data = faqStructuredData();
  const count = faqCopy.groups.reduce((sum, group) => sum + group.items.length, 0);

  assert.equal(data["@type"], "FAQPage");
  assert.equal(data.mainEntity.length, count);
});

test("each legal page has sections, and Spanish carries the same ids in the same order", () => {
  for (const slug of SLUGS) {
    const en = Object.keys(enLegal.pages[slug].sections);
    const es = Object.keys(esLegal.pages[slug].sections);

    assert.ok(en.length > 0, slug);
    assert.deepEqual(es, en, slug);
  }
});

test("legal paths are slashed, and a page is public exactly when it is no longer draft", () => {
  for (const slug of SLUGS) {
    const { path, draft } = legalPage(slug);

    assert.match(path, /^\/[a-z]+\/$/);
    assert.equal(PUBLIC_ROUTES.includes(path), !draft, `${slug}: flip draft and PUBLIC_ROUTES together`);
  }
});

test("the FAQ and Contact pages are public", () => {
  assert.ok(PUBLIC_ROUTES.includes("/faq/"));
  assert.ok(PUBLIC_ROUTES.includes("/contact/"));
});

test("the Contact page's Spanish has every key the English has", () => {
  const keys = (value: unknown, prefix = ""): string[] =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.entries(value).flatMap(([key, inner]) => keys(inner, `${prefix}${key}.`))
      : [prefix];

  assert.deepEqual(keys(esContact).sort(), keys(enContact).sort());
});

test("the keep-in-touch wording is the footer's consent sentence, since it is the same agreement", async () => {
  const { newsletter } = await import("./site.ts");

  assert.equal(contactCopy.form.keepInTouchDetail, newsletter.consent);
});

test("the message sentence names the minimum the form enforces", () => {
  assert.equal(
    fill(contactCopy.errors.fields.message, { min: CONTACT_LIMITS.messageMin }),
    "Please write a little more, at least 10 characters.",
  );
});
