import type { HouseholdRetirementResponse } from "@flump/api-contract";
import {
  beforeBothRetiredWords,
  currentTargetLine,
  HOUSEHOLD_CASES,
  HOUSEHOLD_CURRENCY,
  HOUSEHOLD_RETIREMENT,
  HOUSEHOLD_SHARING,
  memberAgeLine,
  memberIncomeBasisLine,
  memberIncomeUnavailableLine,
  memberName,
  targetDifferenceLine,
  yearlyPounds,
} from "@flump/copy/household";
import { useMemo, useState } from "react";
import type { RefObject } from "react";
import { View } from "react-native";
import type { ViewInstance } from "react-native";
import { CHECK_IN } from "../../copy/checkIn";
import type { SharingFailure } from "../../data/household";
import { useShowAnswerInPage } from "../../navigation/showInPage";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DataList } from "../DataList/DataList";
import { EmptyState } from "../EmptyState/EmptyState";
import { ErrorState } from "../ErrorState/ErrorState";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SharingFailureNote } from "../SharingFailureNote/SharingFailureNote";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./HouseholdRetirement.styles";

export interface HouseholdRetirementProps {
  /** The other member's first name, else null ("The other person"). */
  withName: string | null;
  /** The two people use different currencies: a notice shows, as retirement for two is UK only. */
  currenciesDiffer?: boolean;
  /** `GET /household/retirement`; null while it loads or when it failed (`failed`). */
  retirement: HouseholdRetirementResponse | null;
  /** The read failed: an error with Try again in place of the figures. */
  failed?: boolean;
  countsFinalSalary?: boolean;
  onRetry: () => void;
  /** The person's own choice, as the server last said. Off by default. */
  sharesRetirementEstimate: boolean;
  onShareChange: (shares: boolean) => void;
  sharePending?: boolean;
  shareFailed?: SharingFailure | null;
  /** Saves the household target, or clears it with null. */
  onSaveTarget: (yearlyGbp: number | null) => void;
  targetSaving?: boolean;
  targetError?: string | null;
  targetSuccess?: string | null;
  testID?: string;
}

/**
 * The Household view on Retirement (E34 C7), as web's `HouseholdRetirementView`: the unverified
 * notice, each sharing member's estimate ("You" and the other member's first name, side by side
 * when the page is wide), the combined figure per case compared with the household target, the
 * target with Save target and Clear target, and the person's own "Share my retirement estimate"
 * switch in place of web's link to Settings. A member who does not share is absent, with no
 * placeholder, and nothing says whether they have a plan (G3).
 */
