import type { HouseholdBudgetResponse } from "@flump/api-contract";
import { categoryLabel } from "@flump/copy/budget";
import {
  addedByLine,
  convertedFromLine,
  HOUSEHOLD_CURRENCY,
  HOUSEHOLD_SHARING,
  householdConversionLine,
} from "@flump/copy/household";
import {
  HOUSEHOLD_BUDGET,
  HOUSEHOLD_BUDGET_SHARING,
  ownLineAmount,
} from "@flump/copy/householdBudget";
import { describeBreathingRoom } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { View } from "react-native";
import { CHECK_IN } from "../../copy/checkIn";
import type { SharingFailure } from "../../data/household";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { DataList } from "../DataList/DataList";
import { EmptyState } from "../EmptyState/EmptyState";
import { ErrorState } from "../ErrorState/ErrorState";
import { HeroFigure } from "../HeroFigure/HeroFigure";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatPounds } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./HouseholdBudget.styles";

export interface HouseholdBudgetProps {
  /** The other member's first name, else null ("the other person"). */
  withName: string | null;
  /** `GET /household/budget`; null while it loads or when it failed (`failed`). */
  budget: HouseholdBudgetResponse | null;
  /** The read failed: an error with Try again in place of the figures. */
  failed?: boolean;
  onRetry: () => void;
  /** Shares one of the person's own lines, or stops sharing it. */
  onLineShareChange: (line: string, shared: boolean) => void;
  sharePending?: boolean;
  shareFailed?: SharingFailure | null;
  testID?: string;
}

/**
 * The Household view on Budget (E34 C5), as web's `HouseholdBudgetView`: the costs each member chose
 * to share, their total, what each category comes to, and shared breathing room, then the person's
 * own lines with their switches in place of web's link to Settings. No income and nothing left over.
 * Costs kept in another currency are converted, each with its original amount; with no exchange rate
 * for one no figure shows, and the person's own switches stay. Nothing hints at a line that is not shared (G3), and no total is given for one person.
 */
export function HouseholdBudget({
  withName,
  budget,
  failed = false,
  onRetry,
  onLineShareChange,
  sharePending = false,
  shareFailed = null,
  testID = "household-budget",
}: HouseholdBudgetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (failed) {
    return (
      <View style={styles.base} testID={testID}>
        <ErrorState
          heading={HOUSEHOLD_BUDGET.loadErrorHeading}
          body={CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID={`${testID}-error`}
          retryTestID={`${testID}-retry`}
          onRetry={onRetry}
        />
      </View>
    );
  }
  if (budget === null) {
    return (
      <View style={styles.base} testID={testID}>
        <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-loading`}>
          {HOUSEHOLD_BUDGET.loading}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.base} testID={testID}>
      {budget.totalMonthly === null ? (
        <EmptyState
          title={HOUSEHOLD_CURRENCY.noRatesTitle}
          description={HOUSEHOLD_CURRENCY.noRatesDescription}
          testID={`${testID}-no-rates`}
        />
      ) : budget.lines.length === 0 ? (
        <EmptyState
          title={HOUSEHOLD_BUDGET.emptyTitle}
          description={HOUSEHOLD_BUDGET.emptyDescription}
          testID={`${testID}-empty`}
        />
      ) : (
        <>
          <HeroFigure
            label={HOUSEHOLD_BUDGET.totalLabel}
            value={budget.totalMonthly}
            caption={
              budget.countsJointLines ? HOUSEHOLD_BUDGET.totalJointNote : HOUSEHOLD_BUDGET.totalNote
            }
            testID={`${testID}-total`}
          />
          {budget.conversion ? (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-conversion`}>
              {householdConversionLine(budget.conversion)}
            </Text>
          ) : null}

          <View style={styles.section} testID={`${testID}-lines`}>
            <SectionHeader
              title={HOUSEHOLD_BUDGET.linesTitle}
              description={HOUSEHOLD_BUDGET.linesDescription}
              tile={{ name: "users", tone: "neutral" }}
              testID={`${testID}-lines-header`}
            />
            {budget.categories.map(({ category, monthly }) => {
              const lines = budget.lines.filter((line) => line.category === category);
              return (
                <DataList
                  key={category}
                  caption={categoryLabel(category)}
                  captionHeading
                  rows={[
                    ...lines.map((line, index) => ({
                      id: line.line ?? `${line.addedBy}-${index}`,
                      label: line.name,
                      figure: formatPounds(line.monthly, 2),
                      note: [
                        line.joint ? "Joint" : null,
                        addedByLine(line.addedBy, withName),
                        line.original ? convertedFromLine(line.original) : null,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    })),
                    {
                      id: "total",
                      label: HOUSEHOLD_BUDGET.categoryTotal,
                      figure: formatPounds(monthly, 2),
                      total: true,
                    },
                  ]}
                  testID={`${testID}-category-${category}`}
                />
              );
            })}
          </View>

          <SharedBreathingRoom budget={budget} testID={`${testID}-breathing`} />
        </>
      )}

      <View style={styles.section} testID={`${testID}-sharing`}>
        <SectionHeader
          title={HOUSEHOLD_BUDGET_SHARING.title}
          description={
            budget.yours.length === 0
              ? HOUSEHOLD_BUDGET_SHARING.empty
              : HOUSEHOLD_BUDGET_SHARING.hint
          }
          testID={`${testID}-sharing-header`}
        />
        {shareFailed ? (
          <InlineAlert message={HOUSEHOLD_SHARING[shareFailed]} testID={`${testID}-share-error`} />
        ) : null}
        {budget.yours.map((own) => (
          <Switch
            key={own.line}
            label={own.name}
            accessibilityLabel={`Share ${own.name}`}
            hint={[
              `${categoryLabel(own.category)}${own.joint ? `, ${HOUSEHOLD_BUDGET.joint}` : ""}`,
              ownLineAmount(own),
            ].join(" · ")}
            value={own.shared}
            busy={sharePending}
            testID={`${testID}-share-${own.line}`}
            onValueChange={(shared) => onLineShareChange(own.line, shared)}
          />
        ))}
        <Text textStyle="body.sm" color="secondary">
          {HOUSEHOLD_BUDGET.sharedOnly}
        </Text>
      </View>
    </View>
  );
}

