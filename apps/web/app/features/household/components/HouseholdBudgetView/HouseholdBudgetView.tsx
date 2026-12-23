import type { HouseholdBudgetResponse } from "@flump/api-contract";
import { addedByLine, HOUSEHOLD_RETIREMENT } from "@flump/copy/household";
import { HOUSEHOLD_BUDGET } from "@flump/copy/householdBudget";
import { LifeBuoy, Users } from "@flump/icons/web";
import {
  Button,
  Card,
  EmptyState,
  HeroFigure,
  InlineAlert,
  Money,
  PageSection,
  ResultBlock,
} from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { getCategoryLabel } from "~/types/budget";
import { describeBreathingRoom } from "~/utils/breathingRoom";
import type { HouseholdBudgetViewData } from "../../household";
import { ConvertedFrom } from "../ConvertedFrom/ConvertedFrom";
import { HouseholdConversionNote } from "../HouseholdConversionNote/HouseholdConversionNote";
import { HouseholdCurrencyNotice } from "../HouseholdCurrencyNotice/HouseholdCurrencyNotice";
import {
  budgetViewStack,
  householdFooter,
  lineAmount,
  lineFigure,
  lineInfo,
  lineList,
  lineMeta,
  lineName,
  lineRow,
  linesStack,
  noteText,
} from "./HouseholdBudgetView.styles";

export interface HouseholdBudgetViewProps {
  data: HouseholdBudgetViewData;
}

const SETTINGS = "/app/settings?tab=household";

const SharedBreathingRoom: FC<{ budget: HouseholdBudgetResponse }> = ({ budget }) => {
  const { breathingRoom, breathingRoomMissing } = budget;
  const wording = breathingRoom ? describeBreathingRoom(breathingRoom.months) : null;
  return (
    <PageSection
      description={HOUSEHOLD_BUDGET.breathingDescription}
      icon={LifeBuoy}
      id="household-breathing-room"
      title={HOUSEHOLD_BUDGET.breathingTitle}
      tone="neutral"
    >
      <ResultBlock
        emptyPrompt={HOUSEHOLD_BUDGET.breathingMissing[breathingRoomMissing ?? "both"]}
        figure={wording?.figure ?? null}
        hideLabel
        id="household-breathing-room-result"
        label={HOUSEHOLD_BUDGET.breathingTitle}
        leadIn={wording?.leadIn}
        note={
          breathingRoom
            ? [
                HOUSEHOLD_BUDGET.breathingBasis,
                breathingRoom.countsJointItems ? HOUSEHOLD_BUDGET.breathingJointNote : null,
                breathingRoom.usesEstimatedMinimums ? HOUSEHOLD_BUDGET.breathingEstimateNote : null,
              ]
                .filter(Boolean)
                .join(" ")
            : null
        }
        row={
          breathingRoom
            ? [
                {
                  id: "household-breathing-room-draw-on",
                  label: HOUSEHOLD_BUDGET.moneyToDrawOn,
                  value: <Money fractionDigits={2} size="sm" value={breathingRoom.moneyToDrawOn} />,
                },
                {
                  id: "household-breathing-room-essentials",
                  label: HOUSEHOLD_BUDGET.monthlyEssentials,
                  value: (
                    <Money fractionDigits={2} size="sm" value={breathingRoom.monthlyEssentials} />
                  ),
                },
              ]
            : undefined
        }
      />
    </PageSection>
  );
};

/**
 * Household mode on Budget (E34 C5). Reads only `GET /household/budget`: the costs each member
 * chose to share, their total, what each category comes to, and shared breathing room. No income
 * and nothing left over. Costs kept in another currency are converted, each with its original
 * amount, and with no exchange rate for one nothing is shown. Never hints at a line that is not shared (G3), and gives no total for one
 * person.
 */
export const HouseholdBudgetView: FC<HouseholdBudgetViewProps> = ({ data }) => {
  const { budget, withName } = data;
  return (
    <div
      className={budgetViewStack()}
      data-testid="household-budget-view"
      id="household-budget-view"
    >
      {budget === null ? (
        <InlineAlert tone="danger">{HOUSEHOLD_BUDGET.loadErrorWeb}</InlineAlert>
      ) : budget.totalMonthly === null ? (
        <HouseholdCurrencyNotice reason="noRates" />
      ) : budget.lines.length === 0 ? (
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link to={SETTINGS}>{HOUSEHOLD_RETIREMENT.manageSharing}</Link>
            </Button>
          }
          description={HOUSEHOLD_BUDGET.emptyDescriptionWeb}
          title={HOUSEHOLD_BUDGET.emptyTitle}
        />
      ) : (
        <>
          <HeroFigure
            label={HOUSEHOLD_BUDGET.totalLabel}
            subline={
              budget.countsJointLines ? HOUSEHOLD_BUDGET.totalJointNote : HOUSEHOLD_BUDGET.totalNote
            }
            value={budget.totalMonthly}
          />
          <HouseholdConversionNote conversion={budget.conversion} />

          <PageSection
            description={HOUSEHOLD_BUDGET.linesDescription}
            icon={Users}
            id="household-budget-lines"
            title={HOUSEHOLD_BUDGET.linesTitle}
            tone="neutral"
          >
            <div className={linesStack()}>
              {budget.categories.map(({ category, monthly }) => (
                <Card grain="standard" key={category}>
                  <div
                    className={lineRow()}
                    data-testid={`household-budget-category-${category}`}
                    id={`household-budget-category-${category}`}
                  >
                    <h3 className={lineName({ heading: true })}>{getCategoryLabel(category)}</h3>
                    <Money className={lineFigure()} fractionDigits={2} value={monthly} />
                  </div>
                  <ul aria-label={getCategoryLabel(category)} className={lineList()}>
                    {budget.lines
                      .filter((line) => line.category === category)
                      .map((line, index) => (
                        <li
                          className={lineRow()}
                          key={line.line ?? `${line.addedBy}-${line.name}-${index}`}
                        >
                          <div className={lineInfo()}>
                            <p className={lineName()}>{line.name}</p>
                            <p className={lineMeta()}>
                              {line.joint ? "Joint · " : ""}
                              {addedByLine(line.addedBy, withName)}
                            </p>
                          </div>
                          <div className={lineAmount()}>
                            <Money
                              className={lineFigure()}
                              fractionDigits={2}
                              size="sm"
                              value={line.monthly}
                            />
                            <ConvertedFrom fractionDigits={2} original={line.original} />
                          </div>
                        </li>
                      ))}
                  </ul>
                </Card>
              ))}
            </div>
          </PageSection>

          <SharedBreathingRoom budget={budget} />

          <div className={householdFooter()}>
            <p className={noteText()}>{HOUSEHOLD_BUDGET.sharedOnlyWeb}</p>
            <Button asChild size="sm" variant="link">
              <Link to={SETTINGS}>{HOUSEHOLD_RETIREMENT.manageSharing}</Link>
            </Button>
          </div>
        </>
      )}
    </div>
  );
};
