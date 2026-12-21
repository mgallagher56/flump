import type { HouseholdRetirementBand, HouseholdRetirementMember } from "@flump/api-contract";
import { currencyWords, formatCurrency } from "@flump/format";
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
import type { HouseholdRetirementViewData } from "../../household";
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

const CASES: ReadonlyArray<{ key: keyof HouseholdRetirementBand; label: string }> = [
  { key: "lower", label: "Lower" },
  { key: "middle", label: "Middle" },
  { key: "higher", label: "Higher" },
];

export const PER_PERSON_TAX_NOTE =
  "State Pension and income tax are worked out per person, not on a combined income.";

export const LATER_RETIREMENT_NOTE =
  "You retire in different years. The combined figure starts from the later retirement age.";

const memberDisplayName = (
  addedBy: HouseholdRetirementMember["addedBy"],
  otherName: string | null,
): string => (addedBy === "you" ? "You" : (otherName ?? "The other person"));

const memberIncomeBasisLine = (
  member: HouseholdRetirementMember,
  singleSharer: boolean,
): string => {
  const whose = member.addedBy === "you" ? "your" : "their";
  const whenPart = singleSharer ? `from ${whose} retirement` : "once both of you have retired";
  const statePensionPart = member.includesStatePension
    ? `Includes ${whose} State Pension.`
    : `Does not include ${whose} State Pension.`;
  return `Yearly income after tax ${whenPart}. ${statePensionPart}`;
};

const memberIncomeUnavailableLine = (
  member: HouseholdRetirementMember,
  singleSharer: boolean,
): string => {
  const whoseCapitalised = member.addedBy === "you" ? "Your" : "Their";
  if (member.incomeUnavailable === "taxNotWorkedOut") {
    // The other person's card never names a reason tied to where they live (their tax region).
    return member.addedBy === "you"
      ? "Your income after tax could not be worked out, for example because Scottish income tax rates are not covered yet."
      : "Their income after tax could not be worked out for this plan.";
  }
  if (singleSharer) {
    const whose = member.addedBy === "you" ? "your" : "their";
    return `${whoseCapitalised} plan has ended by ${whose} retirement.`;
  }
  return `${whoseCapitalised} plan has ended by the time both of you have retired.`;
};

const COMBINED_START_LINE =
  "Estimate of yearly income after tax in today's prices, once everyone shown has retired.";

const renderDifference = (differenceGbp: number) => {
  if (differenceGbp === 0) {
    return "Matches target";
  }
  if (differenceGbp > 0) {
    return (
      <>
        <Money fractionDigits={0} size="sm" value={differenceGbp} /> above target
      </>
    );
  }
  return (
    <>
      <Money fractionDigits={0} size="sm" value={Math.abs(differenceGbp)} /> below target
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

  if (data.retirement === null) {
    return (
      <div
        className={retirementViewStack()}
        data-testid="household-retirement-view"
        id="household-retirement-view"
      >
        <InlineAlert tone="danger">
          We could not load the household retirement view. Reload the page to try again.
        </InlineAlert>
      </div>
    );
  }

  const { members, combined, target } = data.retirement;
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
      setFormError(`Enter a yearly target of ${formatCurrency(0)} or more.`);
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
      <ProjectionNotice lead="Unverified estimate." />

      {members.length === 0 ? (
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link to="/app/settings?tab=household">Manage what you share</Link>
            </Button>
          }
          description="Each person chooses whether to share their retirement estimate in Settings."
          title="No shared retirement estimates yet"
        />
      ) : (
        <PageSection
          description="Estimated yearly income after tax in today's prices, shown per person."
          icon={Users}
          id="household-retirement-estimates"
          title="Shared estimates"
          tone="neutral"
        >
          <div
            className={membersGrid({ columns: members.length > 1 ? 2 : 1 })}
            data-testid="household-retirement-members"
            id="household-retirement-members"
          >
            {members.map((member) => {
              const name = memberDisplayName(member.addedBy, data.withName);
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
                    <p className={memberAge()}>
                      {member.alreadyRetired || member.retirementAge === null
                        ? "Already retired"
                        : `Retires at ${member.retirementAge}`}
                    </p>
                  </div>

                  {incomeBand !== null ? (
                    <>
                      <p className={noteText()}>{memberIncomeBasisLine(member, singleSharer)}</p>
                      <ul aria-label={`${name} estimated yearly income`} className={caseList()}>
                        {CASES.map(({ key, label }) => (
                          <li className={caseRow()} key={key}>
                            <span className={caseLabel()}>{label}</span>
                            <span className={caseValue()}>
                              <Money fractionDigits={0} size="sm" value={incomeBand[key]} /> a year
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
                    <span className={statePensionLabel()}>State Pension (before tax)</span>
                    <span className={caseValue()}>
                      {member.statePensionYearlyGbp !== null ? (
                        <>
                          <Money
                            fractionDigits={0}
                            size="sm"
                            value={member.statePensionYearlyGbp}
                          />{" "}
                          a year
                        </>
                      ) : (
                        "Not included"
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
            {PER_PERSON_TAX_NOTE}
          </p>
        </PageSection>
      )}

      {combined !== null ? (
        <PageSection
          description={COMBINED_START_LINE}
          icon={Calendar}
          id="household-retirement-combined"
          title="Combined estimate"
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
                      Compared with target
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {CASES.map(({ key, label }) => (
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
                      a year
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
                {LATER_RETIREMENT_NOTE}
              </p>
            ) : null}
          </Card>
        </PageSection>
      ) : members.length > 0 ? (
        <PageSection
          icon={Calendar}
          id="household-retirement-combined"
          title="Combined estimate"
          tone="neutral"
        >
          <Card grain="standard">
            <p className={noteText()}>
              A combined figure could not be worked out from these estimates.
            </p>
          </Card>
        </PageSection>
      ) : null}

      <PageSection
        description="A shared yearly spending target after tax, in today's prices. Either member can set or clear it."
        icon={ClipboardList}
        id="household-retirement-target"
        title="Household target"
        tone="neutral"
      >
        <Card className={targetCard()} grain="standard">
          <p
            className={targetSummary()}
            data-testid="household-retirement-target-value"
            id="household-retirement-target-value"
          >
            Current target:{" "}
            {target !== null ? (
              <>
                <Money fractionDigits={0} size="sm" value={target.yearlyGbp} /> a year
              </>
            ) : (
              "Not set"
            )}
          </p>

          {onSaveTarget ? (
            <form className={targetForm()} onSubmit={handleSubmit}>
              <div className={fieldGroup()}>
                <label className={fieldLabel()} htmlFor="household-retirement-target-input">
                  Yearly target after tax, in {currencyWords()}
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
                  {isSavingTarget ? "Saving…" : "Save target"}
                </Button>
                {target !== null ? (
                  <Button
                    disabled={isSavingTarget}
                    type="button"
                    variant="outline"
                    onClick={handleClear}
                  >
                    Clear target
                  </Button>
                ) : null}
              </div>
            </form>
          ) : null}
        </Card>
      </PageSection>

      <div className={householdFooter()}>
        <p className={noteText()}>Only estimates shared in Settings appear here.</p>
        <Button asChild size="sm" variant="link">
          <Link to="/app/settings?tab=household">Manage what you share</Link>
        </Button>
      </div>
    </div>
  );
};
