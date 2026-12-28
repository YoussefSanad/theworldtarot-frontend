# The World Tarot — frontend

The website: a static Next.js export served from Cloudflare, talking to the
Laravel API at `theworldtarot-backend` over HTTP. Everything a visitor can buy,
read or be sent is defined by that API's contract; this file fixes the words
both sides use for it, so the same thing is not called three names across two
repositories.

## Language

### Buying

**Order**:
A record of what somebody chose and what it costs, created by
`POST /api/v1/orders` and priced by the backend from its own catalogue. It
exists before any money does and stays `pending` until it is settled.
_Avoid_: purchase, transaction, basket, cart, checkout (the last is the act, not the record)

**Settle**:
What makes an order paid. Only the backend settles an order, on a verified
Stripe webhook or by hand in the admin panel. A confirmation screen reports a
settlement; it never performs one.
_Avoid_: "flips to paid", "goes through", "completes"

**Pay token**:
The unguessable string returned with an order that carries the authority to pay
it. It is a credential: never in an address bar, a redirect, an analytics event
or a log. **And never in a request path, from 11 November 2026** (#170): it
goes to the backend only in request bodies, `/orders/pay` included, because a
path lands in every access log and the token is briefly enough to ~~read a
first-time pass buyer's claim link back~~ **sign a ~~first-time~~ pass buyer in,
from 14 November 2026** (#185, backend #128; see **Entering after payment**),
and any pass buyer from 24 November 2026 (backend #135).
_Avoid_: order token, payment token, order id (ids are sequential integers and are not this)

**Product key**:
A product's permanent, untranslated identifier — `month-ahead`, `one-card`,
`viewing-room-pass`. It is what an order line names, it is the same in every
language, and it is a fixed set the backend validates against.
_Avoid_: product id, SKU, slug, product name

**Order note**:
What one press puts on an order line, read off whichever of the panel's two
sections is mounted. On a self-purchase it is the customer's **question**, as
`lines[].question`. On a gift it is a **present** — the recipient's address,
the **gift signature** and the buyer's message — as `lines[].gift`, and the
line then carries **no** `question` at all until the **querent** asks one at
redemption. Sending both is a 422 keyed to the question. The confirm-address is
in neither: that field is a check on what the buyer typed rather than a third
thing they told us. `lib/order-note.ts` is where the two are told apart.

~~It is one free-text string, and a composed gift note in gift mode — "Gift
from … — send this reading to …" — because `POST /orders` has no field for any
of them.~~ **Struck 3 September 2026, when the stopgap ended as designed**
(decided 1 September 2026, #54). It ended a day late: the backend shipped
`lines[].gift` and the `gifts` table on 3 September and the panel kept composing
the sentence, so every gift bought in between was placed as an ordinary
self-purchase with a note on it — no `gifts` row, no code, no mail to the
recipient, nothing on the Gifts screen, and a reading queued for the **buyer**.
`giftNote` is deleted as that decision said it would be. **The `gift` flag on
the checkout record is not**, which is where that decision was wrong: its reader
turned out to be the confirmation rather than `questionFor`, and the screen is
reached after a round trip to Stripe with nothing else to tell it a present was
bought.
_Avoid_: "the question" for the gift case (it is not one), gift note, comment, note field, message

**Payment method**:
One way money arrives, as the backend's registry defines it. There are **two
Stripe methods**, not one, because they are two integrations that no parameter
reconciles: `stripe` creates a **hosted page** the browser is sent to, and
`stripe_wallet` creates a PaymentIntent the **express checkout element**
confirms against on our own page. The choice between them is made on the panel,
by which control the customer presses, rather than inside one sheet.
~~`stripe_wallet` is agreed with the backend and not yet published~~ — it went
live on **29 August 2026**, which is the moment ADR 0003 in that repository said
would publish it. **Both methods are now named** in the `/pay` call: the card
road sends `method: "stripe"` rather than leaving it to a default, so neither
road is the one the backend has to assume. Which methods an environment offers
is answered by `GET /payment-methods`, and an environment that offers no wallet
draws no wallet row. ~~Gift code redemption will be a third.~~ **Withdrawn 1 September 2026,
before it ever had a caller.** Redeeming collects nothing because the order was
paid at purchase, and there is no second order for a third method to settle —
so `gift_code` names a payment that does not happen. It is struck from
`API_CONTRACT.md` too; `GET /payment-methods` keeps the two it has. See the
backend's `docs/adr/0004-a-reading-is-a-row-of-its-own.md`.
_Avoid_: payment path, checkout option, wallet (a wallet is one presentation of `stripe_wallet`, not a method)

**Checkout button**:
The control on the reading panel that starts the hosted-page road: a press
places an **order**, starts its payment and sends the browser to Stripe. It is
`HostedCheckoutButton` in the code and `data-hosted-checkout` in the DOM. **It
names no payment method**, in its label or its identifier — the **hosted page**
offers whatever the Dashboard has turned on, so a button naming one would be
wrong the first time somebody pays with anything else.
~~`BuyNow`~~ — renamed **31 August 2026**, after the label moved three times in
three days ("Buy Now", "Continue to Checkout", "Pay Another Way") and left the
identifier naming copy that no longer existed. ~~"the card button", used twice
in this file~~: corrected in the same change, for the reason the label already
avoided the word.
Label history: ~~"Buy Now"~~, ~~"Continue to Checkout" from 29 August 2026~~,
~~"Pay Another Way" from 30 August 2026~~, **"Checkout" from 11 November
2026** (#169). The last move drops the contrast "Pay Another Way" drew against
the wallet buttons above it — the client's call, not an accident, so do not
revert it as one.
_Avoid_: Buy Now, Pay Another Way (labels it has worn, not what it is), card button, pay button. **Two document titles still say "card button"** — `docs/adr/0002-*` and `docs/plans/hosted-checkout.md` — and stay that way: they are dated records, each noting the rename.

**Hosted page**:
The Stripe Checkout Session the **checkout button** sends the browser to, at
`checkout.stripe.com`. Stripe collects the buyer's email and their payment
details there, and returns them to `/checkout/complete/` carrying an opaque
Session id. **It is styled from the Stripe Dashboard's branding screen and from
nowhere else** — there is no CSS, and branding is configured separately in test
and in live. A Session expires after 24 hours, so its URL is never stored: a
customer coming back calls `/pay` again and is handed a fresh one.
_Avoid_: checkout page, payment page, Stripe checkout (the act is a checkout; this is the page it happens on)

**Money**:
A currency and an integer count of its minor units, always together. Never a
float and never a bare number. Formatting is ours; the value is the backend's.
_Avoid_: price (as a number), amount on its own, cents

**Chosen currency**:
The currency a visitor explicitly picked from the header control. It is the only
currency value that ever travels: it rides on every product request as
`?currency=`, and the backend honours it exactly and stops detecting. Absent
until somebody presses a row, and absent is meaningful — see **cold**.
_Avoid_: selected currency, preferred currency, user currency, currency (bare — the bare word hides which of the three this is)

**Resolved currency**:
The currency the backend answered in, read off `price.currency` on the product
response. It is what the visitor is actually being charged in, and it is
display-only: it is remembered so the control has something to highlight on
`/login/`, `/set-password/` and `/checkout/complete/`, which fetch no product,
and it is **never sent back**. Sending it would turn a detected visitor into an
explicitly-choosing one on their second page load, and the border they crossed
since would never be noticed.

**A chosen currency and a resolved one disagree whenever the backend does not
sell in what was asked for**, and the control highlights the resolved one — so
somebody who asked for JPY and is being charged in USD is not shown as paying in
JPY. Choosing drops the resolution, or on the three pages above the highlight
would outlive the choice that produced it.
_Avoid_: detected currency (that is the backend's own resolution, on the `/currencies` response, which we never read — see `fetchCurrencies`), active currency, current currency

**Cold**:
A visitor who has chosen nothing. A cold request carries no `?currency=` at all
and is answered from the backend's `CF-IPCountry` detection, which is what makes
crossing a border re-price somebody. The static export is built cold, so it is
also the state every hydration render must report whatever storage holds — and
an effect that reads its currency from that render rather than from the store
asks cold for everybody, which is a mistake this codebase has made twice.
_Avoid_: default currency, fallback currency, anonymous (that is about identity, not pricing), first-time visitor (a cold visitor may have been here many times)

**Guest**:
A buyer with no session. Guests are the normal case at checkout: they supply a
name and an email, and an account with no password is created for them.
_Avoid_: anonymous user, visitor (a visitor is anyone; a guest is a guest *buyer*)

**Express checkout element**:
The Stripe element we mount in the payment panel, which draws the wallet
buttons. It is ours: its theme, type, height and border radius are ours to set,
within the range Stripe and the wallet vendor allow. It draws buttons; it
authorizes nothing. ~~It is off the reading page during the interim~~ — it is
**on the reading page from 29 August 2026**, above the **checkout button**, and the
interim it was waiting out has ended. It draws **nothing at all** on a device
with no wallet, and the row it sits in collapses to no height and no gap when it
does, so its absence costs the panel nothing.
_Avoid_: Apple Pay button, payment element (that is a different Stripe element, for cards), and **"the wallet button" as a name for _this_** — it draws buttons, plural, and which ones is Stripe's decision at runtime. ~~"wallet button" outright~~: corrected 29 August 2026, because it is the right name for the thing Stripe draws *inside* the element, which had no other name and which this file already used it for twice. The element is not a button; a wallet button is what it renders.

**Wallet sheet**:
The dialog the operating system opens when a wallet button is pressed — Apple's
or Google's, over our page, outside our document. It quotes Money and takes the
customer's authorization. It is **not ours**: we cannot style it, and the only
thing we control about it is the number it is given. A cancelled sheet has
created nothing. ~~Off the page during the same interim~~, and reachable from
29 August 2026 for the same reason the element above it is: it is opened by
that element, which is now rendered.

It is also the one thing in this vocabulary that **no automated check in this
repo can reach**. Stripe draws a wallet button only in Safari with a card in
Wallet, or in Chrome signed into Google Pay, on a registered payment method
domain — so `check:panel` proves the row and the collapse, and a real device is
what proves the sheet.
_Avoid_: Apple Pay popup, payment modal, checkout sheet, express checkout element (that is the button, this is the dialog)

### The reading itself

**Reading**:
A question somebody asked and the answer owed for it. **Becomes a row of its
own**, rather than a property of an order line — decided 1 September 2026 and
not yet built; the argument is the backend's
`docs/adr/0004-a-reading-is-a-row-of-its-own.md`. It exists from the moment
somebody **asks**, which is settlement on a self-purchase and **redemption** on
a gift, and it is the only thing in this system that is ever waiting to be
written.

**An order is not one.** An order is what somebody bought and what it cost; a
reading is what they asked. Those were the same event until a gift could be
bought in September and asked in December, and one row holding both cannot say
that a paid reading has no question yet.
_Avoid_: order, order line, fulfillment, delivery (the last two are what happens
to a reading, not what it is)

**Ask**:
The one moment a reading starts existing, and the only moment Jennifer is told
one is waiting. It was the clock the 24-hour rush would have run from — **the
rush is gone from the design, dropped 25 August 2026, and is not returning** —
but the reasoning survives it for any delivery promise counted from a purchase:
"within 24 hours" of a gift bought three months earlier is a promise about
nothing.
_Avoid_: submit, request, order, place (an order is placed; a reading is asked
for)

**Querent**:
The person a reading is for, whose question it answers and whose address it is
sent to. **The tarot's own word, taken because the three this vocabulary
already has are each wrong for it**: a **Customer** need not exist, since
nothing here makes the recipient of a gift sign up; a **Guest** is a *buyer*
with no session; and a **Recipient** is who a gift was addressed to rather than
who redeemed it.

On a self-purchase the querent is the buyer. On a gift they are whoever spent
the code, **which is usually and not always the recipient** — a forwarded email
is enough to part them, and the reading goes to the querent because that is the
person who asked.

**Their identity is asked for at redemption and never inherited from the gift.**
`gifts.recipient_email` is where the mail was sent, typed by somebody else and
unverified; the redemption page collects the querent's own address and name.
That is the first and only moment the person who will actually be read for says
who they are.
_Avoid_: recipient, reader, customer, end user

**Reading link**:
The private address a One Card buyer reaches their reading through,
`{website}/your-reading/#<token>`, one per paid One Card line. Added 27
December 2026 by backend `YoussefSanad/TheWorldTarot#140`, decided on epic
#139 and recorded in the backend's
`docs/adr/0007-the-pick-is-the-one-card-ask.md`; the page is #204 here. The
token is a **bearer credential**, like a **gift code**: minted by the
backend's `MarkOrderPaid` and nowhere else, so it exists only after payment;
48 random characters; it works forever and for whoever holds it. **In the page
address it sits only in the fragment**, which no server receives, and **it
reaches the API only in a JSON request body**, never in a path or a query
string. Held on the backend's `reading_links.token`. Here the page reads it
from `location.hash` in the browser, and `lib/one-card/reading-link.ts` is the
one place it becomes a request; `check:one-card` asserts it is in no URL and
no header the page sends.

_Avoid_: reading URL as the name of the thing (that is `reading_url`, the key
that carries it), order token, **pay token** (that is the order's, and is a
different credential), share link

**Deck**:
The cards a One Card buyer picks from, **fixed per purchase at settlement**:
shuffled once, each card dealt upright or reversed with equal odds, and stored
in order on the backend's `reading_links.deck`. The pick returns the card at
that position, so the same position always gives the same card the same way
up, whatever happens to the tab. Drawn from the cards on the website in `en`
that have a film, so it may hold fewer than 22. **Its order never leaves the
backend**; the API answers only `deck_size`, which is how many cards the wheel
draws.

_Avoid_: draw (that is the homepage's stateless `cards/draw`), pool (the cards a
deck is shuffled from), spread (the wheel the page lays the deck out on)

**By hand**:
A reading Jennifer writes herself, the backend's `ReadingStatus::ByHand`.
Every Three Card, Month Ahead and In Depth reading is one, and so is a One Card
reading the writer could not finish or whose deck was empty. **Her working list
is readings that are undelivered and by hand**, so an AI reading still being
written is never on it. The buyer of a One Card reading that goes by hand is
told by email (`ReadingOnItsWay`), and the page says "Jennifer is finishing
your reading personally". It is never shown as an error. Defined in the
backend's ADR 0007. The API's state is `by_hand`; the page's screen is
`by-hand` (`lib/one-card/screen.ts`).

_Avoid_: failed (the buyer is never told anything failed), manual, fallback as
the name of the state (it is the fallback's destination, and also simply how
three of the four readings are written)

### Gifting

~~Nothing in this section is built yet.~~ **Built on 3 September 2026**, across
F1 to F5 of #54: the panel takes a signature and the recipient's address twice,
the toggle is drawn from `is_giftable`, the confirmation has a gift screen that
promises no reading, and `/redeem/` resolves a code without spending it. The
vocabulary below was settled while planning on 1 September, written down before
the tickets were cut so that six of them would not each invent a word, and
nothing in it moved while they were built. The decisions behind it are
`docs/adr/0003-redemption-is-a-page-of-its-own.md` here and ADRs 0004 and 0005
in the backend.

**Gift**:
One purchase, addressed to somebody else. **A mode of an order rather than a
product or a second order**: the money, the currency and the line are exactly
what a self-purchase places, and what makes it a gift is a row beside it holding
the address the buyer typed.

**A gift is not a reading**, and the gap between them is the whole feature. It
becomes one when it is **redeemed**, and until then nobody has asked anything
and there is nothing anyone could write.
_Avoid_: gift card, voucher, credit (all three name an amount; a gift names one
reading and is worth the right price in every currency), gift reading

**Giftable**:
A property of the product, `is_giftable` on `/products`, and what decides whether
a reading's page draws GIFT A READING at all. **Not everything is**: `one-card`,
the Viewing Room pass and the rush are not, decided 2 September 2026. The rule is
enforced rather than trusted — `POST /orders` refuses a gift object on a line
that is not giftable instead of quietly dropping it.
_Avoid_: gift-enabled, `can_gift`, giftable as a property of the page rather than
the product

**Gift code**:
The string carrying the authority to redeem one gift, in a link the recipient
clicks and in the same characters printed underneath for them to type.

**A bearer credential like a pay token, with the opposite handling rule.** A pay
token may never reach an address bar; this one is built to. The two forms are
one authority, so **a link is never safer than the code inside it** and the
entropy has to be in the code — which is why it is **not derived from anything
about the gift**. `3CARD10021`, the client's example, names its own value and
can be counted to; `Order::mintPayToken` already argues that point for the
token beside it.
_Avoid_: voucher code, coupon, promo code, discount code (nothing here is
discounted), gift certificate, redemption token

**Redeem**:
The one moment a gift becomes a reading, and **the third word of that shape in
this vocabulary** — it is not **settle**, because no money moves and the order
was paid at purchase, and it is not **claim**, which finishes an account.
Single-use and atomic: what it spends is the code, and what it makes is the
reading.
_Avoid_: activate, use, cash in, **apply** (a code is *applied* to a basket;
this one meets no basket and reduces no total)

**Redemption page**:
`/redeem/`, one page for every reading rather than one per reading, and the only
place a code is entered. **Built 3 September 2026** (#74). It is a static export, so the code arrives as a query
parameter and never as a path segment.

**It is a reading page with the commerce taken out, not a bare question box.**
The querent is the one person who never chose the reading they are holding, so
the name, the artwork and what arrives are exactly what they most need. What
goes is everything that sells: no price, no wallet row, no checkout button, no
Gift a Reading.

**It ends at the confirmation and not on itself.** ~~The panel's third state is
the confirmation.~~ Struck 3 September 2026 (#82): spending the code replaces
the address with `/checkout/complete/`, so both roads through the shop end in
the same room. The words the querent reads there did not change — they are the
same `redeemCopy.asked` the panel drew — and the screen did.
_Avoid_: redemption form, gift page, claim page, unlock page

**Recipient**:
Who a gift was addressed to when it was bought — an email typed by somebody
else, unverified and unaccounted-for. **Not yet a querent** and possibly never
one: the gift may be forwarded, or never opened at all.
_Avoid_: giftee, receiver, querent (before redemption there is nobody to be one)

**Gift signature**:
The name the recipient is told the gift is from, and the only reason the buyer
is asked for one. It is **not the buyer's name**: an order may legitimately have
none since #52, a wallet supplies an address rather than a billing contact, and
"Mum" is a truer answer here than whatever is on the card.

**It is required**, which is a trust decision and not a completeness one. An
unsolicited email carrying a code, from a brand the recipient may never have
heard of, is phishing-shaped; a name they recognise is the single signal that
separates it from one. That is why the field cannot be optional even though the
message beside it is.

**Not "sender".** `App\Enums\Sender` is already the identity a mail leaves
from, in the repository that would send this one.
_Avoid_: sender, sender name, purchaser name, from name, buyer name

**Address confirmation**:
The second address box on the gift panel, and the only field in this system
whose value is never kept. Its whole job is that the **recipient**'s address was
typed twice by the person who knows it: it is compared with the first, trimmed
and case-folded, and then thrown away.

**Not a third thing the buyer told us.** It is a check on what they typed, so it
is not in the **order note**, it will not be a column on a **gift**, and an
order line quoting the same address twice would be Jennifer reading a form's
validation out of a table cell.

**It exists because the buyer never receives the code.** A mistyped address on
an ordinary purchase costs somebody a receipt they can ask for again; here it
sends a paid, non-expiring bearer credential to a stranger, with no expiry to
reclaim it and nothing in the buyer's hands to resend.
_Avoid_: confirm email, email confirmation (that is a mail asking somebody to
verify an address, which this is not), verification, second email, retype

### After the money

**Confirmation**:
The screen that tells a customer what happened to their payment, rendered from
the payment rather than from an order. It reports what our backend says about
the payment, ~~never what we hope it has since done~~ — and on **one** of its
seven states it also promises the reading itself.

**It is also where a redemption lands, from 3 September 2026** (#82), and that
road is not about a payment at all: no money moved for the **querent**, nothing
is asked of `POST /orders/status`, no amount is painted and none of the seven
states is reachable. What it renders is the answer that spent the code, carried
here in the tab under a random handle. The **Redemption page** is still where a
code is entered; this is where one ends up. `docs/adr/0003` is amended for it.

That exception is the client's, made knowingly on #51 (30 August 2026) and not
the code's to make or to take back: the `received` screen says the reading is on
its way and names it, from the product key the checkout left in the tab. **The
other six still may not.** Four of them say no money was taken, and a screen
that hedges about a payment while promising a reading is worse than either
half. `scripts/check-confirmation.mjs` holds the line, one run per state.

**Both roads land here and they do not paint the same way.** The hosted page's
`success_url` is reached only after Stripe has taken the payment, so that road
says so at once and verifies behind it. The wallet's `return_url` is reached
**whatever happened**, so that road asks before it says anything — a green tick
shown to somebody who was never charged is the one thing this screen may never
produce.
_Avoid_: success page, thank you page, receipt

**Receipt**:
The email the backend sends when an order settles. Not a page and not ours.
~~For a pass order it also carries the **claim link**.~~ **From 24 November
2026** (backend `YoussefSanad/TheWorldTarot#135`, #192 here) a pass order's
receipt carries no set or reset link: that moved to the **welcome email**, and
the receipt's call to action is ENTER THE VIEWING ROOM again.
_Avoid_: confirmation email — **in this vocabulary and in the code, not in what
a customer reads**. The confirmation screen says "A confirmation email is on its
way" because that is the client's line and the words a buyer knows the mail by;
nothing that names the thing in either repository moved. The two are allowed to
differ here in a way the rest of this file's entries are not, and stating that
is cheaper than the next person renaming one to match the other.

**Welcome email**:
The email the backend sends to every Viewing Room pass buyer, separately from
and after the **receipt**, carrying the **claim link**. **From 24 November
2026** (backend #135, the client's answer to #126's decision 6). A buyer with no
password gets a set-password link and one who already has a password gets a
reset link, under the same wording, because `/set-password/` refuses an account
that already has a password. Both carry `next=/viewing-room/`, and the link
lasts 60 minutes, after which the way in is "Forgotten your password?" on the
sign in page (`login.forgotPrompt`, the words the email uses). A reading buyer is never sent one. Not ours, like the receipt; the pass
confirmation's steps name it ("We have sent you a welcome email…").
_Avoid_: claim mail, activation email, the receipt (it no longer carries the link)

**Claim link**:
The link ~~in that email~~ in the **welcome email** (from 24 November 2026,
backend #135; in the receipt before it) inviting a buyer with no password to
set one. It points at our `/set-password/`, and it is the reason that page has
to exist before the first real payment.

~~**From 11 November 2026 (#170, backend #122) the confirmation can show it too**,
as SET YOUR PASSWORD on the pass screen. It is the receipt's own link, the same
token, handed back by `POST /orders/status` for a first-time pass buyer for
fifteen minutes after settlement; using either copy spends both. Whenever no
whole link arrives the pass screen is what it was. `lib/claim-link.ts` reads it.~~
**Struck 14 November 2026** (#185, decided on backend #126): the confirmation
no longer shows the claim link, and `lib/claim-link.ts` is gone. A first-time
pass buyer goes straight into the room instead (**Entering after payment**).
~~The link lives only in the receipt again, for later visits, and there is no
separate welcome email.~~ **Struck 24 November 2026** (backend #135): the link
lives only in the **welcome email**, for later visits. `POST /orders/status`
keeps its `set_password_link` and `set_password_url` keys, answering `"none"`
and `null` once backend #128 retires the hand-over; this site reads neither.
_Avoid_: activation link, ~~welcome email~~ (the mail that carries it from
24 November 2026, not the link), invite

**Entering after payment**:
A ~~first-time~~ Viewing Room pass buyer, signed in by having paid and taken from
the confirmation straight to `/viewing-room/`, with no password step. **From
14 November 2026** (#185 here, `YoussefSanad/TheWorldTarot#128` there, decided
on backend #126), for a first-time buyer; **for every pass buyer, an existing
account included, from 24 November 2026** (backend #135, reversing #126's
decision 1). The pass screen calls `POST /api/v1/orders/enter` with the
**pay token** in the body, cookie credentials and CSRF, as `/login` is called,
once the screen shows a received payment and the masthead knows nobody is
signed in. Anybody already signed in means no call. Nothing on this site changed
for #135: a repeat buyer now gets a 200, which the screen already follows.

**The backend decides who enters, and this site cannot.** It starts a session
only for a paid pass order ~~whose account that payment made (no password, no
other order)~~ with a customer, within fifteen minutes of settlement, for a
token that never travelled in a path, and once. A 200 is that session: the
masthead takes the customer it answered and the address is replaced with the
room. A 409 is "not settled yet", asked again on `ENTRY_RETRY_DELAYS_MS` (one
second first, thirty in all). Every other answer, and a 409 past thirty
seconds, is SIGN IN TO ENTER, to `/login/?next=/viewing-room/`, under steps
that point at the password link in the ~~receipt~~ **welcome email** (from
24 November 2026, #192). Until the answer the screen says "Taking you in" where
the button goes, never the room's door and never the sign in.
`lib/enter-after-payment.ts`.

~~**An existing account is never entered this way** (backend #126, decision 1):
the address typed at Stripe is unverified, so a buyer who already has a
password or an earlier order signs in as anybody else does.~~ **Reversed
24 November 2026** (backend #135): an existing account is entered by
`POST /orders/enter` within the same bounds as a new one. The address typed at
Stripe is still unverified, so somebody paying with another person's address
is signed in to that person's existing account; the backend's `CONTEXT.md`
records that as an accepted risk, reopened by any new `auth:sanctum` route.
The refusals that remain are a second browser, the fifteen minutes gone, a
second call, a token that travelled in a path, and no pass line.
_Avoid_: auto sign in, auto login, magic link (nothing is mailed), claim (that
finishes an account; this does not)

**Return path**:
Where a visitor goes after signing in, carried as `?next=` on `/login/` and ~~passed
on by `/set-password/` and `/reset-password/` to their sign-in link~~. ~~**Amended
27 October 2026** (#150): a claim with a safe next signs in automatically with
the password just set and replaces the route with next, but only after a fresh
session read confirms nobody is signed in. No automatic sign in happens if a
session already exists or its state is still unknown. Reset and the claim's
sign-in-failure fallback still pass next to their sign-in link.~~ **Amended
12 November 2026** (#177): since `YoussefSanad/TheWorldTarot#124` the backend
signs the customer in on a successful claim **or reset** and answers who, so
both pages go straight to a safe next, or, with none, wherever a freshly
signed-in customer goes (`landingFor`: the Viewing Room for a pass holder, the
homepage otherwise). A different customer already signed in in the browser is
replaced, because holding a live link proves the mailbox. Against a backend from
before #124 the write answers nobody, and the #150 behaviour above is what
happens, unchanged; the page shows the success screen, with next on its sign-in
link, whenever the write succeeded and nobody was signed in. **Corrected
14 November 2026:** backend #124 was dropped (its PR #125 closed unmerged), so
no deployed backend signs anybody in from a password link. The "before #124"
path, #150's behaviour, is the one that runs on staging and production, and
the fallback stays. It is checked
by `safeReturnPath` (`src/lib/return-path.ts`), an allow-list of same-origin paths,
and anything else falls back to ~~`/readings/`~~ `landingFor`. ~~The claim link
itself does not carry one yet: backend #102 is to add a single fixed value to
it, and these pages already read it when it arrives.~~ The claim link carries
`next=/viewing-room/` since backend #102, and a pass ~~receipt's~~ reset link does
since backend #114 (in the **welcome email** from 24 November 2026, backend
#135).
_Avoid_: redirect, callback URL, returnTo (`return_to` is the checkout's product
key and means something else)

### Environments

**Integration origin**:
The one HTTPS hostname the checkout is proved on: `staging.theworldtarot.com`,
against `staging-api.theworldtarot.com`. Singular deliberately — Stripe
registers exact hostnames as payment method domains, so a per-branch preview URL
would need re-registering every branch and would fail by silently not rendering
a wallet button.
_Avoid_: preview URL, staging frontend, branch deploy, the Laravel Cloud platform URL

**Stateful origin**:
An origin the backend has listed in `SANCTUM_STATEFUL_DOMAINS`. Requests from
one carry a session cookie, and every write from one needs an `X-XSRF-TOKEN`
header or the API answers 419. Our staging origin is already one, so checkout is
not exempt even though it never signs anybody in.
_Avoid_: trusted origin, allowed origin (that is CORS, which is a separate list)
