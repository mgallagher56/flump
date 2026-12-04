import {
  selfEmployedPensionLines,
  UK_SELF_EMPLOYED_PENSION_RULES,
} from "@flump/finance-engine/retirement";
import type { UkSelfEmployedPensionRules } from "@flump/finance-engine/retirement";
import { CollapsibleDrawer } from "@repo/ui";
import type { FC } from "react";
import { group, link, note, srOnly, stack, text } from "./SelfEmployedPensions.styles";

export interface SelfEmployedPensionsProps {
  /** The engine's rules (one home for every figure). Injectable for stories and tests. */
  rules?: UkSelfEmployedPensionRules;
}

/** Every line lives in the engine, built from its rules, so a change in the law is one edit there (E12 S21). */
export { selfEmployedPensionLines };

/**
 * "Pensions when you are self-employed" (E33 S7, the self-employed view): UK facts on pension
 * saving without an employer, shown only when the saved employment type is self-employed (R4: a
 * fact the user gave chooses a module with fixed content). No figures of the user's.
 */
export const SelfEmployedPensions: FC<SelfEmployedPensionsProps> = ({
  rules = UK_SELF_EMPLOYED_PENSION_RULES,
}) => {
  const lines = selfEmployedPensionLines(rules);
  return (
    <CollapsibleDrawer
      title="Pensions when you are self-employed"
      openLabel="Hide rules"
      closedLabel="Show rules"
    >
      <div className={stack()}>
        <p className={note()}>{lines.intro}</p>
        <div className={group()}>
          {lines.facts.map((line) => (
            <p key={line} className={text()}>
              {line}
            </p>
          ))}
        </div>
        <a
          className={link()}
          href={rules.sources.taxRelief}
          target="_blank"
          rel="noopener noreferrer"
        >
          Tax relief on pension contributions on GOV.UK
          <span className={srOnly()}> (opens in a new tab)</span>
        </a>
      </div>
    </CollapsibleDrawer>
  );
};

export default SelfEmployedPensions;
