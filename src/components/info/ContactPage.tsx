"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";

import { InfoHero } from "@/components/info/InfoHero";
import { Button } from "@/components/ui/Button";
import { SocialLinks } from "@/components/ui/SocialLinks";
import { CONTACT_LIMITS, contactCopy, contactFaqHref, fill } from "@/content/contact";
import { type ContactField, readContactFailure, sendContactMessage } from "@/lib/contact";
import { currentLocale } from "@/lib/locale";
import { subscribeToNewsletter } from "@/lib/newsletter";

/**
 * `/contact/`: a message form beside the social accounts.
 *
 * The form posts to `POST /api/v1/contact`, which is requested and not yet
 * built (`docs/plans/contact-endpoint-request.md`). "Keep me in touch" is the
 * footer's own newsletter endpoint, called only when ticked and only once the
 * message has gone. See `content/contact.ts` for why `sent` speaks about the
 * message alone.
 */
export function ContactPage() {
  return (
    <div className="pb-[clamp(4rem,8vw,8rem)]">
      <InfoHero eyebrow={contactCopy.eyebrow} title={contactCopy.heading}>
        <p className="info-prose mx-auto max-w-[40rem] text-center">{contactCopy.intro}</p>
      </InfoHero>

      <div className="mx-auto mt-[clamp(2.5rem,4vw,4.5rem)] grid w-full max-w-[min(72rem,100%)] gap-[clamp(2rem,3.5vw,4rem)] px-gutter lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="contact-form-heading" className="info-panel px-[clamp(1.25rem,4vw,3.5rem)] py-[clamp(1.75rem,4vw,3.25rem)]">
          <ContactForm />
        </section>

        <aside className="flex flex-col items-center gap-[clamp(1.25rem,1.8vw,2rem)] text-center lg:items-start lg:pt-[clamp(1.75rem,4vw,3.25rem)] lg:text-left">
          <div className="flex flex-col items-center gap-[0.9em] lg:items-start">
            <h2 className="font-display text-h3 text-champagne">{contactCopy.aside.heading}</h2>
            <p className="info-prose max-w-[26rem]">{contactCopy.aside.body}</p>
            <SocialLinks className="mt-[0.4em]" />
            <p className="max-w-[26rem] text-note text-ash">{contactCopy.aside.dmNote}</p>
          </div>

          <span aria-hidden className="h-px w-[min(12rem,100%)] bg-gradient-to-r from-transparent via-gold/60 to-transparent lg:from-gold/60 lg:via-gold/30" />

          <p className="text-note text-ash">
            {contactCopy.aside.faqLead}{" "}
            <Link href={contactFaqHref} className="text-champagne underline underline-offset-4 transition-colors hover:text-gold">
              {contactCopy.aside.faqLink}
            </Link>
          </p>
        </aside>
      </div>
    </div>
  );
}

type Status = "idle" | "sending" | "sent";

type Problem = { kind: "fields"; fields: ContactField[] } | { kind: "rate-limited" } | { kind: "unknown" };

/** The inputs the form validates itself before asking, in the order a reader meets them. */
const OWN_FIELDS = ["name", "email", "subject", "message"] as const;

