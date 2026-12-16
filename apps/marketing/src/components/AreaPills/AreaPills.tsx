import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import type { FC } from "react";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { GROUP_TONES } from "../../utils/areaOrbTones";
import { MONEY_AREAS } from "../../utils/featureAreas";
import type { MoneyAreaKey } from "../../utils/featureAreas";
import { isComingSoon } from "../../utils/openAreas";
import { ComingSoonBadge } from "../ComingSoonBadge/ComingSoonBadge";
import { GlassOrb } from "../GlassOrb/GlassOrb";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import type { MarketingSectionTone } from "../MarketingSection/MarketingSection";
import { pillArrow, pillHere, pillLink, pillOrb, pills } from "./AreaPills.styles";

export interface AreaPillsProps {
  /** The area this page is about, marked "You are here". None on the AI connection page. */
  current?: MoneyAreaKey;
  tone: MarketingSectionTone;
}

const pillsArrive = arriveMoment("[data-arrive-item]", 12);

/**
 * "Part of one picture" (the approved area and AI connection prototypes): the five areas as pills,
 * each with its area's orb, in production's words. The pills arrive in turn when the band comes
 * into view. Each pill that leads to another page ends in an arrow and answers a hover or focus, so
 * it reads as a link (owner feedback, 16 Dec 2026); the current page's pill says "You are here".
 */
export const AreaPills: FC<AreaPillsProps> = ({ current, tone }) => {
  const ref = useRef<HTMLUListElement>(null);
  useGsapMoment(ref, pillsArrive);
  return (
    <MarketingBand
      id="one-picture"
      subtitle="Use one area or all five. Together they make one picture of your money, on your Home page."
      title="Part of one picture"
      tone={tone}
    >
      <ul className={pills} data-testid="area-strip" ref={ref}>
        {MONEY_AREAS.map((area) => {
          const here = area.key === current;
          return (
            <li data-arrive-item="" key={area.key}>
              <a aria-current={here ? "page" : undefined} className={pillLink} href={area.path}>
                <GlassOrb className={pillOrb} tone={GROUP_TONES[area.key]} />
                <span data-pill-name="">{area.name}</span>
                {isComingSoon(area.key) && <ComingSoonBadge />}
                {here ? (
                  <span className={pillHere}>You are here</span>
                ) : (
                  <ArrowRight aria-hidden="true" className={pillArrow} size={16} />
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </MarketingBand>
  );
};
