import { isFigureKnown } from "@flump/finance-engine";
import type { Figure, MonthsOfCover } from "@flump/finance-engine";
import { LifeBuoy } from "@flump/icons/web";
import { CollapsibleSection, FigureWorking, InfoTip, Money, ResultBlock } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { SampleAwareLink } from "~/components/navigation/SampleAwareLink";
import {
  BREATHING_ROOM_DESCRIPTION,
  BREATHING_ROOM_DETAIL,
  BREATHING_ROOM_LABEL,
  breathingRoomPhrase,
  describeBreathingRoom,
} from "~/utils/breathingRoom";
import {
  breathingRoomFigure,
  breathingRoomResult,
  breathingRoomRow,
  breathingRoomSide,
  breathingRoomSource,
  breathingRoomSourceLink,
  breathingRoomSummary,
  breathingRoomWorkingItem,
  breathingRoomWorkingsRow,
} from "./BreathingRoom.styles";

export interface BreathingRoomProps {
  /** The engine's months of cover from the page's financial picture. Never worked out here. */
  figure: Figure<MonthsOfCover>;
  /**
   * Beside the result card: what the figure counts, in its own drawer (owner item 32b). Built by
   * the page, since its button opens Edit budget.
   */
  basis?: ReactNode;
  /**
   * Under the figure: the runway what-if (`RunwayCalculator`, heading level h3), so breathing room
   * and its what-if are one section (collapsible sections spec, choice C).
   */
  whatIf?: ReactNode;
}

/** The section's title: breathing room and the runway what-if under one heading. */
export const MONEY_LASTS_TITLE = "How long your money lasts";

/**
 * "Breathing room" (owner ruling 15 November 2026): the saved figure, in
 * one result card, above the modelling zone and never inside it (STYLE-GUIDE 12.5, UX-GUIDELINES
 * S10), in one collapsible section with it (collapsible sections spec, choice C). It shows the
 * figure, the owner's one-line description, and where the figure comes from in plain words, with
 * a link to the savings accounts it draws on (owner item 31). Facts only: no target, no colour
 * that says a number is good or bad. No scene of its own: the budget page's illustration is its
 * page icon in the header, and one illustration is in view (owner direction, 18 Nov 2026).
 */
export const BreathingRoom: FC<BreathingRoomProps> = ({ figure, basis, whatIf }) => {
  const saved = isFigureKnown(figure) ? figure.value : null;
  const wording = saved ? describeBreathingRoom(saved.months) : null;
  return (
    // One supplementary section, closed by default (collapsible sections spec, choices B and C):
    // closed, its summary still says the saved figure, so closing never hides it.
    <CollapsibleSection
      description={BREATHING_ROOM_DESCRIPTION}
      persistKey="budget.money-lasts"
      summary={
        <span
          className={breathingRoomSummary()}
          data-testid="breathing-room-summary"
          id="breathing-room-summary"
        >
          {saved
            ? `${BREATHING_ROOM_LABEL}: ${breathingRoomPhrase(saved.months)}.`
            : `Add your essential spending to see your ${BREATHING_ROOM_LABEL}.`}
        </span>
      }
      // The budget tile: the figure is about the budget, and the accent stays off money figures (C8).
      domain="budget"
      icon={LifeBuoy}
      id="breathing-room"
      title={MONEY_LASTS_TITLE}
      titleAddon={
        saved?.workings?.months ? (
          <FigureWorking id="breathing-room-result-working" working={saved.workings.months} />
        ) : (
          <InfoTip term={BREATHING_ROOM_LABEL}>{BREATHING_ROOM_DETAIL}</InfoTip>
        )
      }
    >
      <div className={breathingRoomRow()}>
        <div className={breathingRoomSide()}>
          <ResultBlock
            className={breathingRoomResult()}
            emptyPrompt="Add your essential spending to see this."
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
          {saved ? (
            <>
              <p
                className={breathingRoomSource()}
                data-testid="breathing-room-source"
                id="breathing-room-source"
              >
                From your savings of{" "}
                <span data-figure="monthsOfCover.liquidCash" id="breathing-room-savings">
                  <Money size="sm" value={saved.liquidCash} />
                </span>{" "}
                and essentials of{" "}
                <span data-figure="monthsOfCover.monthlyEssentials" id="breathing-room-essentials">
                  <Money size="sm" value={saved.monthlyEssentials} />
                </span>{" "}
                a month.{" "}
                <SampleAwareLink
                  className={breathingRoomSourceLink()}
                  data-testid="breathing-room-savings-link"
                  id="breathing-room-savings-link"
                  sampleAriaLabel="Sign up to view your savings accounts"
                  sampleLabel="View your savings accounts"
                  to="/app/savings"
                >
                  View your savings accounts
                </SampleAwareLink>
              </p>
              {saved.workings?.liquidCash || saved.workings?.monthlyEssentials ? (
                <div className={breathingRoomWorkingsRow()}>
                  {saved.workings?.liquidCash ? (
                    <span className={breathingRoomWorkingItem()}>
                      <span>Your savings</span>
                      <FigureWorking
                        id="breathing-room-savings-working"
                        working={saved.workings.liquidCash}
                      />
                    </span>
                  ) : null}
                  {saved.workings?.monthlyEssentials ? (
                    <span className={breathingRoomWorkingItem()}>
                      <span>Essential spending</span>
                      <FigureWorking
                        id="breathing-room-essentials-working"
                        working={saved.workings.monthlyEssentials}
                      />
                    </span>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        {basis}
      </div>
      {whatIf}
    </CollapsibleSection>
  );
};

export default BreathingRoom;
