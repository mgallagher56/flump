import {
  formatRuleDate,
  UK_PENSION_INHERITANCE_RULES,
  unusedPensionSavingsLines,
  unusedPensionSavingsNotice,
} from "@flump/finance-engine/retirement";
import type { UkPensionInheritanceRules } from "@flump/finance-engine/retirement";
import { CollapsibleDrawer } from "@repo/ui";
import { useId } from "react";
import type { FC } from "react";
import {
  group,
  heading,
  link,
  links,
  note,
  srOnly,
  stack,
  text,
} from "./UnusedPensionSavings.styles";

export interface UnusedPensionSavingsProps {
  /** Today in the UK as an ISO date (yyyy-mm-dd): the "not before" line shows until the rules apply. */
  todayIso: string;
  /** The engine's rules (one home for every figure and date). Injectable for stories and tests. */
  rules?: UkPensionInheritanceRules;
}

/** Every line and the date words live in the engine, so a change in the law is one edit there (E12 S21). */
export { formatRuleDate, unusedPensionSavingsLines };

/**
 * "What happens to unused pension savings" (E33 S7): UK rules on pensions and inheritance tax
 * from 6 April 2027, as facts the same for every user, closed by default. No estimate: Flump holds
 * no will, gifts or other belongings, and the apportionment and taper points are not confirmed.
 */
export const UnusedPensionSavings: FC<UnusedPensionSavingsProps> = ({
  todayIso,
  rules = UK_PENSION_INHERITANCE_RULES,
}) => {
  const lines = unusedPensionSavingsLines(rules);
  // Unique per instance: Storybook shows light and dark side by side.
  const baseId = useId();
  const ihtId = `${baseId}-iht`;
  const thresholdsId = `${baseId}-thresholds`;
  const incomeTaxId = `${baseId}-income-tax`;
  const notice = unusedPensionSavingsNotice(rules, todayIso);
  return (
    <CollapsibleDrawer
      title="What happens to unused pension savings"
      openLabel="Hide rules"
      closedLabel="Show rules"
    >
      <div className={stack()}>
        <div className={group()}>
          <p className={text()}>{lines.intro}</p>
          {notice === "notYetLaw" && (
            <p className={text()} id="pension-iht-not-law" data-testid="pension-iht-not-law">
              {lines.notYetLaw}
            </p>
          )}
          {notice === "notBefore" && <p className={text()}>{lines.notBefore}</p>}
        </div>
        <section className={group()} aria-labelledby={ihtId}>
          <h3 className={heading()} id={ihtId}>
            Inheritance tax
          </h3>
          {lines.inheritanceTax.map((line) => (
            <p key={line} className={text()}>
              {line}
            </p>
          ))}
        </section>
        <section className={group()} aria-labelledby={thresholdsId}>
          <h3 className={heading()} id={thresholdsId}>
            Thresholds
          </h3>
          {lines.thresholds.map((line) => (
            <p key={line} className={text()}>
              {line}
            </p>
          ))}
        </section>
        <section className={group()} aria-labelledby={incomeTaxId}>
          <h3 className={heading()} id={incomeTaxId}>
            Income tax for the person who inherits
          </h3>
          {lines.incomeTax.map((line) => (
            <p key={line} className={text()}>
              {line}
            </p>
          ))}
        </section>
        <div className={group()}>
          <p className={note()}>{lines.noEstimate}</p>
          <p className={note()}>{lines.checked}</p>
          <div className={links()}>
            <a
              className={link()}
              href={rules.sources.inheritanceTax}
              target="_blank"
              rel="noopener noreferrer"
            >
              Inheritance tax on GOV.UK
              <span className={srOnly()}> (opens in a new tab)</span>
            </a>
            <a
              className={link()}
              href={rules.sources.inheritedPensionTax}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tax on a pension you inherit on GOV.UK
              <span className={srOnly()}> (opens in a new tab)</span>
            </a>
          </div>
        </div>
      </div>
    </CollapsibleDrawer>
  );
};

export default UnusedPensionSavings;
