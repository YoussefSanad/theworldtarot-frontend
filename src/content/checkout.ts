import type { PaymentOutcome } from "@/lib/payment-outcome";
import { pickCopy } from "../lib/copy.ts";
import { currentLocale } from "../lib/locale.ts";
import en from "./locales/en/checkout.json" with { type: "json" };
import es from "./locales/es/checkout.json" with { type: "json" };

/**
 * The words on the confirmation screen. `backHref` stays here, being an address.
 *
 * **Two of the six sentences are built around a value** and are stored with
 * `{reading}` and `{recipient}` in them; `fill` puts the value in. The other
 * four take no argument and must keep ignoring the one their type gives them —
 * a body that started interpolating would put a product name into a sentence
 * about a payment that never happened.
 */
const copy = pickCopy(en, { es }, currentLocale());

/**
 * Substitutes `{name}` placeholders.
 *
 * An unknown key is left visible rather than blanked, for the reason
 * `content/redeem.ts` gives at its own copy of this: a sentence missing the
 * value it was built around reads as finished and is wrong, where one still
 * carrying `{reading}` is obviously broken.
 */
function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);
}

/**
 * The words on the confirmation screen.
 *
 * **Six of these seven screens are about money and only `received` is about a
 * reading.** That split replaced a flat rule on 30 August 2026 and the old rule
 * is worth stating, because everything below still runs on the half of it that
 * survived.
 *
 * ~~Every line here is about money and none of them is about a reading.~~ The
 * screen renders from a PaymentIntent; the reading is sent when the backend
 * **settles** the order on a verified webhook, which has not necessarily
 * happened by the time a customer reads this. So "Your reading is on its way"
 * is a promise made by the one part of the system that cannot know it.
 *
 * **The client made it anyway, knowingly, and that is why it is here** — see
 * #51, where the exposure was put to her in one line before this was built and
 * her answer is recorded. It is bounded: settlement is a webhook that arrives
 * in seconds, `ReconcileOrders` sweeps what does not, and a `succeeded`
 * PaymentIntent that never becomes a paid order is a fault we would be handling
 * regardless. She owns the promise to her customers; the code's job was to make
 * sure it was hers to make rather than one this file made for her quietly.
 *
 * **The rule that did not move**: the other six may still say nothing about a
 * reading. Four of them say no money was taken, and a screen that hedges about
 * a payment while promising a reading is worse than either. `check:confirmation`
 * holds both halves — one run per state, each declaring which side of the line
 * it is on.
 *
 * ~~The account line is deliberately soft~~ — the account sentence is gone with
 * it, replaced by the client's "A confirmation email is on its way." That mail
 * is the **receipt** everywhere in this codebase and in `CONTEXT.md`; she calls
 * it a confirmation email to her customers, and the customer's word is the one
 * that belongs in the copy. The name in the code has not moved.
 */

export type OutcomeCopy = {
  heading: string;
  /**
   * The paragraph under the amount, written from the name of the reading that
   * was bought.
   *
   * **A function on all four, spent by one.** Only `received` names the reading
   * — the three that report unfinished money have nothing to name it about —
   * but a `body` that were sometimes a string and sometimes a function would
   * put the branch in the component that renders it, and that component would
   * be choosing between two shapes of copy rather than rendering copy. This way
   * the screen asks every outcome the same question.
   */
  body: (reading: string) => string;
  /** Introduces the amount, when there is an amount to restate. */
  amountLabel: string;
};