/** How long the shared savings would cover the shared essential costs, or which kind is missing. */
function SharedBreathingRoom({
  budget,
  testID,
}: {
  budget: HouseholdBudgetResponse;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { breathingRoom, breathingRoomMissing } = budget;
  const wording = breathingRoom ? describeBreathingRoom(breathingRoom.months) : null;
  return (
    <View style={styles.section} testID={testID}>
      <SectionHeader
        title={HOUSEHOLD_BUDGET.breathingTitle}
        description={HOUSEHOLD_BUDGET.breathingDescription}
        tile={{ name: "wallet", tone: "neutral" }}
        testID={`${testID}-header`}
      />
      {breathingRoom && wording ? (
        <>
          <Card grain="standard">
            <View
              accessible
              accessibilityLabel={`${HOUSEHOLD_BUDGET.breathingTitle}, ${wording.leadIn} ${wording.figure}`}
              style={styles.result}
              testID={`${testID}-figure`}
            >
              <Text textStyle="label.md" color="secondary">
                {wording.leadIn}
              </Text>
              <Text textStyle="heading.md" tabular>
                {wording.figure}
              </Text>
            </View>
          </Card>
          <DataList
            rows={[
              {
                id: "draw-on",
                label: HOUSEHOLD_BUDGET.moneyToDrawOn,
                figure: formatPounds(breathingRoom.moneyToDrawOn, 2),
              },
              {
                id: "essentials",
                label: HOUSEHOLD_BUDGET.monthlyEssentials,
                figure: formatPounds(breathingRoom.monthlyEssentials, 2),
              },
            ]}
            testID={`${testID}-figures`}
          />
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-note`}>
            {[
              HOUSEHOLD_BUDGET.breathingBasis,
              breathingRoom.countsJointItems ? HOUSEHOLD_BUDGET.breathingJointNote : null,
              breathingRoom.usesEstimatedMinimums ? HOUSEHOLD_BUDGET.breathingEstimateNote : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </Text>
        </>
      ) : (
        <Text color="secondary" testID={`${testID}-missing`}>
          {HOUSEHOLD_BUDGET.breathingMissing[breathingRoomMissing ?? "both"]}
        </Text>
      )}
    </View>
  );
}
