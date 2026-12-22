import { BREATHING_ROOM, MONEY_LASTS, moneyLastsSummary } from "@flump/copy/budget";
import { isFigureKnown } from "@flump/finance-engine";
import type { Figure, MonthsOfCover } from "@flump/finance-engine";
import { LifeBuoy } from "@flump/icons/web";
import { CollapsibleSection, FigureWorking, InfoTip, ResultBlock } from "@repo/ui";
import { Suspense } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import {
  BREATHING_ROOM_DESCRIPTION,
  BREATHING_ROOM_DETAIL,
  BREATHING_ROOM_LABEL,
  breathingRoomPhrase,
  describeBreathingRoom,
} from "~/utils/breathingRoom";
import { LazyBreathingRoomTargetSummary } from "../BreathingRoomTarget/lazyBreathingRoomTarget";
import {
  breathingRoomFigure,
  breathingRoomResult,
  breathingRoomSavingsLink,
  breathingRoomSummary,
} from "./BreathingRoom.styles";

export interface BreathingRoomProps {
  /** The engine's months of cover from the page's financial picture. Never worked out here. */
  figure: Figure<MonthsOfCover>;
  /**
   * Under the figure: the runway what-if (`RunwayCalculator`, heading level h3), so breathing room
   * and its what-if are one section (collapsible sections spec, choice C).
   */
  whatIf?: ReactNode;
  /** The person's own target in months, said in the closed summary; null or absent for none. */
  targetMonths?: number | null;
  /** Between the figure and the what-if: the person's own target (`BreathingRoomTarget`). */
  target?: ReactNode;
  /** The section's corner: the edit button that opens what the figure counts (B14). */
  action?: ReactNode;
}

/** The info button's last line: where the accounts it draws on are kept (owner, 20 Dec 2026). */
const SAVINGS_LINK = (
  <Link
    className={breathingRoomSavingsLink()}
    data-testid="breathing-room-savings-link"
    id="breathing-room-savings-link"
    to="/app/savings"
  >
    {BREATHING_ROOM.viewSavings}
  </Link>
);

/**
 * "Breathing room" (owner ruling 15 November 2026): the saved figure, in
 * one result card, above the modelling zone and never inside it (STYLE-GUIDE 12.5, UX-GUIDELINES
 * S10), in one collapsible section with it (collapsible sections spec, choice C). It shows the
 * figure and the owner's one-line description. Where the figure comes from is in its info button,
 * with a link to the savings accounts it draws on; the line under the card that repeated it and
 * the "What Breathing room counts" drawer were taken out (owner, 20 Dec 2026). Facts only: Flump
 * sets no target (the person can set their own, `target`), and no colour says a number is good or
 * bad. No scene of its own: the budget page's illustration is its page icon in the header (owner
 * direction, 18 Nov 2026).
 */
export const BreathingRoom: FC<BreathingRoomProps> = ({
  figure,
  targetMonths = null,
  target,
  whatIf,
  action,
}) => {
  const saved = isFigureKnown(figure) ? figure.value : null;
  const wording = saved ? describeBreathingRoom(saved.months) : null;
  return (
    // One supplementary section, closed by default (collapsible sections spec, choices B and C):
    // closed, its summary still says the saved figure, so closing never hides it.
    <CollapsibleSection
      action={action}
      description={BREATHING_ROOM_DESCRIPTION}
      persistKey="budget.money-lasts"
      summary={
        <span
          className={breathingRoomSummary()}
          data-testid="breathing-room-summary"
          id="breathing-room-summary"
        >
          {saved
            ? moneyLastsSummary(breathingRoomPhrase(saved.months))
            : MONEY_LASTS.summaryUnsaved}
          {targetMonths === null ? null : (
            <Suspense fallback={null}>
              <LazyBreathingRoomTargetSummary months={targetMonths} />
            </Suspense>
          )}
        </span>
      }
      // The budget tile: the figure is about the budget, and the accent stays off money figures (C8).
      domain="budget"
      icon={LifeBuoy}
      id="breathing-room"
      title={MONEY_LASTS.title}
      titleAddon={
        saved?.workings?.months ? (
          <FigureWorking
            footer={SAVINGS_LINK}
            id="breathing-room-result-working"
            working={saved.workings.months}
          />
        ) : (
          <InfoTip term={BREATHING_ROOM_LABEL}>
            {BREATHING_ROOM_DETAIL} {SAVINGS_LINK}
          </InfoTip>
        )
      }
    >
      <ResultBlock
        className={breathingRoomResult()}
        emptyPrompt={BREATHING_ROOM.emptyPrompt}
        figure={
          saved && wording ? (
            <span className={breathingRoomFigure()} data-figure="monthsOfCover">
              {wording.figure}
            </span>
          ) : null
        }
        id="breathing-room-result"
        label={BREATHING_ROOM_LABEL}
        leadIn={wording?.leadIn}
      />
      {target}
      {whatIf}
    </CollapsibleSection>
  );
};
