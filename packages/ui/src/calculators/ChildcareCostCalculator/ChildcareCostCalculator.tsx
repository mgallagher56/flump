import {
  CHILDCARE,
  CHILDCARE_FUNDED_LINKS,
  CHILDCARE_NATION_LABELS,
  CHILDCARE_NI_SUBSIDY_LINK,
  CHILDCARE_TAX_FREE_LINK,
  childcareAnnouncement,
  childcareFundedConditions,
  childcareFundedHint,
  childcareHoursLine,
  childcareMonthCaption,
  childcareNiSubsidyConditions,
  childcareRulesOutOfDate,
  childcareRulesYear,
  childcareSteps,
  childcareTaxFreeConditions,
} from "@flump/copy/childcare";
import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import {
  childcareBudgetAmount,
  CHILDCARE_EXAMPLE,
  CHILDCARE_LIMITS,
  CHILDCARE_NATIONS,
  childcareFundedStart,
  childcareTool,
} from "@flump/finance-engine/calculators";
import type { ChildcareToolInput } from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useMemo, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { FormField } from "../../primitives/FormField/FormField";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { Money } from "../../primitives/Money/Money";
import { Select } from "../../primitives/Select/Select";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { StatusBadge } from "../../primitives/StatusBadge/StatusBadge";
import { Switch } from "../../primitives/Switch/Switch";
import { Table, TBody, Td, THead, Th, Tr } from "../../primitives/Table/Table";
import { ctaLabel } from "../ctaLabel";
import {
  childcareBadges,
  childcareContent,
  childcareControls,
  childcareCta,
  childcareHeader,
  childcareIntro,
  childcareLink,
  childcareNote,
  childcareOutcomes,
  childcareOutcomeText,
  childcareRoot,
  childcareSection,
  childcareSectionTitle,
  childcareStepNote,
  childcareTitle,
} from "./ChildcareCostCalculator.styles";

export const CHILDCARE_DEFAULT_CTA = "Continue to sign up";

/** What the button pre-fills for sign-up: the pages to show. No childcare figure or choice is kept. */
export type ChildcareSeedPayload = OnboardingSeedPayload;

export interface ChildcareCostCalculatorProps {
  onSaveAndContinue?: (payload: ChildcareSeedPayload) => void;
  ctaText?: string | null;
  /**
   * Signed in, with a budget to add to: "Add to budget" takes the button's place and hands over the
   * cost a month in whole pounds. The person checks and saves it there; nothing is saved here. The
   * button is left out while there is no cost to add.
   */
  onAddToBudget?: (monthly: number) => void;
  /** When false, nothing is written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting values (examples, not anyone's saved figures). */
  initialValues?: Partial<ChildcareToolInput>;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
  /** The date the support rules' tax year is read from. Defaults to today; tests and stories pass one. */
  now?: Date;
}

const NATION_OPTIONS = CHILDCARE_NATIONS.map((value) => ({
  value,
  label: CHILDCARE_NATION_LABELS[value],
}));

interface ConditionsProps {
  heading: string;
  as: "h2" | "h3";
  lines: ReadonlyArray<string>;
  link: { label: string; url: string };
}

/** One support's main conditions, with its official page. */
const Conditions: FC<ConditionsProps> = ({ heading, as: Heading, lines, link }) => (
  <section className={childcareSection()}>
    <Heading className={childcareSectionTitle()}>{heading}</Heading>
    <ul>
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
    <p>
      <a className={childcareLink()} href={link.url} rel="noreferrer" target="_blank">
        {link.label} {CHILDCARE.newTab}
      </a>
    </p>
  </section>
);

/**
 * Public tool: what childcare for one child might cost after funded hours, Tax-Free Childcare and,
 * in Northern Ireland, its subsidy. Every figure, limit, start and state is the engine's
 * (`childcareTool`) and every word is `@flump/copy/childcare`, shared with the phone. It never says
 * whether the person qualifies: they choose what to include, and the conditions are the same words
 * for everyone. Nothing typed is saved or sent.
 */
