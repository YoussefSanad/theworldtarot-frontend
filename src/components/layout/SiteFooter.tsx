"use client";

import Link from "next/link";
import { Fragment } from "react";

import { NewsletterForm } from "@/components/layout/NewsletterForm";
import { SocialLinks } from "@/components/ui/SocialLinks";
import { chrome, copyright, footerNav, socialHeading } from "@/content/site";
import { surfaces } from "@/lib/assets";

export function SiteFooter() {
  return (
    <footer className="relative z-10 stack mt-[clamp(0.5rem,0.73vw,0.875rem)]">
      <div
        aria-hidden
        className="veil size-full"
        style={{ backgroundImage: `linear-gradient(var(--veil-ink), var(--veil-ink)), url(${surfaces.footer})` }}
      />

      <div className="shell shell--page relative flex flex-col items-center gap-[1.9em] px-gutter pt-[clamp(1.5rem,2.71vw,3.25rem)] pb-[clamp(1rem,1.46vw,1.75rem)]">
        <div className="flex w-full flex-col items-center gap-[2em] lg:flex-row lg:items-start lg:justify-between lg:gap-gutter">
          <NewsletterForm />

          <span aria-hidden className="hidden w-px self-stretch bg-ash lg:block" />

          {/* Kept from shrinking on desktop so the heading stays on one line beside the newsletter form. */}
          <section className="flex flex-col items-center gap-[0.9em] lg:shrink-0">
            <h2 className="font-display text-h2 text-ash lg:whitespace-nowrap">{socialHeading}</h2>
            <SocialLinks />
          </section>
        </div>

        {/* Margin rather than a wider column gap, which also sets nav-to-copyright. */}
        <nav
          aria-label={chrome.footerNavLabel}
          className="mt-[clamp(0.75rem,1.6vw,1.875rem)] flex flex-wrap items-center justify-center text-note text-ash"
        >
          {footerNav.map((link, index) => (
            <Fragment key={link.href}>
              {index > 0 ? <span aria-hidden className="px-[0.5em] opacity-70">I</span> : null}
              <Link href={link.href} className="transition-colors hover:text-gold">
                {link.label}
              </Link>
            </Fragment>
          ))}
        </nav>

        <p className="text-center text-note text-ash">{copyright}</p>
      </div>
    </footer>
  );
}