export const checkoutCompleteCopy = {
  /**
   * The route's `<title>`, and the one string here that has to be true in all
   * seven states.
   *
   * It cannot vary by outcome: this is a static export and the outcome is only
   * known client-side, long after the metadata has shipped. So it names the
   * subject and never a result — four of these screens say in the body that no
   * payment was taken, and a tab reading "Payment received" above them is the
   * part of a page that gets screenshotted and re-read.
   */
  pageTitle: copy.pageTitle,
  /** Above the amount, whatever the outcome. */
  outcomes: {
    received: {
      heading: copy.outcomes.received.heading,
      /*
        `reading` is the noun phrase after "Your" — "Month Ahead Reading" where
        the record names a product this build has a page for, and
        `unnamedReading` below where it does not. Interpolated rather than
        written in, because this one screen serves every reading the site sells
        and the whole point of #51's second decision was that no product name
        and no amount is a literal in this file.

        **"within 24 hours" is a literal, and it is the one thing on this line
        that can go stale without anybody touching this file.** It is what every
        reading promises today and what the client's frame states as standard
        — see `delivery` on `ReadingPage` — so it is restated here rather than
        derived, which is what #51 asked for and no more. But `rushDelivery` in
        `content/reading-pages.ts` is a switch the CMS owns: turned on, 24 hours
        becomes the **paid** upgrade and standard delivery becomes something
        else, and this sentence would be handing the upgrade away on the one
        screen nobody re-reads. **Whoever flips that switch changes this line
        too**, and the delivery figure moves to `readingPageFor` the same way
        the name already has.
      */
      body: (reading) => fill(copy.outcomes.received.body, { reading }),
      amountLabel: copy.outcomes.received.amountLabel,
    },
    pending: {
      heading: copy.outcomes.pending.heading,
      body: () => copy.outcomes.pending.body,
      amountLabel: copy.outcomes.pending.amountLabel,
    },
    unpaid: {
      heading: copy.outcomes.unpaid.heading,
      body: () => copy.outcomes.unpaid.body,
      amountLabel: copy.outcomes.unpaid.amountLabel,
    },
    unfinished: {
      heading: copy.outcomes.unfinished.heading,
      body: () => copy.outcomes.unfinished.body,
      amountLabel: copy.outcomes.unfinished.amountLabel,
    },
  } satisfies Record<PaymentOutcome, OutcomeCopy>,

  /**
   * The eighth screen, and the only one that is not a `PaymentOutcome`: what
   * `received` says when what was paid for was a **gift**.
   *
   * **It is a variant of `received` and of nothing else.** The other six states
   * are untouched by gifting, and four of them say no money was taken — a
   * screen that hedges about a payment has nothing to add about who a present
   * went to, and a gift-shaped `unpaid` would be two hedges where one will do.
   * So this is chosen at render, on `received` alone, and the six keep the
   * words they have.
   *
   * **It promises no reading, because nobody has one.** A gift is not a reading
   * until it is **redeemed** — the recipient has not asked anything, and there
   * is nothing for anybody to write — so the sentence the client took on
   * herself for `received` on #51 has no counterpart here, and none is invented
   * for her. The delivery window is not stated for the same reason: the clock
   * starts at `asked_at`, which is a moment that has not happened. See the
   * backend's `docs/adr/0004-a-reading-is-a-row-of-its-own.md`.
   *
   * **What it does say is who it went to.** That is the one detail a gift buyer
   * can still have got wrong, the reason the panel takes the address twice, and
   * the last moment anybody can catch it — the code goes to the recipient and
   * the buyer never sees it. `check:confirmation` reads both halves: the
   * address is named, and no sentence claims a reading.
   *
   * **Ours, not the client's.** She has no gift confirmation frame, as she has
   * no gift panel — this goes to her with `giftingComing` and the rest of the
   * gift copy in `content/reading-pages.ts`.
   */
  giftReceived: {
    heading: copy.giftReceived.heading,
    /*
      `recipient` is the address the buyer typed, not a name — the panel asks
      for no name for the recipient, only for the **gift signature** of the
      person sending it, and quoting an address back is what lets a typo be
      seen. `unnamedRecipient` below stands in where the record has none.
    */
    body: (recipient) => fill(copy.giftReceived.body, { recipient }),
    amountLabel: copy.giftReceived.amountLabel,
  } satisfies OutcomeCopy,

  /**
   * The ninth screen: what `received` says when what was paid for was the
   * **Viewing Room pass**.
   *
   * **A variant of `received`, exactly as `giftReceived` is, and for the same
   * reason.** The other six outcomes report unfinished money and have nothing
   * pass-shaped to add — four of them say no payment was taken, and a screen
   * hedging about a payment while promising lifetime access is two screens in
   * one. So this is chosen at render, on `received` alone.
   *
   * ## Why it had to exist
   *
   * The pass goes through `ExpressCheckout` and `HostedCheckoutButton` — the
   * reading pages' own two roads, reused by `PaymentPanel` because they take a
   * product key and know nothing about readings — and so landed on `received`
   * like everything else. That screen said **"Your reading is on its way"** and
   * **"will be delivered within 24 hours"** to somebody who had bought neither
   * a reading nor anything that gets delivered, named it "reading" through
   * `unnamedReading` because `viewing-room-pass` has no `ReadingPage`, and then
   * offered BACK TO READINGS as the only way on. Four wrong answers on the one
   * screen a buyer re-reads.
   *
   * **Nothing is delivered and nothing is written**, so the delivery window is
   * absent here for `giftReceived`'s reason: there is no clock to start. What a
   * pass buyer got is access, and access is already theirs.
   *
   * ## The steps are the backend's behaviour, not encouragement
   *
   * `API_CONTRACT.md` section 2: the claim mail that carries a set-password
   * link **is sent only for an order that grants Viewing Room access**, and "in
   * practice this is a pass buyer choosing their first password". A reading
   * buyer is never sent one. So the one next step this screen can state is the
   * one the backend actually performs, and it is stated in the order it
   * happens: ~~the mail, then the password, then the room.~~ **From 24
   * November 2026** (#192, backend #135) the mail is the **welcome email**,
   * sent separately from the receipt to every pass buyer, and the steps are
   * the client's: the welcome email and its link, then signing in with it on
   * the next visit. The room is no longer a step, because the buyer is taken
   * into it after paying (**Entering after payment**).
   *
   * ~~**`hasViewingRoomAccess` hangs off the account**, so a buyer who never
   * claims one cannot watch anything — which is why the mail is named first and
   * the room second, rather than a gold button on its own with the account step
   * left for the buyer to discover at the paywall they just paid to pass.~~
   * **Struck 24 November 2026:** every pass buyer, an existing account
   * included, is entered by `POST /orders/enter` within its bounds (backend
   * #135), so the password is for later visits and not the way into the room
   * now. The link still comes first, because the second step uses it.
   *
   * A buyer who already had an account and was signed in when they bought skips
   * ~~all of that; the room simply opens~~ the ask: the room simply opens. The
   * wording is written to be true for them as well, which is why step one says
   * what has been sent rather than instructing them to go and do something.
   * They get the welcome email too (backend #135).
   */
  passReceived: {
    heading: copy.passReceived.heading,
    /*
      Takes the name and ignores it, so the shape still matches the other eight
      and the renderer asks every screen the same question. The product is
      named in the sentence itself: "The Living Tarot" is what the client calls
      the collection on the Viewing Room page, and it is a fixed name rather
      than a catalogue lookup — the pass is one product and always this one.
    */
    body: () => copy.passReceived.body,
    amountLabel: copy.passReceived.amountLabel,
    /** Introduces the pair below. */
    stepsLead: copy.passReceived.stepsLead,
    /**
     * The two steps, in the order the backend performs them.
     *
     * Copy rather than markup so the client can change the words without
     * touching a component, the way every other sentence on this screen can be.
     *
     * ~~"We have emailed you a link to choose a password and claim your
     * account." "Sign in with it and the Viewing Room opens, on this device and
     * any other."~~ **The client's words from 24 November 2026** (#192), naming
     * the welcome email that carries the link since backend #135.
     */
    steps: copy.passReceived.steps,
    /*
      ~~`claimSteps` and `setPasswordLabel`, the steps and the gold button
      SET YOUR PASSWORD for a first-time buyer the backend had handed the claim
      link to~~ (#170, 11 November 2026). **Removed 14 November 2026** (#185):
      that buyer is now signed in by having paid and taken straight to the
      room, so the screen never offers the link. ~~The receipt still carries
      it.~~ **From 24 November 2026** (backend #135) the welcome email carries
      it, sent separately from the receipt, and every pass buyer is signed in
      this way, an existing account included.
    */
    /**
     * Where the gold button stands while the backend is asked whether this
     * buyer may enter (#185): no button at all, because ENTER THE VIEWING ROOM
     * would open the paywall to somebody about to be signed in, and SIGN IN TO
     * ENTER would ask for a password they do not have yet. #185's own words.
     */
    takingYouIn: copy.passReceived.takingYouIn,
    /**
     * The gold button when the backend will not sign this buyer in: ~~a buyer
     * who already had an account,~~ a second browser, the fifteen minutes gone,
     * a pay token that travelled in a path, or no answer at all (#185).
     * `steps` above sit over it, and they point at the password link in the
     * ~~receipt~~ welcome email, which is the way in for all of them.
     * **Amended 24 November 2026** (backend #135): an existing account is
     * entered by `POST /orders/enter` like a new one, and the link moved from
     * the receipt to the welcome email.
     * In the client's capitals, like the other two buttons on this screen.
     */
    signInLabel: copy.passReceived.signInLabel,
    /** `/login/`, coming back to the room once signed in. */
    signInHref: "/login/?next=/viewing-room/",
    /**
     * The gold button, in the client's capitals and in her own words for this
     * control — `ENTER THE VIEWING ROOM` is what the paywall's button says, and
     * a buyer who just pressed it should land on a screen offering the same
     * door rather than a differently-worded one.
     */
    enterLabel: copy.passReceived.enterLabel,
    enterHref: "/viewing-room/",
  },

  /**
   * **The threshold** (#205): `received` for a One Card Reading that is not a
   * gift, a fourth variant beside `giftReceived` and `passReceived`.
   *
   * The prototype's stage I, "Arrive", word for word, as approved by Youssef;
   * Jennifer's approval of the screen is still owed, and this is its
   * placeholder. It promises the reading, which only `received` may: the
   * buyer's question is asked after payment, on the page the button opens
   * (ADR 0007, backend #140), so the reading is genuinely ready to begin.
   *
   * No amount and no BACK TO READINGS, because the prototype has neither: the
   * receipt restates the amount, and the only way on from here is in.
   */
  oneCardThreshold: {
    /** In the serif's gold capitals, above the display line. */
    eyebrow: copy.oneCardThreshold.eyebrow,
    /** The display line's small first half, "Your reading". */
    displayLead: copy.oneCardThreshold.displayLead,
    /** The display line itself, "Is Ready to Begin". */
    display: copy.oneCardThreshold.display,
    body: copy.oneCardThreshold.body,
    /** The gold button, once the reading link has arrived. */
    beginLabel: copy.oneCardThreshold.beginLabel,
    /** The same button, disabled, until it has. */
    preparingLabel: copy.oneCardThreshold.preparingLabel,
    /**
     * In place of the button, once thirty seconds have passed with no link: a
     * slow webhook. The receipt carries the same link.
     */
    onItsWay: copy.oneCardThreshold.onItsWay,
  },

  /**
   * The reading buyer's next steps, under `received` and under nothing else.
   *
   * **Why a reading screen needs them at all.** `received` already makes the
   * client's promise — the reading is coming, within 24 hours, and a
   * confirmation mail is on its way — and that sentence is #51's and is not
   * touched here. What it did not do was tell a buyer what to *do*, so the
   * screen ended on a paragraph and a BACK TO READINGS ghost button and read
   * as though it had stopped rather than finished. These are the same two
   * beats the pass screen states, for the same reason: the buyer should not
   * have to work out where the thing they paid for will appear.
   *
   * **They promise nothing new.** Step one restates the delivery already
   * promised above as the place it will arrive, and step two is the one piece
   * of advice this screen can give that the body does not: a reading arrives
   * by mail, and mail goes astray. Nothing here claims a reading has been
   * written — the backend settles the order, and `received` is already as far
   * as this screen may go. See the file header.
   *
   * **`received` only.** The six outcomes that report unfinished money have no
   * next step to offer but the one their own body already gives, which is to
   * try the payment again.
   */
  receivedSteps: {
    lead: copy.receivedSteps.lead,
    steps: copy.receivedSteps.steps,
  },

  /** While Stripe is being asked. Not a claim about anything. */
  checkingHeading: copy.checkingHeading,

  /**
   * Reached with nothing to read: no intent in the URL and none in this tab.
   *
   * The realistic way somebody gets here is not a mistyped address. It is a
   * payment panel that treated `nothing_to_pay` as "done" — which a `manual`
   * `PAYMENT_METHOD` answers for a perfectly unpaid order — and sent the
   * customer to a confirmation with no intent at all. **So this must not read
   * as a confirmation.** It says what is true (we cannot tell) and never that
   * anything was received.
   */
  unknownHeading: copy.unknownHeading,
  unknownBody: copy.unknownBody,

  /** Stripe answered, but not with an intent. Nothing to report either way. */
  errorHeading: copy.errorHeading,
  errorBody: copy.errorBody,

  /**
   * What `received.body` calls the thing that was bought when the record names
   * a product with no page here.
   *
   * Lower case, because it is read as the tail of "Your ___" and the sentence
   * is the same one either way: "Your reading has been received" beside "Your
   * Month Ahead Reading has been received". A screen that could not name the
   * product says less rather than something else.
   */
  unnamedReading: copy.unnamedReading,

  /**
   * What `giftReceived.body` calls the address when the record carries none.
   *
   * The ordinary way that happens is a record written before 3 September 2026,
   * when `giftRecipient` did not exist; the other is a gift order placed with
   * the address left blank, which `orderFormAccepts` refuses at the press
   * because it is a guard rather than a guarantee — and which the backend then
   * refuses with a 422, so that screen is reached by a reload rather than by a
   * payment.
   *
   * Phrased so the sentence stays true either way. "The address you gave" is
   * exactly as much as the screen knows, and it is better than naming the wrong
   * one — which is the failure this whole field exists to avoid.
   */
  unnamedRecipient: copy.unnamedRecipient,

  /**
   * ~~"Back to the readings"~~, and set in the client's capitals from 30 August
   * 2026 — the same form as `closingAction` on the reading page, which is
   * already the house treatment for this control.
   *
   * The `lowercase` class that used to sit on this button went with it. It was
   * there to render the old sentence-cased label in lower case, and left in
   * place it would have quietly swallowed every capital here.
   */
  backLabel: copy.backLabel,
  /**
   * ~~`/readings`~~ **Slashed 3 September 2026** (#82). `trailingSlash` exports
   * a directory of `index.html` files, so the unslashed form costs a 308 on the
   * way — the cost `redeemCopy.backHref` and `headerActions.cta` were both
   * moved for. It went unnoticed here because every road that reaches this
   * screen arrived from somewhere else; the redemption road made it this
   * screen's own inconsistency, since `redemptionHref` argues the slash three
   * files away and then routed a querent out through the unslashed form.
   */
  backHref: "/readings/",
} as const;
