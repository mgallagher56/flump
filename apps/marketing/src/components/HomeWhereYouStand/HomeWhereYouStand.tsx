import {
  breathingRoomValue,
  Button,
  Card,
  controlProps,
  CurrencyInput,
  FormField,
  formatMoney,
  marketingMs,
  useGlide,
  VisuallyHidden,
} from "@repo/ui";
import { useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router-dom";
import type { GsapKit } from "../../motion/loadGsapKit";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import {
  demoActions,
  demoCard,
  demoControls,
  demoNote,
  demoOutcome,
  fieldGroup,
  fieldGroupLegend,
  outcomeDescription,
  outcomeList,
  outcomeRow,
  outcomeTerm,
  outcomeTitle,
  outcomeValue,
} from "./HomeWhereYouStand.styles";
import { EXAMPLE_TOTALS, whereYouStand } from "./whereYouStand";
import type { RoughTotals } from "./whereYouStand";

export const WHERE_YOU_STAND_TITLE = "Try it with ballpark figures";

const WHERE_YOU_STAND_SUBTITLE =
  "Change the example figures to your own ballpark figures and see the three figures your Home page starts with. Nothing is saved or sent.";

/** The Budget page, where left over and breathing room are explained in full. */
const BUDGET_PAGE_PATH = "/features/budget";

const NOT_SET = "Not set";

const gbp = (value: number) => formatMoney(value, { fractionDigits: 0 }).text;

type Field = keyof RoughTotals;

/**
 * A money result. It glides from the figure shown to the new one as the visitor types, never on
 * load or first view (MK13, `useGlide`). The final value is in the server HTML and is what a
 * screen reader hears; the moving digits are hidden from it (MK10).
 */
const GlideMoney: FC<{ value: number }> = ({ value }) => {
  const figure = useGlide(value, { format: gbp });
  return (
    <span data-moving={figure.moving || undefined}>
      <VisuallyHidden>{figure.text}</VisuallyHidden>
      <span aria-hidden="true">{figure.displayText}</span>
    </span>
  );
};

const HAVE_FIELDS: ReadonlyArray<{ key: Field; label: string; hint?: string }> = [
  {
    key: "cash",
    label: "Savings and investments",
    hint: "Bank, savings and investments",
  },
  {
    key: "otherAssets",
    label: "Everything else you own",
    hint: "Pension and your home, if you own one",
  },
  { key: "owed", label: "What you owe", hint: "Mortgage, loans and cards" },
];

const MONTH_FIELDS: ReadonlyArray<{ key: Field; label: string; hint?: string }> = [
  { key: "comesIn", label: "Comes in each month", hint: "After tax" },
  { key: "goesOut", label: "Goes out each month", hint: "Bills, spending and repayments" },
];

/** The card arrives once, by time, when it nears the viewport (MK2). The figures do not move. */
export function whereYouStandMoment({ gsap }: GsapKit, root: HTMLElement): undefined {
  gsap.from(root, {
    y: 24,
    opacity: 0,
    duration: marketingMs("entry") / 1000,
    ease: "calm",
    clearProps: "transform,opacity",
    scrollTrigger: { trigger: root, start: "top 86%", once: true },
  });
}

/**
 * "Try it with ballpark figures" on the home page: five ballpark figures in, the three figures the app's
 * Home page leads with out (net worth, left over each month, breathing room), worked out by the
 * same sums as the app (`whereYouStand`). No tax is worked out, so it needs no estimate
 * notice. It follows the steps above it: enter ballpark figures, see where you stand. Figures are
 * neutral text (MK6): a negative net worth or a short month is stated, never coloured.
 */
export const HomeWhereYouStand: FC = () => {
  const [totals, setTotals] = useState<RoughTotals>({ ...EXAMPLE_TOTALS });
  const result = useMemo(() => whereYouStand(totals), [totals]);
  const cardRef = useRef<HTMLDivElement>(null);
  useGsapMoment(cardRef, whereYouStandMoment);

  const set = (key: Field) => (value: number | null) =>
    setTotals((prev) => ({ ...prev, [key]: value === null ? null : Math.max(0, value) }));

  const fields = (list: typeof HAVE_FIELDS) =>
    list.map(({ key, label, hint }) => (
      <FormField hint={hint} key={key} label={label}>
        {(field) => (
          <CurrencyInput
            {...controlProps(field)}
            data-testid={`where-input-${key}`}
            min={0}
            value={totals[key]}
            onValueChange={set(key)}
          />
        )}
      </FormField>
    ));

  const short = result.leftOver !== null && result.leftOver < 0;

  return (
    <MarketingBand
      bubbles="a"
      id="where-you-stand"
      stop="Try it"
      subtitle={WHERE_YOU_STAND_SUBTITLE}
      title={WHERE_YOU_STAND_TITLE}
      tone="canvas"
    >
      <div ref={cardRef}>
        <Card padding="lg">
          <div className={demoCard}>
            <div className={demoControls}>
              <fieldset className={fieldGroup}>
                <legend className={fieldGroupLegend}>What you have</legend>
                {fields(HAVE_FIELDS)}
              </fieldset>
              <fieldset className={fieldGroup}>
                <legend className={fieldGroupLegend}>Each month</legend>
                {fields(MONTH_FIELDS)}
              </fieldset>
            </div>

            <div className={demoOutcome} data-testid="where-outcome">
              <h3 className={outcomeTitle}>Where you stand</h3>
              <dl className={outcomeList}>
                {/* Each figure is its own polite region, read whole: its name with its value. */}
                <div aria-atomic="true" aria-live="polite" className={outcomeRow}>
                  <dt className={outcomeTerm}>Net worth</dt>
                  <dd className={outcomeValue} data-testid="where-net-worth">
                    <GlideMoney value={result.netWorth} />
                  </dd>
                  <dd className={outcomeDescription}>What you own less what you owe.</dd>
                </div>
                <div aria-atomic="true" aria-live="polite" className={outcomeRow}>
                  <dt className={outcomeTerm}>
                    {result.incomeOnly !== null
                      ? "Comes in each month"
                      : short
                        ? "Short each month"
                        : "Left over each month"}
                  </dt>
                  <dd className={outcomeValue} data-testid="where-left-over">
                    {result.incomeOnly !== null ? (
                      <GlideMoney value={result.incomeOnly} />
                    ) : result.leftOver === null ? (
                      NOT_SET
                    ) : (
                      <GlideMoney value={result.leftOver} />
                    )}
                  </dd>
                  <dd className={outcomeDescription}>
                    {result.incomeOnly !== null
                      ? "Add what goes out to see what is left over."
                      : "What comes in less what goes out."}
                  </dd>
                </div>
                <div aria-atomic="true" aria-live="polite" className={outcomeRow}>
                  <dt className={outcomeTerm}>Breathing room</dt>
                  <dd className={outcomeValue} data-testid="where-breathing-room">
                    {result.breathingRoomMonths === null
                      ? NOT_SET
                      : breathingRoomValue(result.breathingRoomMonths)}
                  </dd>
                  <dd className={outcomeDescription}>
                    How long your cash and savings would cover what goes out.
                  </dd>
                </div>
              </dl>
              <p className={demoNote}>
                In Flump you can mark which bills are essential, so breathing room counts only
                those. Add that detail whenever you like.
              </p>
              <div className={demoActions}>
                <Button asChild size="md" variant="outline">
                  <Link to={BUDGET_PAGE_PATH}>About budget in Flump</Link>
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </MarketingBand>
  );
};
