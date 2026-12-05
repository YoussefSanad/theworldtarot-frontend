import { ApiRateLimitError, ApiValidationError, apiWrite } from "./api-write.ts";

/**
 * Sending the Contact page's message to the client.
 *
 * **`POST /api/v1/contact` does not exist yet.** It was requested on
 * 2 December 2026 in `docs/plans/contact-endpoint-request.md`, and every
 * shape here is the one proposed there. When the backend answers in
 * `API_CONTRACT.md`, that document wins and this file follows it.
 *
 * Built the way `lib/newsletter.ts` is: through the shared write client, a
 * `next dev` simulation so no developer mails the client, and a reader that
 * turns whatever was thrown into the few outcomes the form can say something
 * about.
 */

export type ContactMessage = {
  name: string;
  email: string;
  /** Omitted from the request when blank, rather than sent as `""`. */
  subject?: string;
  message: string;
  /** Which language to reply in. */
  locale?: string;
};

/** The fields a 422 can name that the form has a sentence for. */
export const CONTACT_FIELDS = ["name", "email", "subject", "message", "locale"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];

export async function sendContactMessage(message: ContactMessage): Promise<void> {
  /*
    The same guard as `subscribeToNewsletter`, and for a stronger reason: this
    endpoint sends mail to the client's own inbox. Dynamically imported so the
    simulation is absent from a deployed bundle. See `contact-sim.ts`.
  */
  if (process.env.NODE_ENV === "development") {
    const { simulateContact } = await import("./contact-sim.ts");

    return simulateContact();
  }

  const subject = message.subject?.trim();

  await apiWrite<{ received: boolean }>("/api/v1/contact", {
    name: message.name.trim(),
    email: message.email.trim(),
    ...(subject ? { subject } : {}),
    message: message.message.trim(),
    ...(message.locale ? { locale: message.locale } : {}),
  });
}

/**
 * Why a message was not sent.
 *
 * - `fields` names the inputs the backend refused, so the form can mark each one.
 * - `rate-limited` is a 429. The proposed limit counts per caller.
 * - `unknown` is everything else, **including a 404 from an endpoint that is
 *   not deployed yet**, an offline browser and a 500. The form keeps what was
 *   typed in every case.
 */
export type ContactFailure =
  | { kind: "fields"; fields: ContactField[] }
  | { kind: "rate-limited" }
  | { kind: "unknown" };

export function readContactFailure(cause: unknown): ContactFailure {
  if (cause instanceof ApiRateLimitError) return { kind: "rate-limited" };

  if (cause instanceof ApiValidationError) {
    const fields = CONTACT_FIELDS.filter((field) => cause.errors[field]?.length);

    /*
      A 422 naming only fields this form does not have (or none) is our bug or
      a contract that moved. Pointing the visitor at a field that is already
      correct would send them editing the wrong thing, so it reads as unknown.
    */
    if (fields.length > 0) return { kind: "fields", fields };
  }

  return { kind: "unknown" };
}