export const ChildcareCostCalculator: FC<ChildcareCostCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = CHILDCARE_DEFAULT_CTA,
  onAddToBudget,
  persistSeed = true,
  initialValues,
  embedded = false,
  now,
}) => {
  const [values, setValues] = useState<ChildcareToolInput>(() => ({
    ...CHILDCARE_EXAMPLE,
    ...initialValues,
  }));
  const set = (change: Partial<ChildcareToolInput>) => setValues((was) => ({ ...was, ...change }));

  // Hours the person set themselves stay when the nation changes (advice policy v1.3).
  const [hoursSet, setHoursSet] = useState(false);

  const nowTime = now?.getTime();
  const tool = useMemo(
    () => childcareTool(values, nowTime === undefined ? undefined : new Date(nowTime)),
    [values, nowTime],
  );
  const { rules, rulesYear, calendarYear, isFallback } = tool.context;
  // Words rather than a £0 that would read as an estimate.
  const noEstimate =
    tool.outcome === "nothingEntered" ? (
      <span className={childcareOutcomeText()}>{CHILDCARE.noEstimate}</span>
    ) : null;
  const budgetAmount = childcareBudgetAmount(tool);
  const cta = onAddToBudget
    ? budgetAmount === null
      ? null
      : { label: CHILDCARE.addToBudget, onClick: () => onAddToBudget(budgetAmount) }
    : ctaText === null
      ? null
      : { label: ctaLabel(ctaText), onClick: () => handleSave() };
  const SectionHeading = embedded ? "h2" : "h3";

  const handleSave = () => {
    const payload: ChildcareSeedPayload = { inferredModules: ["budget"], timestamp: Date.now() };
    if (persistSeed) {
      persistOnboardingSeed(payload);
    }
    if (onSaveAndContinue) {
      onSaveAndContinue(payload);
    } else if (typeof window !== "undefined") {
      window.location.href = "/signup";
    }
  };

  const controls = (
    <div className={childcareControls()}>
      <SliderField
        label={CHILDCARE.hoursPerWeek}
        {...CHILDCARE_LIMITS.hoursPerWeek}
        value={values.hoursPerWeek}
        onChange={(hoursPerWeek) => set({ hoursPerWeek })}
      />
      <SliderField
        label={CHILDCARE.weeksPerYear}
        {...CHILDCARE_LIMITS.weeksPerYear}
        value={values.weeksPerYear}
        onChange={(weeksPerYear) => set({ weeksPerYear })}
      />
      <SliderField
        format="currency"
        fractionDigits={2}
        helperText={CHILDCARE.hourlyRateHelp}
        label={CHILDCARE.hourlyRate}
        {...CHILDCARE_LIMITS.hourlyRate}
        value={values.hourlyRate}
        onChange={(hourlyRate) => set({ hourlyRate })}
      />
      {/* Open to start with: these choices are part of the figure shown (B14's three visible inputs
          sit above it). */}
      <CollapsibleDrawer closedLabel="" defaultOpen openLabel="" title={CHILDCARE.supportTitle}>
        <div className={childcareControls()}>
          <FormField label={CHILDCARE.nation}>
            {(field) => (
              <Select
                aria-describedby={field.describedBy}
                id={field.id}
                options={NATION_OPTIONS}
                value={values.nation}
                onChange={(e) => {
                  const nation = CHILDCARE_NATIONS.find((n) => n === e.target.value);
                  if (nation) {
                    // Until then they are the example's, so another nation brings its own.
                    set(
                      hoursSet
                        ? { nation }
                        : { nation, fundedHoursPerYear: childcareFundedStart(nation, now) },
                    );
                  }
                }}
              />
            )}
          </FormField>
          <SliderField
            helperText={childcareFundedHint(values.nation, rules)}
            label={CHILDCARE.fundedHours}
            {...CHILDCARE_LIMITS.fundedHoursPerYear}
            value={values.fundedHoursPerYear}
            onChange={(fundedHoursPerYear) => {
              setHoursSet(true);
              set({ fundedHoursPerYear });
            }}
          />
          <Switch
            checked={values.includeTaxFree}
            label={CHILDCARE.taxFree}
            onChange={(e) => set({ includeTaxFree: e.target.checked })}
          />
          {tool.showHigherLimit ? (
            <Switch
              checked={values.higherLimit}
              label={CHILDCARE.higherLimit}
              onChange={(e) => set({ higherLimit: e.target.checked })}
            />
          ) : null}
          {tool.showNiSubsidy ? (
            <Switch
              checked={values.includeNiSubsidy}
              label={CHILDCARE.niSubsidy}
              onChange={(e) => set({ includeNiSubsidy: e.target.checked })}
            />
          ) : null}
        </div>
      </CollapsibleDrawer>
    </div>
  );

  const content = (
    <div className={childcareContent()}>
      <div className={childcareBadges()}>
        <StatusBadge variant="neutral">{childcareRulesYear(rulesYear)}</StatusBadge>
      </div>
      {isFallback ? (
        <p
          className={childcareNote()}
          data-testid="childcare-rules-out-of-date"
          id="childcare-rules-out-of-date"
        >
          {childcareRulesOutOfDate(rulesYear, calendarYear)}
        </p>
      ) : null}
      {/* Illustration outcomes, not saved figures, so plain outcome cards rather than a KpiStrip. */}
      <div
        className={childcareOutcomes()}
        data-density="compact"
        data-testid="childcare-outcomes"
        id="childcare-outcomes"
      >
        <KpiCard
          label={CHILDCARE.kpiMonth}
          subtext={childcareMonthCaption(tool.outcome)}
          value={noEstimate ?? tool.monthlyCost}
        />
        <KpiCard
          label={CHILDCARE.kpiYear}
          value={noEstimate ?? <Money size="lg" value={tool.annualCost} />}
        />
      </div>
      <p className={childcareNote()} data-testid="childcare-not-checked" id="childcare-not-checked">
        {CHILDCARE.notChecked}
      </p>

      {cta ? (
        <Button className={childcareCta()} size="md" variant="primary" onClick={cta.onClick}>
          {cta.label} <Icon icon={ArrowRight} size="sm" />
        </Button>
      ) : null}

      <CollapsibleDrawer title={CHILDCARE.workingTitle} variant="quiet">
        <div className={childcareNote()}>
          <p>{childcareHoursLine(tool)}</p>
          <Table caption={CHILDCARE.workingCaption}>
            <THead>
              <Tr>
                <Th scope="col">{CHILDCARE.stepColumn}</Th>
                <Th numeric scope="col">
                  {CHILDCARE.amountColumn}
                </Th>
              </Tr>
            </THead>
            <TBody>
              {childcareSteps(tool, values.higherLimit).map((step) => (
                <Tr key={step.id}>
                  <Th scope="row">
                    {step.label}
                    {step.note ? <span className={childcareStepNote()}>{step.note}</span> : null}
                  </Th>
                  <Td label={CHILDCARE.amountColumn} numeric>
                    {step.figure}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <ul>
            {CHILDCARE.assumptions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </CollapsibleDrawer>

      <CollapsibleDrawer title={CHILDCARE.conditionsTitle} variant="quiet">
        <div className={childcareNote()}>
          <p>{CHILDCARE.conditionsIntro}</p>
          <Conditions
            as={SectionHeading}
            heading={CHILDCARE.fundedHeading}
            lines={childcareFundedConditions(values.nation)}
            link={CHILDCARE_FUNDED_LINKS[values.nation]}
          />
          <Conditions
            as={SectionHeading}
            heading={CHILDCARE.taxFreeHeading}
            lines={childcareTaxFreeConditions(rules)}
            link={CHILDCARE_TAX_FREE_LINK}
          />
          {values.nation === "northernIreland" ? (
            <Conditions
              as={SectionHeading}
              heading={CHILDCARE.niSubsidyHeading}
              lines={childcareNiSubsidyConditions(rules)}
              link={CHILDCARE_NI_SUBSIDY_LINK}
            />
          ) : null}
          <p>{CHILDCARE.universalCredit}</p>
        </div>
      </CollapsibleDrawer>

      <ProjectionNotice lead={CHILDCARE.noticeLead} />
      <LiveRegion debounceMs={1000} message={childcareAnnouncement(tool)} visuallyHidden />
    </div>
  );

  return (
    <div className={childcareRoot()} data-testid="childcare-cost-tool" id="childcare-cost-tool">
      {embedded ? null : (
        <div className={childcareHeader()}>
          <h2 className={childcareTitle()}>{CHILDCARE.title}</h2>
          <p className={childcareIntro()}>{CHILDCARE.intro}</p>
        </div>
      )}

      <SimulatorSplitLayout
        content={content}
        contentLabel={CHILDCARE.contentLabel}
        controls={controls}
        controlsLabel={CHILDCARE.controlsLabel}
      />
    </div>
  );
};

export default ChildcareCostCalculator;
