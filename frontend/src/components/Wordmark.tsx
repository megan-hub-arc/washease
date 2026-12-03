"use client";

import { useId, type SVGProps } from "react";

/**
 * The WashEase mark: a machine door seen head on, water resting in the bottom
 * of the drum. It is built from solid shapes rather than hairlines so it still
 * reads at the 20px it occupies in the sidebar, and it carries the brand's two
 * water tones without needing a second colour from whatever sits behind it.
 */
export function WashEaseMark({
  rounded = true,
  ...props
}: SVGProps<SVGSVGElement> & { rounded?: boolean }) {
  // The clip needs an id unique to this instance: the mark renders more than
  // once on a page (sidebar and loading state), and a shared id lets the water
  // escape the drum in every copy after the first.
  const clip = `washease-drum-${useId().replace(/:/g, "")}`;

  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      {rounded && <rect width="32" height="32" rx="9" fill="var(--accent, #10596b)" />}
      <circle cx="16" cy="16" r="10.25" fill="#ffffff" />
      <clipPath id={clip}>
        <circle cx="16" cy="16" r="10.25" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {/* The waterline sits just above centre, so the drum reads as in use. */}
        <path
          d="M-2 15.9c2.6 0 2.6-2.4 5.2-2.4s2.6 2.4 5.2 2.4 2.6-2.4 5.2-2.4 2.6 2.4 5.2 2.4 2.6-2.4 5.2-2.4 2.6 2.4 5.2 2.4V34H-2z"
          fill="var(--accent-soft, #2a8ba1)"
        />
      </g>
      <circle cx="19.4" cy="11.2" r="1.7" fill="#ffffff" opacity="0.55" />
      <circle cx="13.1" cy="19.2" r="1.5" fill="#ffffff" opacity="0.4" />
      <circle cx="17.8" cy="21.4" r="1" fill="#ffffff" opacity="0.32" />
      <circle cx="16" cy="16" r="10.25" fill="none" stroke="var(--accent, #10596b)" strokeOpacity="0.16" strokeWidth="1" />
    </svg>
  );
}

/**
 * The full lockup. The name splits across the two brand tones rather than
 * across two weights, which keeps it legible when it is set small.
 */
export default function Wordmark({
  size = "md",
  subtitle,
}: {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
}) {
  const mark = size === "lg" ? "h-9 w-9" : size === "sm" ? "h-5 w-5" : "h-7 w-7";
  const name = size === "lg" ? "text-[20px]" : size === "sm" ? "text-[13px]" : "text-[15px]";

  return (
    <span className="flex items-center gap-2.5">
      <WashEaseMark className={`${mark} shrink-0`} />
      <span className="min-w-0">
        <span
          className={`display block ${name} font-bold leading-tight tracking-[-0.03em] text-[color:var(--ink)]`}
        >
          Wash<span className="text-[color:var(--accent)]">Ease</span>
        </span>
        {subtitle && (
          <span className="block truncate text-[11px] leading-tight text-[color:var(--ink-faint)]">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
