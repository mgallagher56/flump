import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { SIGN_UP_LABEL, signUpHref } from "../../utils/site";
import { HeroBand } from "../HeroBand/HeroBand";
import { HeroOrbs } from "../HeroOrbs/HeroOrbs";
import type { HeroOrbTones } from "../HeroOrbs/HeroOrbs";
import { LitCtas } from "../LitCtas/LitCtas";

export interface PageHeroProps {
  /** The h1's id; it labels the band. */
  titleId: string;
  /** A small label above the h1 (an area's name). Left out when it would repeat the title. */
  label?: string;
  title: string;
  lead: string;
  /** A small label under the lead (the AI connection's "Preview"). */
  badge?: ReactNode;
  /** One more line under the lead (and the badge). */
  note?: string;
  /** The four orb colours, biggest first. */
  tones: HeroOrbTones;
  children?: ReactNode;
  "data-testid"?: string;
}

/**
 * The first band of the features and area pages (OTHER-PAGES-PLAN slice P1, from the approved
 * prototypes at `prototypes/others`): `HeroBand` with the one call to action, "Get started"
 * (owner, 20 Dec 2026: the interactive preview page was dropped), and its pointer light, and the orbs beside the copy, live at scene level S1. The scene is this
 * page's only ambient motion; the header's "Reduce motion" stops it (MK14, WCAG 2.2.2).
 */
export const PageHero: FC<PageHeroProps> = ({ tones, ...band }) => {
  const ref = useRef<HTMLElement>(null);
  return (
    <HeroBand
      {...band}
      actions={<LitCtas href={signUpHref()} label={SIGN_UP_LABEL} />}
      orbs={<HeroOrbs tones={tones} watchRef={ref} />}
      ref={ref}
    />
  );
};
