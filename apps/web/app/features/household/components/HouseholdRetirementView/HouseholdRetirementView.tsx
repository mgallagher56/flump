import {
  beforeBothRetiredWords,
  HOUSEHOLD_CASES,
  HOUSEHOLD_RETIREMENT,
  memberAgeLine,
  memberIncomeBasisLine,
  memberIncomeUnavailableLine,
  memberName,
} from "@flump/copy/household";
import { Calendar, ClipboardList, Users } from "@flump/icons/web";
import {
  Button,
  Card,
  CurrencyInput,
  EmptyState,
  InlineAlert,
  Money,
  PageSection,
  ProjectionNotice,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { Link } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import type { HouseholdRetirementViewData } from "../../household";
import { HouseholdCurrencyNotice } from "../HouseholdCurrencyNotice/HouseholdCurrencyNotice";
import {
  caseLabel,
  caseList,
  caseRow,
  caseValue,
  combinedCell,
  combinedHeaderCell,
  combinedRowHeaderCell,
  combinedTable,
  fieldGroup,
  fieldLabel,
  householdFooter,
  memberAge,
  memberCard,
  memberHeader,
  membersGrid,
  memberTitle,
  noteText,
  retirementViewStack,
  sectionNote,
  statePensionLabel,
  statePensionRow,
  targetActions,
  targetCard,
  targetForm,
  targetSummary,
} from "./HouseholdRetirementView.styles";

export interface HouseholdRetirementViewProps {
  data: HouseholdRetirementViewData;
  isSavingTarget?: boolean;
  targetSaveError?: string | null;
  targetSaveSuccess?: string | null;
  onSaveTarget?: (yearlyGbp: number | null) => void;
}

const renderDifference = (differenceGbp: number) => {
  if (differenceGbp === 0) {
    return HOUSEHOLD_RETIREMENT.matchesTarget;
  }
  if (differenceGbp > 0) {
    return (
      <>
        <Money fractionDigits={0} size="sm" value={differenceGbp} />
        {` ${HOUSEHOLD_RETIREMENT.aboveTarget}`}
      </>
    );
  }
  return (
    <>
      <Money fractionDigits={0} size="sm" value={Math.abs(differenceGbp)} />
      {` ${HOUSEHOLD_RETIREMENT.belowTarget}`}
    </>
  );
};

/**
 * Household mode on Retirement (E34 C6). Reads only `GET /household/retirement`. Shows each
 * sharing member's estimate side by side ("You" and the other member's first name), the combined
 * total per case, the household target with a form to set or clear it, one line that State Pension
 * and tax are worked out per person, and the note when the combined figure starts from the later
 * retirement age. A member who does not share is absent, with no placeholder (G3).
 */
export const HouseholdRetirementView: FC<HouseholdRetirementViewProps> = ({
  data,
  isSavingTarget = false,
  targetSaveError = null,
  targetSaveSuccess = null,
  onSaveTarget,
}) => {
  const features = useRolloutFeatures();
  const savedTargetGbp = data.retirement?.target?.yearlyGbp ?? null;
  const [prevSavedTargetGbp, setPrevSavedTargetGbp] = useState<number | null>(savedTargetGbp);
  const [targetInput, setTargetInput] = useState<string>(
    savedTargetGbp === null ? "" : String(savedTargetGbp),
  );
  const [invalidRaw, setInvalidRaw] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  if (prevSavedTargetGbp !== savedTargetGbp) {
    setPrevSavedTargetGbp(savedTargetGbp);
    setTargetInput(savedTargetGbp === null ? "" : String(savedTargetGbp));
    setInvalidRaw(null);
    setFormError(null);
  }

  if (data.currenciesDiffer) {
    return (
      <div className={retirementViewStack()} data-testid="household-retirement-view">
        <HouseholdCurrencyNotice otherName={data.withName} reason="ukOnly" />
      </div>
    );
  }

  if (data.retirement === null) {
    return (
      <div
        className={retirementViewStack()}
        data-testid="household-retirement-view"
        id="household-retirement-view"
      >
        <InlineAlert tone="danger">{HOUSEHOLD_RETIREMENT.loadErrorWeb}</InlineAlert>
      </div>
    );
  }

  const { members, combined, target } = data.retirement;
  const before = data.retirement.beforeBothRetired;
  const beforeWords = before && beforeBothRetiredWords(before, members, data.withName);
  const singleSharer = members.length === 1;

  const parsedInput = (() => {
    const trimmed = targetInput.trim();
    if (trimmed === "") {
      return null;
    }
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  })();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onSaveTarget) {
      return;
    }
    const trimmed = targetInput.trim();
    if (trimmed === "") {
      setFormError(null);
      onSaveTarget(null);
      return;
    }
    const value = Number(trimmed);
    if (!Number.isFinite(value) || value < 0) {
      setFormError(HOUSEHOLD_RETIREMENT.targetInvalid);
      return;
    }
    setFormError(null);
    onSaveTarget(Math.round(value * 100) / 100);
  };

  const handleClear = () => {
    if (!onSaveTarget) {
      return;
    }
    setTargetInput("");
    setInvalidRaw(null);
    setFormError(null);
    onSaveTarget(null);
  };

  return (
    <div
      className={retirementViewStack()}
      data-testid="household-retirement-view"
      id="household-retirement-view"
    >
      <ProjectionNotice lead={HOUSEHOLD_RETIREMENT.noticeLead} />

      {members.length === 0 ? (
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link to="/app/settings?tab=household">{HOUSEHOLD_RETIREMENT.manageSharing}</Link>
            </Button>
          }
          description={HOUSEHOLD_RETIREMENT.emptyDescriptionWeb}
          title={HOUSEHOLD_RETIREMENT.emptyTitle}
        />
      ) : (
        <PageSection
          description={HOUSEHOLD_RETIREMENT.estimatesDescription}
          icon={Users}
          id="household-retirement-estimates"
          title={HOUSEHOLD_RETIREMENT.estimatesTitle}
          tone="neutral"
        >
          <div
            className={membersGrid({ columns: members.length > 1 ? 2 : 1 })}
            data-testid="household-retirement-members"
            id="household-retirement-members"
          >
            {members.map((member) => {
              const name = memberName(member.addedBy, data.withName);
              const incomeBand = member.yearlyIncomeAfterTaxGbp;
              const memberId = `household-retirement-member-${member.addedBy}`;
              return (
                <Card
                  className={memberCard()}
                  data-testid={memberId}
                  grain="standard"
                  id={memberId}
                  key={member.addedBy}
                >
                  <div className={memberHeader()}>
                    <h3 className={memberTitle()}>{name}</h3>
                    <p className={memberAge()}>{memberAgeLine(member)}</p>
                  </div>

                  {incomeBand !== null ? (
                    <>
                      <p className={noteText()}>{memberIncomeBasisLine(member, singleSharer)}</p>
                      <ul aria-label={`${name} estimated yearly income`} className={caseList()}>
                        {HOUSEHOLD_CASES.map(({ key, label }) => (
                          <li className={caseRow()} key={key}>
                            <span className={caseLabel()}>{label}</span>
                            <span className={caseValue()}>
                              <Money fractionDigits={0} size="sm" value={incomeBand[key]} />
                              {` ${HOUSEHOLD_RETIREMENT.aYear}`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className={noteText()}>
                      {memberIncomeUnavailableLine(member, singleSharer)}
                    </p>
                  )}

                  <div className={statePensionRow()}>
                    <span className={statePensionLabel()}>{HOUSEHOLD_RETIREMENT.statePension}</span>
                    <span className={caseValue()}>
                      {member.statePensionYearlyGbp !== null ? (
                        <>
                          <Money
                            fractionDigits={0}
                            size="sm"
                            value={member.statePensionYearlyGbp}
                          />{" "}
                          {HOUSEHOLD_RETIREMENT.aYear}
                        </>
                      ) : (
                        HOUSEHOLD_RETIREMENT.notIncluded
                      )}
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
          <p
            className={sectionNote()}
            data-testid="household-retirement-per-person-note"
            id="household-retirement-per-person-note"
          >
            {HOUSEHOLD_RETIREMENT.perPersonTaxNote}
          </p>
          <p
            className={sectionNote()}
            data-testid="household-retirement-pension-access-note"
            id="household-retirement-pension-access-note"
          >
            {features?.includes("retirementFinalSalary")
              ? HOUSEHOLD_RETIREMENT.pensionAccessNoteFinalSalary
              : HOUSEHOLD_RETIREMENT.pensionAccessNote}
          </p>
        </PageSection>
      )}
      {/* With no one shown too: a member who reset their data is left out until the 30 days end. */}
      <p
        className={sectionNote()}
        data-testid="household-retirement-kept-figures-note"
        id="household-retirement-kept-figures-note"
      >
        {HOUSEHOLD_RETIREMENT.keptFiguresNote}
      </p>

      {before && beforeWords ? (
        <PageSection
          description={beforeWords.description}
          icon={Users}
          id="household-retirement-before-both"
          title={HOUSEHOLD_RETIREMENT.beforeBothTitle}
          tone="neutral"
        >
          <Card
            className={memberCard()}
            data-testid="household-retirement-before-both-card"
            grain="standard"
            id="household-retirement-before-both-card"
          >
            <ul aria-label={beforeWords.description} className={caseList()}>
              {HOUSEHOLD_CASES.map(({ key, label }) => (
                <li className={caseRow()} key={key}>
                  <span className={caseLabel()}>{label}</span>
                  <span className={caseValue()}>
                    <Money
                      fractionDigits={0}
                      size="sm"
                      value={before.yearlyIncomeAfterTaxGbp[key]}
                    />
                    {` ${HOUSEHOLD_RETIREMENT.aYear}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className={noteText()}>{beforeWords.pay}</p>
            <p className={noteText()}>
              {beforeWords.statePension}
              {target === null ? "" : ` ${HOUSEHOLD_RETIREMENT.notComparedWithTarget}`}
            </p>
            <p className={noteText()}>
              {beforeWords.zero ? `${beforeWords.zero} ` : ""}
              {beforeWords.canChange}
            </p>
          </Card>
        </PageSection>
      ) : null}

      {combined !== null ? (
        <PageSection
          description={HOUSEHOLD_RETIREMENT.combinedDescription}
          icon={Calendar}
          id="household-retirement-combined"
          title={HOUSEHOLD_RETIREMENT.combinedTitle}
          tone="neutral"
        >
          <Card grain="standard">
            <table
              className={combinedTable()}
              data-testid="household-retirement-combined-table"
              id="household-retirement-combined-table"
            >
              <thead>
                <tr>
                  <th className={combinedHeaderCell()} scope="col">
                    Case
                  </th>
                  <th className={combinedHeaderCell()} scope="col">
                    Combined yearly income after tax
                  </th>
                  {target?.differenceGbp ? (
                    <th className={combinedHeaderCell()} scope="col">
                      {HOUSEHOLD_RETIREMENT.comparedWithTarget}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {HOUSEHOLD_CASES.map(({ key, label }) => (
                  <tr key={key}>
                    <th className={combinedRowHeaderCell()} scope="row">
                      {label}
                    </th>
                    <td className={combinedCell()}>
                      <Money
                        fractionDigits={0}
                        size="sm"
                        value={combined.yearlyIncomeAfterTaxGbp[key]}
                      />{" "}
                      {HOUSEHOLD_RETIREMENT.aYear}
                    </td>
                    {target?.differenceGbp ? (
                      <td className={combinedCell()}>
                        {renderDifference(target.differenceGbp[key])}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
            {combined.fromLaterRetirement ? (
              <p
                className={sectionNote()}
                data-testid="household-retirement-later-note"
                id="household-retirement-later-note"
              >
                {HOUSEHOLD_RETIREMENT.laterRetirementNote}
              </p>
            ) : null}
          </Card>
        </PageSection>
      ) : members.length > 0 ? (
        <PageSection
          icon={Calendar}
          id="household-retirement-combined"
          title={HOUSEHOLD_RETIREMENT.combinedTitle}
          tone="neutral"
        >
          <Card grain="standard">
            <p className={noteText()}>{HOUSEHOLD_RETIREMENT.combinedUnavailable}</p>
          </Card>
        </PageSection>
      ) : null}

      <PageSection
        description={HOUSEHOLD_RETIREMENT.targetDescription}
        icon={ClipboardList}
        id="household-retirement-target"
        title={HOUSEHOLD_RETIREMENT.targetTitle}
        tone="neutral"
      >
        <Card className={targetCard()} grain="standard">
          <p
            className={targetSummary()}
            data-testid="household-retirement-target-value"
            id="household-retirement-target-value"
          >
            {HOUSEHOLD_RETIREMENT.currentTarget}{" "}
            {target !== null ? (
              <>
                <Money fractionDigits={0} size="sm" value={target.yearlyGbp} />
                {` ${HOUSEHOLD_RETIREMENT.aYear}`}
              </>
            ) : (
              HOUSEHOLD_RETIREMENT.targetNotSet
            )}
          </p>

          {onSaveTarget ? (
            <form className={targetForm()} onSubmit={handleSubmit}>
              <div className={fieldGroup()}>
                <label className={fieldLabel()} htmlFor="household-retirement-target-input">
                  {HOUSEHOLD_RETIREMENT.targetLabel}
                </label>
                <CurrencyInput
                  id="household-retirement-target-input"
                  min={0}
                  value={parsedInput}
                  onInvalid={(raw) => {
                    setInvalidRaw(raw);
                  }}
                  onValueChange={(value) => {
                    setTargetInput(value === null ? (invalidRaw ?? "") : String(value));
                    setInvalidRaw(null);
                  }}
                />
              </div>

              {formError || targetSaveError ? (
                <InlineAlert tone="danger">{formError ?? targetSaveError}</InlineAlert>
              ) : null}

              {targetSaveSuccess && !formError && !targetSaveError ? (
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
                <p className={noteText()} role="status">
                  {targetSaveSuccess}
                </p>
              ) : null}

              <div className={targetActions()}>
                <Button disabled={isSavingTarget} type="submit" variant="primary">
                  {isSavingTarget ? "Saving…" : HOUSEHOLD_RETIREMENT.saveTarget}
                </Button>
                {target !== null ? (
                  <Button
                    disabled={isSavingTarget}
                    type="button"
                    variant="outline"
                    onClick={handleClear}
                  >
                    {HOUSEHOLD_RETIREMENT.clearTarget}
                  </Button>
                ) : null}
              </div>
            </form>
          ) : null}
        </Card>
      </PageSection>

      <div className={householdFooter()}>
        <p className={noteText()}>{HOUSEHOLD_RETIREMENT.sharedOnlyWeb}</p>
        <Button asChild size="sm" variant="link">
          <Link to="/app/settings?tab=household">{HOUSEHOLD_RETIREMENT.manageSharing}</Link>
        </Button>
      </div>
    </div>
  );
};