function ContactForm() {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [messageLength, setMessageLength] = useState(0);

  const fieldErrors = new Set(problem?.kind === "fields" ? problem.fields : []);
  const fieldId = (name: string) => `${id}-${name}`;
  const errorId = (name: string) => `${id}-${name}-error`;

  function errorFor(name: ContactField): string {
    return fill(contactCopy.errors.fields[name], { min: CONTACT_LIMITS.messageMin });
  }

  /**
   * The browser's own checks, read rather than shown. `noValidate` keeps its
   * bubbles away (they ignore the site's type and colours), and each invalid
   * input gets the same sentence a 422 naming it would.
   */
  function invalidFields(form: HTMLFormElement): ContactField[] {
    return OWN_FIELDS.filter((name) => {
      const input = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;
      if (!input) return false;
      if (name === "message") return input.value.trim().length < CONTACT_LIMITS.messageMin || !input.validity.valid;
      if (name === "name") return input.value.trim().length === 0 || !input.validity.valid;
      return !input.validity.valid;
    });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;

    const form = event.currentTarget;
    const fields = new FormData(form);

    // The honeypot. A person never sees it; whatever fills it gets a quiet success.
    if (String(fields.get("website") ?? "") !== "") {
      setStatus("sent");
      return;
    }

    const invalid = invalidFields(form);
    if (invalid.length > 0) {
      setProblem({ kind: "fields", fields: invalid });
      (form.elements.namedItem(invalid[0]) as HTMLElement | null)?.focus();
      return;
    }

    const name = String(fields.get("name") ?? "");
    const email = String(fields.get("email") ?? "");
    const keepInTouch = fields.get("keepInTouch") === "on";

    setStatus("sending");

    try {
      await sendContactMessage({
        name,
        email,
        subject: String(fields.get("subject") ?? ""),
        message: String(fields.get("message") ?? ""),
        locale: currentLocale(),
      });
    } catch (cause: unknown) {
      console.error("The contact message was not sent.", cause);
      const failure = readContactFailure(cause);
      setProblem(failure);
      setStatus("idle");
      if (failure.kind === "fields") (form.elements.namedItem(failure.fields[0]) as HTMLElement | null)?.focus();
      return;
    }

    /*
      Only after the message has gone, and never awaited by the confirmation:
      the page promises nothing about the list, so a refusal here is logged
      and not shown.
    */
    if (keepInTouch) {
      subscribeToNewsletter({ email, name }).catch((cause: unknown) => {
        console.error("The keep-in-touch signup was refused.", cause);
      });
    }

    setProblem(null);
    setStatus("sent");
  }

  function startOver() {
    formRef.current?.reset();
    setMessageLength(0);
    setProblem(null);
    setStatus("idle");
  }

  if (status === "sent") {
    return (
      <div className="flex flex-col items-center py-[clamp(1.5rem,4vw,3rem)] text-center" aria-live="polite">
        <span aria-hidden className="font-serif text-h3 text-gold">✦</span>
        <h2 id="contact-form-heading" className="mt-3 font-display text-h2 text-champagne">
          {contactCopy.sent.heading}
        </h2>
        <p className="info-prose mt-2">{contactCopy.sent.body}</p>
        <button
          type="button"
          onClick={startOver}
          className="mt-[clamp(1.25rem,2vw,2rem)] cursor-pointer text-note text-champagne underline underline-offset-4 transition-colors hover:text-gold"
        >
          {contactCopy.sent.again}
        </button>
      </div>
    );
  }

  const sending = status === "sending";
  const nearLimit = messageLength > CONTACT_LIMITS.messageMax * 0.9;

  return (
    <>
      <h2 id="contact-form-heading" className="font-display text-h3 text-champagne">
        {contactCopy.form.heading}
      </h2>

      <form ref={formRef} onSubmit={onSubmit} noValidate className="mt-[clamp(1.25rem,2vw,2rem)] flex flex-col gap-[clamp(1rem,1.4vw,1.5rem)]">
        <div className="grid gap-[clamp(1rem,1.4vw,1.5rem)] md:grid-cols-2">
          <TextField
            id={fieldId("name")}
            name="name"
            label={contactCopy.form.nameLabel}
            autoComplete="name"
            maxLength={CONTACT_LIMITS.name}
            required
            disabled={sending}
            error={fieldErrors.has("name") ? errorFor("name") : undefined}
            errorId={errorId("name")}
          />
          <TextField
            id={fieldId("email")}
            name="email"
            type="email"
            label={contactCopy.form.emailLabel}
            autoComplete="email"
            maxLength={CONTACT_LIMITS.email}
            required
            disabled={sending}
            error={fieldErrors.has("email") ? errorFor("email") : undefined}
            errorId={errorId("email")}
          />
        </div>

        <TextField
          id={fieldId("subject")}
          name="subject"
          label={contactCopy.form.subjectLabel}
          optionalLabel={contactCopy.form.optional}
          maxLength={CONTACT_LIMITS.subject}
          disabled={sending}
          error={fieldErrors.has("subject") ? errorFor("subject") : undefined}
          errorId={errorId("subject")}
        />

        <div className="flex flex-col gap-2">
          <label htmlFor={fieldId("message")} className="text-note text-ash">
            {contactCopy.form.messageLabel}
          </label>
          <textarea
            id={fieldId("message")}
            name="message"
            required
            minLength={CONTACT_LIMITS.messageMin}
            maxLength={CONTACT_LIMITS.messageMax}
            disabled={sending}
            onChange={(event) => setMessageLength(event.target.value.length)}
            aria-invalid={fieldErrors.has("message") || undefined}
            aria-describedby={`${fieldId("message")}-count${fieldErrors.has("message") ? ` ${errorId("message")}` : ""}`}
            className="field contact-textarea px-3 py-2 text-note disabled:opacity-50"
          />
          <div className="flex items-start justify-between gap-4">
            {fieldErrors.has("message") ? (
              <p id={errorId("message")} className="text-fine text-champagne">
                {errorFor("message")}
              </p>
            ) : (
              <span />
            )}
            <p
              id={`${fieldId("message")}-count`}
              className={`shrink-0 text-fine tabular-nums transition-colors ${nearLimit ? "text-gold" : "text-ash/70"}`}
            >
              {fill(contactCopy.form.count, { count: messageLength, max: CONTACT_LIMITS.messageMax })}
            </p>
          </div>
        </div>

        {/* The honeypot: off-screen, out of the tab order, and named for a human who somehow reaches it. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor={fieldId("website")}>{contactCopy.form.honeypotLabel}</label>
          <input id={fieldId("website")} name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <label className="flex items-start gap-[0.65em] text-note text-mist">
          <input type="checkbox" name="keepInTouch" disabled={sending} className="contact-check disabled:opacity-50" />
          <span>
            <span className="text-champagne">{contactCopy.form.keepInTouch}</span>
            <span className="mt-1 block text-fine text-ash">{contactCopy.form.keepInTouchDetail}</span>
          </span>
        </label>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
          <div aria-live="polite" className="text-center text-note text-champagne sm:text-left">
            {problem && problem.kind !== "fields" ? <p>{contactCopy.errors[problem.kind]}</p> : null}
          </div>
          <Button type="submit" className="shrink-0 lowercase" busy={sending} busyLabel={contactCopy.form.sendingLabel}>
            {contactCopy.form.submitLabel}
          </Button>
        </div>
      </form>
    </>
  );
}

function TextField({
  id,
  name,
  label,
  optionalLabel,
  type = "text",
  autoComplete,
  maxLength,
  required = false,
  disabled,
  error,
  errorId,
}: {
  id: string;
  name: string;
  label: string;
  optionalLabel?: string;
  type?: "text" | "email";
  autoComplete?: string;
  maxLength: number;
  required?: boolean;
  disabled: boolean;
  error: string | undefined;
  errorId: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-note text-ash">
        {label}
        {optionalLabel ? <span className="text-ash/60"> ({optionalLabel})</span> : null}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="field px-3 py-2 text-note disabled:opacity-50"
      />
      {error ? (
        <p id={errorId} className="text-fine text-champagne">
          {error}
        </p>
      ) : null}
    </div>
  );
}
