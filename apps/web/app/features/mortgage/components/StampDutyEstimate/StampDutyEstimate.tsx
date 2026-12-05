import { stampDutyView } from "@flump/finance-engine/mortgage-estimates";
import type {
  StampDutyFromEstimate,
  StampDutyInputs,
  StampDutyPrompt,
  UkPropertyTaxJurisdiction,
} from "@flump/finance-engine/mortgage-estimates";
import {
  Button,
  CurrencyInput,
  controlProps,
  FormField,
  Icon,
  LiveRegion,
  RadioCardGroup,
} from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { optionValue } from "~/utils/optionValue";
import {
  stampDutyFigure,
  stampDutyLine,
  stampDutyNote,
  stampDutyPanel,
  stampDutyRoot,
} from "./StampDutyEstimate.styles";

export type { StampDutyFromEstimate, StampDutyInputs };

export interface StampDutyEstimateProps extends StampDutyInputs {
  /**
   * Set when the active loan tool supplies the property price. The section then shows the tax the
   * solver took off the deposit and asks for no price of its own.
   */
  fromEstimate?: StampDutyFromEstimate | null;
  onPropertyPriceChange: (value: number | null) => void;
  onJurisdictionChange: (value: UkPropertyTaxJurisdiction) => void;
  onAllFirstTimeBuyersMainHomeChange: (value: boolean) => void;
  /** Opens the section on first render (stories and tests). */
  defaultOpen?: boolean;
}

/** Paired `id` and `data-testid` (web tests read `id`, stories read `data-testid`). One per page. */
const TOGGLE_ID = "stamp-duty-toggle";
const PANEL_ID = "stamp-duty-panel";

const LOCATION_OPTIONS = [
  { value: "ENGLAND_NI", label: "England or Northern Ireland" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "WALES", label: "Wales" },
] as const satisfies ReadonlyArray<{ value: UkPropertyTaxJurisdiction; label: string }>;

const YES_NO_OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
] as const;

const PROMPTS: Record<StampDutyPrompt, string> = {
  price: "Enter a property price to see an estimate.",
  place: "Choose where the property is to see an estimate.",
  rate: "No default rate fits once the tax comes off your deposit. Enter an interest rate to see an estimate.",
  "first-time-buyer": "Answer the first-time buyer question to see an estimate.",
};

const SHORT_NOTES = {
  low: "Your deposit, less other buying costs, does not cover this, so no property price is shown.",
  high: "At the higher estimate, your deposit, less other buying costs, does not cover this, so no property price is shown.",
} as const;

/**
 * Estimated stamp duty (E39 S2 and S1c, section 10a MA7). Asks where the property is with no
 * prefill, and whether every buyer is a first-time buyer buying their main home where the regime has
 * a relief. When the active loan tool supplies a property price, shows the tax the solver took off
 * the deposit; otherwise asks for a typed price. Scenario only: values come from and go to
 * `useScenarioState` in the page.
 */
export const StampDutyEstimate: FC<StampDutyEstimateProps> = ({
  propertyPriceGbp,
  jurisdiction,
  allFirstTimeBuyersMainHome,
  onPropertyPriceChange,
  onJurisdictionChange,
  onAllFirstTimeBuyersMainHomeChange,
  fromEstimate = null,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const view = useMemo(
    () =>
      stampDutyView({ propertyPriceGbp, jurisdiction, allFirstTimeBuyersMainHome, fromEstimate }),
    [propertyPriceGbp, jurisdiction, allFirstTimeBuyersMainHome, fromEstimate],
  );
  const { usesEstimate, result, figure } = view;
  const asksFtb = view.asksFirstTimeBuyer;
  const emptyPrompt = PROMPTS[view.prompt];
  const lineLabel = view.taxLabel ? `Estimated ${view.taxLabel}` : null;
  const shortNote = view.shortNote ? SHORT_NOTES[view.shortNote] : null;

  return (
    <div className={stampDutyRoot()} data-testid="stamp-duty-estimate" id="stamp-duty-estimate">
      {/* A hand-built toggle, not CollapsibleDrawer: the drawer takes no id or data-testid for its
          trigger or body, so the paired test ids (component guidelines 5.1) would need an API change. */}
      <Button
        aria-controls={open ? PANEL_ID : undefined}
        aria-expanded={open}
        data-testid={TOGGLE_ID}
        id={TOGGLE_ID}
        size="sm"
        variant="outline"
        onClick={() => setOpen((prev) => !prev)}
      >
        Stamp duty estimate
        <Icon aria-hidden icon={open ? ChevronUp : ChevronDown} size="sm" />
      </Button>

      {open ? (
        <div className={stampDutyPanel} data-testid={PANEL_ID} id={PANEL_ID}>
          {usesEstimate ? (
            <p className={stampDutyNote} data-testid="stamp-duty-basis" id="stamp-duty-basis">
              Worked out on the property price in your estimate above, and taken off your deposit
              with other buying costs.
            </p>
          ) : (
            <FormField label="Property price">
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  placeholder="0"
                  value={propertyPriceGbp}
                  onValueChange={onPropertyPriceChange}
                />
              )}
            </FormField>
          )}

          <RadioCardGroup
            legend="Where is the property?"
            name="stamp-duty-location"
            options={LOCATION_OPTIONS}
            value={jurisdiction ?? ""}
            onValueChange={(value) => {
              const location = optionValue(LOCATION_OPTIONS, value);
              if (location) {
                onJurisdictionChange(location);
              }
            }}
          />

          {asksFtb ? (
            <RadioCardGroup
              hint="A first-time buyer has never owned a home, in the UK or anywhere else."
              legend="Are all the buyers first-time buyers, buying this as their main home?"
              name="stamp-duty-first-time"
              options={YES_NO_OPTIONS}
              value={
                allFirstTimeBuyersMainHome === null ? "" : allFirstTimeBuyersMainHome ? "yes" : "no"
              }
              onValueChange={(value) => onAllFirstTimeBuyersMainHomeChange(value === "yes")}
            />
          ) : null}

          {result && figure && lineLabel ? (
            <div data-testid="stamp-duty-result" id="stamp-duty-result">
              <p className={stampDutyLine}>
                {lineLabel}: <span className={stampDutyFigure}>{figure}</span>
              </p>
              {shortNote ? (
                <p className={stampDutyNote} data-testid="stamp-duty-short" id="stamp-duty-short">
                  {shortNote}
                </p>
              ) : null}
              <p className={stampDutyNote}>
                Rates in effect from {view.ratesEffectiveFrom}. Sources checked on{" "}
                {view.sourcesCheckedOn}.
              </p>
            </div>
          ) : (
            <p className={stampDutyNote} data-testid="stamp-duty-empty" id="stamp-duty-empty">
              {emptyPrompt}
            </p>
          )}

          <p className={stampDutyNote}>
            This is for a main home where no buyer owns another home. Higher rates for additional
            homes and for buyers who are not UK residents are not included.
          </p>

          <LiveRegion message={figure && lineLabel ? `Illustration: ${lineLabel} ${figure}` : ""} />
        </div>
      ) : null}
    </div>
  );
};