export function HouseholdRetirement({
  withName,
  currenciesDiffer = false,
  retirement,
  failed = false,
  countsFinalSalary = false,
  onRetry,
  sharesRetirementEstimate,
  onShareChange,
  sharePending = false,
  shareFailed = null,
  onSaveTarget,
  targetSaving = false,
  targetError = null,
  targetSuccess = null,
  testID = "household-retirement",
}: HouseholdRetirementProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { wide } = usePageLayout();
  // So the switch does not vanish from under a screen reader once it is turned off.
  const [sharedAtFirst] = useState(sharesRetirementEstimate);
  // A first target adds a line for each case above its form. Kept here, not in the form: that is
  // drawn anew when the target changes, and an old answer would then be shown again.
  const targetAnswer = useShowAnswerInPage(targetError ?? targetSuccess);

  const sharing = (
    <View style={styles.section} testID={`${testID}-sharing`}>
      <SectionHeader title={HOUSEHOLD_SHARING.title} testID={`${testID}-sharing-header`} />
      <Switch
        label={HOUSEHOLD_SHARING.label}
        hint={HOUSEHOLD_SHARING.hint}
        value={sharesRetirementEstimate}
        busy={sharePending}
        testID={`${testID}-share`}
        onValueChange={onShareChange}
      />
      {shareFailed ? (
        <SharingFailureNote failure={shareFailed} testID={`${testID}-share-error`} />
      ) : null}
      <Text textStyle="body.sm" color="secondary">
        {HOUSEHOLD_RETIREMENT.sharedOnly}
      </Text>
    </View>
  );

  if (currenciesDiffer) {
    return (
      <View style={styles.base} testID={testID}>
        <EmptyState
          title={HOUSEHOLD_CURRENCY.ukOnlyTitle}
          description={HOUSEHOLD_CURRENCY.ukOnlyDescription(withName)}
          testID={`${testID}-currency`}
        />
        {/* Nothing is shared while the currencies differ, but a choice made before can be undone. */}
        {sharesRetirementEstimate || sharedAtFirst || shareFailed ? sharing : null}
      </View>
    );
  }
  if (failed) {
    return (
      <View style={styles.base} testID={testID}>
        <ErrorState
          heading={HOUSEHOLD_RETIREMENT.loadErrorHeading}
          body={CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID={`${testID}-error`}
          retryTestID={`${testID}-retry`}
          onRetry={onRetry}
        />
        {sharing}
      </View>
    );
  }
  if (retirement === null) {
    return (
      <View style={styles.base} testID={testID}>
        <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-loading`}>
          {HOUSEHOLD_RETIREMENT.loading}
        </Text>
      </View>
    );
  }

  const { members, beforeBothRetired: before, combined, target } = retirement;
  const beforeWords = before && beforeBothRetiredWords(before, members, withName);
  const singleSharer = members.length === 1;
  const difference = target?.differenceGbp ?? null;

  return (
    <View style={styles.base} testID={testID}>
      <ProjectionNotice lead={HOUSEHOLD_RETIREMENT.noticeLead} testID={`${testID}-notice`} />

      {members.length === 0 ? (
        <EmptyState
          title={HOUSEHOLD_RETIREMENT.emptyTitle}
          description={HOUSEHOLD_RETIREMENT.emptyDescription}
          testID={`${testID}-empty`}
        />
      ) : (
        <View style={styles.section} testID={`${testID}-estimates`}>
          <SectionHeader
            title={HOUSEHOLD_RETIREMENT.estimatesTitle}
            description={HOUSEHOLD_RETIREMENT.estimatesDescription}
            tile={{ name: "users", tone: "neutral" }}
            testID={`${testID}-estimates-header`}
          />
          <View style={wide && members.length > 1 ? styles.membersWide : styles.members}>
            {members.map((member) => {
              const name = memberName(member.addedBy, withName);
              const income = member.yearlyIncomeAfterTaxGbp;
              const cardID = `${testID}-member-${member.addedBy}`;
              return (
                <Card
                  key={member.addedBy}
                  grain="standard"
                  style={wide && members.length > 1 ? styles.memberWide : null}
                  testID={cardID}
                >
                  <View style={styles.memberBody}>
                    <View>
                      <Text accessibilityRole="header" textStyle="heading.sm">
                        {name}
                      </Text>
                      <Text color="secondary" tabular testID={`${cardID}-age`}>
                        {memberAgeLine(member)}
                      </Text>
                    </View>
                    <Text textStyle="body.sm" color="secondary" testID={`${cardID}-basis`}>
                      {income !== null
                        ? memberIncomeBasisLine(member, singleSharer)
                        : memberIncomeUnavailableLine(member, singleSharer)}
                    </Text>
                    <DataList
                      rows={[
                        ...(income !== null
                          ? HOUSEHOLD_CASES.map(({ key, label }) => ({
                              id: key,
                              label,
                              figure: yearlyPounds(income[key]),
                            }))
                          : []),
                        {
                          id: "state-pension",
                          label: HOUSEHOLD_RETIREMENT.statePension,
                          figure:
                            member.statePensionYearlyGbp !== null
                              ? yearlyPounds(member.statePensionYearlyGbp)
                              : HOUSEHOLD_RETIREMENT.notIncluded,
                        },
                      ]}
                      testID={`${cardID}-figures`}
                    />
                  </View>
                </Card>
              );
            })}
          </View>
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-per-person-note`}>
            {HOUSEHOLD_RETIREMENT.perPersonTaxNote}
          </Text>
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-pension-access-note`}>
            {countsFinalSalary
              ? HOUSEHOLD_RETIREMENT.pensionAccessNoteFinalSalary
              : HOUSEHOLD_RETIREMENT.pensionAccessNote}
          </Text>
        </View>
      )}
      {/* With no one shown too: a member who reset their data is left out until the 30 days end. */}
      <Text textStyle="body.sm" color="secondary" testID={`${testID}-kept-figures-note`}>
        {HOUSEHOLD_RETIREMENT.keptFiguresNote}
      </Text>

      {before && beforeWords ? (
        <View style={styles.section} testID={`${testID}-before-both`}>
          <SectionHeader
            title={HOUSEHOLD_RETIREMENT.beforeBothTitle}
            description={beforeWords.description}
            tile={{ name: "users", tone: "neutral" }}
            testID={`${testID}-before-both-header`}
          />
          <DataList
            rows={HOUSEHOLD_CASES.map(({ key, label }) => ({
              id: key,
              label,
              figure: yearlyPounds(before.yearlyIncomeAfterTaxGbp[key]),
            }))}
            testID={`${testID}-before-both-figures`}
          />
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-before-both-pay`}>
            {beforeWords.pay}
          </Text>
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-before-both-basis`}>
            {target === null
              ? beforeWords.statePension
              : `${beforeWords.statePension} ${HOUSEHOLD_RETIREMENT.notComparedWithTarget}`}
          </Text>
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-before-both-change`}>
            {beforeWords.zero
              ? `${beforeWords.zero} ${beforeWords.canChange}`
              : beforeWords.canChange}
          </Text>
        </View>
      ) : null}

      {combined !== null ? (
        <View style={styles.section} testID={`${testID}-combined`}>
          <SectionHeader
            title={HOUSEHOLD_RETIREMENT.combinedTitle}
            description={HOUSEHOLD_RETIREMENT.combinedDescription}
            tile={{ name: "calendar-check", tone: "neutral" }}
            testID={`${testID}-combined-header`}
          />
          <DataList
            rows={HOUSEHOLD_CASES.map(({ key, label }) => ({
              id: key,
              label,
              figure: yearlyPounds(combined.yearlyIncomeAfterTaxGbp[key]),
              ...(difference !== null && {
                detail: {
                  label: HOUSEHOLD_RETIREMENT.comparedWithTarget,
                  figure: targetDifferenceLine(difference[key]),
                },
              }),
            }))}
            testID={`${testID}-combined-figures`}
          />
          {combined.fromLaterRetirement ? (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-later-note`}>
              {HOUSEHOLD_RETIREMENT.laterRetirementNote}
            </Text>
          ) : null}
        </View>
      ) : members.length > 0 ? (
        <View style={styles.section} testID={`${testID}-combined`}>
          <SectionHeader
            title={HOUSEHOLD_RETIREMENT.combinedTitle}
            tile={{ name: "calendar-check", tone: "neutral" }}
            testID={`${testID}-combined-header`}
          />
          <Text color="secondary" testID={`${testID}-combined-unavailable`}>
            {HOUSEHOLD_RETIREMENT.combinedUnavailable}
          </Text>
        </View>
      ) : null}

      <View style={styles.section} testID={`${testID}-target`}>
        <SectionHeader
          title={HOUSEHOLD_RETIREMENT.targetTitle}
          description={HOUSEHOLD_RETIREMENT.targetDescription}
          tile={{ name: "clipboard-list", tone: "neutral" }}
          testID={`${testID}-target-header`}
        />
        <Text tabular testID={`${testID}-target-value`}>
          {currentTargetLine(target?.yearlyGbp ?? null)}
        </Text>
        {/* A new saved target puts the field back to it, as web's form does. */}
        <TargetForm
          key={String(target?.yearlyGbp ?? null)}
          saved={target?.yearlyGbp ?? null}
          saving={targetSaving}
          saveError={targetError}
          saveSuccess={targetSuccess}
          onSave={onSaveTarget}
          answerRef={targetAnswer}
          testID={`${testID}-target`}
        />
      </View>

      {sharing}
    </View>
  );
}

interface TargetFormProps {
  saved: number | null;
  saving: boolean;
  saveError: string | null;
  saveSuccess: string | null;
  onSave: (yearlyGbp: number | null) => void;
  /** The save's answer and the buttons under it. */
  answerRef: RefObject<ViewInstance | null>;
  testID: string;
}

/** The household target's field, Save target and (with a target saved) Clear target. */
function TargetForm({
  saved,
  saving,
  saveError,
  saveSuccess,
  onSave,
  answerRef,
  testID,
}: TargetFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [value, setValue] = useState<number | null>(saved);
  const [text, setText] = useState(saved === null ? "" : String(saved));
  const [formError, setFormError] = useState<string | null>(null);

  const save = () => {
    if (text.trim() === "") {
      setFormError(null);
      onSave(null);
      return;
    }
    if (value === null || value < 0) {
      setFormError(HOUSEHOLD_RETIREMENT.targetInvalid);
      return;
    }
    setFormError(null);
    onSave(Math.round(value * 100) / 100);
  };
  const clear = () => {
    setValue(null);
    setText("");
    setFormError(null);
    onSave(null);
  };
  const problem = formError ?? saveError;

  return (
    <View style={styles.form}>
      <FormField label={HOUSEHOLD_RETIREMENT.targetLabel}>
        <CurrencyInput
          value={value}
          onValueChange={(next, typed) => {
            setValue(next);
            setText(typed);
          }}
          accessibilityLabel={HOUSEHOLD_RETIREMENT.targetLabel}
          editable={!saving}
          testID={`${testID}-input`}
        />
      </FormField>
      <View ref={answerRef} style={styles.form} testID={`${testID}-answer`}>
        {problem ? (
          <InlineAlert tone="danger" message={problem} testID={`${testID}-error`} />
        ) : null}
        {saveSuccess && !problem ? (
          <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-success`}>
            {saveSuccess}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button
            label={HOUSEHOLD_RETIREMENT.saveTarget}
            pending={saving}
            testID={`${testID}-save`}
            onPress={save}
          />
          {saved !== null ? (
            <Button
              label={HOUSEHOLD_RETIREMENT.clearTarget}
              variant="secondary"
              disabled={saving}
              testID={`${testID}-clear`}
              onPress={clear}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}
