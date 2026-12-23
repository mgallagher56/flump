import {
  SPLIT_BILL,
  SPLIT_BILL_ENTRY,
  splitBillAnnouncement,
  splitBillCaption,
} from "@flump/copy/splitBill";
import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import {
  SPLIT_BILL_EXAMPLE,
  SPLIT_BILL_LIMITS,
  splitBillTool,
} from "@flump/finance-engine/calculators";
import type { SplitBillToolInput } from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useMemo, useState } from "react";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { Button } from "../../primitives/Button/Button";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { SliderField } from "../../primitives/SliderField/SliderField";
import type { SliderBand } from "../../primitives/SliderField/SliderField";
import { ctaLabel } from "../ctaLabel";
import {
  splitBillContent,
  splitBillControls,
  splitBillCta,
  splitBillHeader,
  splitBillIntro,
  splitBillRoot,
  splitBillTitle,
} from "./SplitBillCalculator.styles";

export const SPLIT_BILL_DEFAULT_CTA = "Continue to sign up";

/** Most bills are under £200, so most of the slider is for them. Any amount can be typed. */
const BILL_BANDS: ReadonlyArray<SliderBand> = [
  { upTo: 200, step: 1 },
  { upTo: 1000, step: 10 },
  { upTo: SPLIT_BILL_LIMITS.bill.max, step: 100 },
];

/** Past 20 the slider moves in fives, so the common numbers stay easy to hit. Any number can be typed. */
const PEOPLE_BANDS: ReadonlyArray<SliderBand> = [
  { upTo: 20, step: 1 },
  { upTo: SPLIT_BILL_LIMITS.people.max, step: 5 },
];

export interface SplitBillCalculatorProps {
  onSaveAndContinue?: (payload: OnboardingSeedPayload) => void;
  ctaText?: string | null;
  /** When false, nothing is written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting values (examples, not anyone's saved figures). */
  initialValues?: Partial<SplitBillToolInput>;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
}

/**
 * Signed-out tool: one bill, an optional tip, shared equally. Figures are the engine's
 * `splitBillTool`; words are `@flump/copy/splitBill`, shared with the phone. It is a sum and not an
 * estimate, so it has no projection notice. Nothing typed is saved or sent.
 */
export const SplitBillCalculator: FC<SplitBillCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = SPLIT_BILL_DEFAULT_CTA,
  persistSeed = true,
  initialValues,
  embedded = false,
}) => {
  const [values, setValues] = useState<SplitBillToolInput>(() => ({
    ...SPLIT_BILL_EXAMPLE,
    ...initialValues,
  }));
  const set = (change: Partial<SplitBillToolInput>) => setValues((was) => ({ ...was, ...change }));
  const tool = useMemo(() => splitBillTool(values), [values]);

  const handleSave = () => {
    const payload: OnboardingSeedPayload = { inferredModules: ["budget"], timestamp: Date.now() };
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
    <div className={splitBillControls()}>
      <SliderField
        bands={BILL_BANDS}
        format="currency"
        label={SPLIT_BILL.bill}
        {...SPLIT_BILL_LIMITS.bill}
        value={values.bill}
        onChange={(bill) => set({ bill })}
        onClear={() => set({ bill: null })}
      />
      <SliderField
        format="percent"
        helperText={SPLIT_BILL.tipHelp}
        label={SPLIT_BILL.tip}
        {...SPLIT_BILL_LIMITS.tipPercent}
        value={values.tipPercent}
        onChange={(tipPercent) => set({ tipPercent })}
        onClear={() => set({ tipPercent: null })}
      />
      <SliderField
        bands={PEOPLE_BANDS}
        fractionDigits={0}
        label={SPLIT_BILL.people}
        {...SPLIT_BILL_LIMITS.people}
        value={values.people}
        onChange={(people) => set({ people: Math.round(people) })}
        onClear={() => set({ people: null })}
      />
    </div>
  );

  const content = (
    <div className={splitBillContent()}>
      <div data-density="compact" data-testid="split-bill-outcome">
        <KpiCard
          label={SPLIT_BILL.each}
          subtext={splitBillCaption(tool)}
          value={tool.each}
          valueFormat={{ fractionDigits: 2 }}
        />
      </div>
      {ctaText === null ? null : (
        <Button className={splitBillCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}
      <LiveRegion debounceMs={1000} message={splitBillAnnouncement(tool)} visuallyHidden />
    </div>
  );

  return (
    <div className={splitBillRoot()} data-testid="split-bill-tool">
      {embedded ? null : (
        <div className={splitBillHeader()}>
          <h2 className={splitBillTitle()}>{SPLIT_BILL_ENTRY.title}</h2>
          <p className={splitBillIntro()}>{SPLIT_BILL_ENTRY.description}</p>
        </div>
      )}
      <SimulatorSplitLayout
        content={content}
        contentLabel={SPLIT_BILL.contentLabel}
        controls={controls}
        controlsLabel={SPLIT_BILL.controlsLabel}
      />
    </div>
  );
};

export default SplitBillCalculator;
