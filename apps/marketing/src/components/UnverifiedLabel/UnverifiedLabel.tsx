import { DELTA_PANEL_COPY, InfoTip } from "@repo/ui";
import type { FC } from "react";

/** The label part of the fixed banner, always visible. */
export const UNVERIFIED_LABEL = DELTA_PANEL_COPY.unverifiedBadge;

/**
 * The banner's fixed sentences after the label, word for word. Derived from the canonical banner,
 * never retyped, so the wording cannot drift (advice-boundary policy R6).
 */
export const UNVERIFIED_DETAIL = DELTA_PANEL_COPY.unverifiedBanner
  .slice(`${UNVERIFIED_LABEL}.`.length)
  .trim();

export interface UnverifiedLabelProps {
  /** The wrapping span's class, from the tool that places it. */
  className?: string;
}

/**
 * The fixed "Unverified estimate" banner laid out short, for the marketing site's short sample
 * tools only (owner, 20 Dec 2026; the home ballpark figures added 21 Dec 2026; COPY-GUIDE 5.7): the label shows, and the sentences after it sit
 * one tap away in the info tip beside it. One home, so every tool shows it the same way.
 */
export const UnverifiedLabel: FC<UnverifiedLabelProps> = ({ className }) => (
  <span className={className} data-testid="unverified-label">
    {UNVERIFIED_LABEL}
    <InfoTip term={UNVERIFIED_LABEL}>{UNVERIFIED_DETAIL}</InfoTip>
  </span>
);
