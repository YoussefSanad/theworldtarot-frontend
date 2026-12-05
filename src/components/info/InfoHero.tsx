"use client";

import type { ReactNode } from "react";

import { Divider } from "@/components/ui/Divider";

/**
 * The opening of every info page (FAQ, Contact, Privacy, Terms): a
 * Cinzel eyebrow, the title in Magically, the ornate rule, and whatever the
 * page says beneath it.
 *
 * A client component for the reason every component that prints copy is one
 * here: Spanish is read from a stored preference after hydration, so the
 * export's English is replaced in the browser, and that only happens below a
 * client boundary. See `LanguageBoundary`.
 */
export function InfoHero({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="mx-auto flex w-full max-w-[min(56rem,100%)] flex-col items-center px-gutter pt-[clamp(3rem,6vw,6.5rem)] text-center">
      {eyebrow ? <p className="info-eyebrow">{eyebrow}</p> : null}
      <h1 className="mt-[0.4em] font-display text-h1 text-champagne glow-text">{title}</h1>
      <Divider variant="ornate" className="mt-[clamp(0.75rem,1.4vw,1.5rem)] w-[min(100%,26rem)]" />
      {children ? <div className="mt-[clamp(1rem,1.6vw,1.75rem)] w-full">{children}</div> : null}
    </header>
  );
}
