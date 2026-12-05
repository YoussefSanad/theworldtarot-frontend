import Link from "next/link";

import { SocialIcon } from "@/components/ui/SocialIcon";
import { socialLinks } from "@/content/site";
import { cn } from "@/lib/cn";

/**
 * The round gold social buttons, drawn by the footer and the Contact page.
 *
 * Moved out of `SiteFooter` unchanged in December 2026 so the two cannot
 * drift. Same gold as the newsletter's submit, so `.btn-gold` carries the
 * gradient, the ink-deep glyph colour and the hover glow rather than this
 * restating them.
 */
export function SocialLinks({ className }: { className?: string }) {
  return (
    <ul className={cn("flex items-center gap-[1.5rem]", className)}>
      {socialLinks.map((item) => (
        <li key={item.label}>
          <Link
            href={item.href}
            aria-label={item.label}
            className="btn btn-gold size-[2.75rem] rounded-full [--btn-hover-scale:1.08]"
          >
            <SocialIcon name={item.icon} className="size-[1.5rem]" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
