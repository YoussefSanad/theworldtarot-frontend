/**
 * What the Contact form does under `next dev`, in place of mailing the client.
 *
 * Mirrors `newsletter-sim.ts`: a short wait so the sending state can be seen,
 * then success, and every **second** send in the same tab fails, so the
 * failure state (and the kept message) can be seen too without stubbing
 * anything. Open a new tab for another success.
 *
 * Imported dynamically by `sendContactMessage` behind a `NODE_ENV` check, so
 * none of this ships in a deployed bundle. Deleting this file and that block
 * is the whole removal.
 */

const ATTEMPTED = "wt.contact.attempted";

const LATENCY_MS = 1100;

export async function simulateContact(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));

  if (sessionStorage.getItem(ATTEMPTED)) {
    throw new Error("Simulated contact failure. Open a new tab for another success.");
  }

  sessionStorage.setItem(ATTEMPTED, "1");
}
