# Request: `POST /api/v1/contact`

**From the frontend, 2 December 2026.** For the backend team. It proposes a
shape, and nothing here is built against a deployed endpoint yet. Your
`API_CONTRACT.md` stays the authority. Answer in it and we will follow what
it says, not this file.

## Why

The site's `/contact/` page needs a way for a visitor to send the client a
message: a question about a reading, a mistyped email at checkout, a gift
that has not arrived. Nothing today can carry one. `POST /api/v1/newsletter`
accepts `email`, `name` and `consent` only, so a message posted there would be
dropped and the sender subscribed to marketing to send it. We will not do
that, and we need an endpoint of its own.

The page also offers an optional "keep me in touch" checkbox. **That stays on
the existing `/api/v1/newsletter`, called by us as a second request only
when the box is ticked.** You do not need to build anything for it. It is
mentioned so you know why the same address may arrive at both endpoints a
moment apart.

## Proposed request

Flat, no locale segment, no authentication, the same as `/newsletter`.

```json
{
  "name": "Jennifer",
  "email": "someone@example.com",
  "subject": "My reading has not arrived",
  "message": "I ordered a Month Ahead reading on Monday and…",
  "locale": "es"
}
```

- **`name` required**, trimmed, **max 40**, matching `/newsletter`'s cap so one field rule serves both forms
- **`email` required**, trimmed and lowercased before validation, **max 254** (RFC 5321), as on `/newsletter`
- **`subject` optional**, trimmed, **max 120**. Omitted, not sent empty, when the visitor leaves it blank
- **`message` required**, trimmed, **min 10, max 5000**
- **`locale` optional**, one of the languages `GET /api/v1/languages` publishes. It tells the client which language to reply in. Anything else is a 422 on `locale`, not a fallback
- **`website` is a honeypot**, as on `/newsletter`: anything that fills it gets an ordinary success and is discarded

## Proposed responses

**202 Accepted**, queued like `/newsletter`, so a slow mail provider never
fails the request:

```json
{ "received": true }
```

We will word the confirmation as "your message is on its way", **not** as a
promise of a reply or a reply time. Tell us if you would rather we said less.

**422** in the shape every other write already answers, which our shared
client (`ApiValidationError`) already reads:

```json
{ "message": "…", "errors": { "email": ["…"], "message": ["…"] } }
```

We show the visitor the field each key names, so **please key errors by the
field names above**.

**429** with `Retry-After`. We suggest **3 a minute and 20 a day per IP**:
a person writes one message, and this endpoint sends mail to a real inbox.

## What we think should happen with the message

Your call. These are our assumptions, so please correct them:

1. **Emailed to the client's inbox**, with **`Reply-To` set to the sender's
   address**, so she answers by pressing Reply. The `From` stays your sending
   domain, so it passes SPF/DKIM.
2. The subject line carries the visitor's subject, or a fixed "Website
   message" without one, plus the locale, e.g. `[es] My reading has not arrived`.
3. **No automatic confirmation mail to the sender.** The address is unverified,
   and an auto-reply to whatever anyone types turns this endpoint into a way to
   send mail from your domain to strangers. The on-page confirmation is enough.
4. Storing messages (an admin list) would be nice to have, not required.

## Questions for you

1. Which inbox receives them, and is that configured per environment so staging
   does not mail the client? (`/newsletter`'s `NEWSLETTER_DRIVER=log` is the
   model we have in mind.)
2. Are the field limits above acceptable, or do you have house limits?
3. Rough timing, so we know how long the page ships without a working form.

## What the frontend does until this exists

The form is built against this shape. Under `next dev` it answers itself, the
way `newsletter-sim.ts` does, so no developer mails the client. On a deployed
build, until the endpoint answers, a submit fails (404/5xx). It shows a
"could not send" message that points the visitor at Instagram and Facebook DMs,
**and their message stays in the form** so nothing they typed is lost.
