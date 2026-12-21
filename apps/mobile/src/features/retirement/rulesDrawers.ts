import { RULES } from "@flump/copy/retirement";
/**
 * The Retirement screen's two rule drawers (E12 S21) as `RulesDrawer` props, in web's order:
 * "What happens to unused pension savings" (`UnusedPensionSavings`) and "Pensions when you are
 * self-employed" (`SelfEmployedPensions`). Every line, date and figure is the engine's, built from
 * its rules; only the headings and link names are web's words.
 */
import {
  selfEmployedPensionLines,
  UK_PENSION_INHERITANCE_RULES,
  UK_SELF_EMPLOYED_PENSION_RULES,
  unusedPensionSavingsLines,
  unusedPensionSavingsNotice,
} from "@flump/finance-engine/retirement";
import type {
  UkPensionInheritanceRules,
  UkSelfEmployedPensionRules,
} from "@flump/finance-engine/retirement";
import type { RulesDrawerProps } from "../../components/RulesDrawer/RulesDrawer";

/**
 * "What happens to unused pension savings": the "not yet law" line while the rules are proposed,
 * "not before" once enacted until they apply on `todayIso` (today in the UK), then neither.
 */
export function unusedPensionSavingsDrawer(
  todayIso: string,
  rules: UkPensionInheritanceRules = UK_PENSION_INHERITANCE_RULES,
): RulesDrawerProps {
  const lines = unusedPensionSavingsLines(rules);
  const notice = unusedPensionSavingsNotice(rules, todayIso);
  const status =
    notice === "notYetLaw" ? [lines.notYetLaw] : notice === "notBefore" ? [lines.notBefore] : [];
  return {
    title: RULES.unusedTitle,
    sections: [
      { lines: [lines.intro, ...status] },
      { heading: RULES.inheritanceTax, lines: lines.inheritanceTax },
      { heading: RULES.thresholds, lines: lines.thresholds },
      { heading: RULES.incomeTaxInherits, lines: lines.incomeTax },
    ],
    notes: [lines.noEstimate, lines.checked],
    links: [
      { label: RULES.inheritanceTaxLink, url: rules.sources.inheritanceTax },
      { label: RULES.inheritedPensionLink, url: rules.sources.inheritedPensionTax },
    ],
  };
}

/** "Pensions when you are self-employed": the intro as a note, then each fact. */
export function selfEmployedPensionsDrawer(
  rules: UkSelfEmployedPensionRules = UK_SELF_EMPLOYED_PENSION_RULES,
): RulesDrawerProps {
  const lines = selfEmployedPensionLines(rules);
  return {
    title: RULES.selfEmployedTitle,
    intro: lines.intro,
    sections: [{ lines: lines.facts }],
    links: [{ label: RULES.taxReliefLink, url: rules.sources.taxRelief }],
  };
}
