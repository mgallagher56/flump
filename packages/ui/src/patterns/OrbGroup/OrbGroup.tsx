import { createContext, useContext, useRef } from "react";
import type { FC } from "react";
import { useAmbientMotion } from "../../hooks/useAmbientMotion";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { OrbImage } from "../../primitives/OrbImage/OrbImage";
import type { OrbTone } from "../../primitives/OrbImage/OrbImage";

/** The app's areas, as the web app's `areaFor(pathname)` names them. */
export type OrbArea =
  | "home"
  | "accounts"
  | "budget"
  | "pay"
  | "debt"
  | "mortgage"
  | "savings"
  | "pension"
  | "settings"
  | "onboarding"
  | "other";

type Tones = readonly [OrbTone, OrbTone, OrbTone];

const DEFAULT_TONES: Tones = ["sky", "violet", "teal"];

/** The image in each of the three slots, by area (spec 4). Debt is violet, teal and sky, never rose. */
export const ORB_TONES_BY_AREA: Readonly<Record<OrbArea, Tones>> = {
  home: DEFAULT_TONES,
  settings: DEFAULT_TONES,
  onboarding: DEFAULT_TONES,
  other: DEFAULT_TONES,
  accounts: ["teal", "sky", "violet"],
  budget: ["rose", "sky", "teal"],
  pay: ["rose", "sky", "teal"],
  debt: ["violet", "teal", "sky"],
  mortgage: ["teal", "sky", "violet"],
  savings: ["teal", "sky", "violet"],
  pension: ["sky", "violet", "teal"],
};

/** Whether the drift moves, holds its phase, or is absent with the orbs at rest. */
export type OrbMotionState = "running" | "paused" | "still";

/**
 * The current page's area, provided once by the app shell, so every `PageHeader` shows the orbs
 * for its area without each page passing them. Undefined outside the app (stories, marketing).
 */
const OrbAreaContext = createContext<OrbArea | undefined>(undefined);

export const OrbAreaProvider = OrbAreaContext.Provider;

/** The area the app shell set, or undefined. */
export function useOrbArea(): OrbArea | undefined {
  return useContext(OrbAreaContext);
}

export interface OrbGroupProps {
  area: OrbArea;
  className?: string;
}

/**
 * The page header's three orbs (A4, G6; spec 4 and 5): top right, beside the title only, each
 * drifting slowly on its own phase; from md, over a page that starts with a card, the first two rest
 * behind that card's edge instead (OrbGroup.styles.ts). Decorative: `aria-hidden`, nothing focusable, no pointer.
 * The drift runs only while `useAmbientMotion` allows it; off screen or in a hidden tab it holds
 * its phase; under reduced motion or the header's Pause motion it is absent and the orbs rest.
 * `data-orb-group` is what the header's Pause motion button looks for.
 */
export const OrbGroup: FC<OrbGroupProps> = ({ area, className }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  const running = useAmbientMotion(ref);
  const state: OrbMotionState = reduced ? "still" : running ? "running" : "paused";
  const tones = ORB_TONES_BY_AREA[area];
  return (
    <span
      aria-hidden="true"
      className={className}
      data-area={area}
      data-motion-state={state}
      data-orb-group=""
      ref={ref}
    >
      {tones.map((tone, index) => (
        <OrbImage data-orb={String(index + 1)} key={index} tone={tone} />
      ))}
    </span>
  );
};

export default OrbGroup;
