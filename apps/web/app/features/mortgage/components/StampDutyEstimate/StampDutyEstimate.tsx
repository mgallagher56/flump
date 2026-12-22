import {
  STAMP_DUTY,
  stampDutyAnnouncement,
  stampDutyDates,
  stampDutyLabel,
} from "@flump/copy/mortgageEstimates";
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

export type { StampDutyFromEstimate };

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
  { value: "ENGLAND_NI", label: STAMP_DUTY.englandNi },
  { value: "SCOTLAND", label: STAMP_DUTY.scotland },
  { value: "WALES", label: STAMP_DUTY.wales },
] as const satisfies ReadonlyArray<{ value: UkPropertyTaxJurisdiction; label: string }>;

const YES_NO_OPTIONS = [
  { value: "yes", label: STAMP_DUTY.yes },
  { value: "no", label: STAMP_DUTY.no },
] as const;

const PROMPTS: Record<StampDutyPrompt, string> = {
  price: STAMP_DUTY.promptPrice,
  place: STAMP_DUTY.promptPlace,
  rate: STAMP_DUTY.promptRate,
  "first-time-buyer": STAMP_DUTY.promptFirstTimeBuyer,
};

const SHORT_NOTES = {
  low: STAMP_DUTY.shortLow,
  high: STAMP_DUTY.shortHigh,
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
  const lineLabel = view.taxLabel ? stampDutyLabel(view.taxLabel) : null;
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
        {STAMP_DUTY.drawer}
        <Icon aria-hidden icon={open ? ChevronUp : ChevronDown} size="sm" />
      </Button>

      {open ? (
        <div className={stampDutyPanel} data-testid={PANEL_ID} id={PANEL_ID}>
          {usesEstimate ? (
            <p className={stampDutyNote} data-testid="stamp-duty-basis" id="stamp-duty-basis">
              {STAMP_DUTY.basis}
            </p>
          ) : (
            <FormField label={STAMP_DUTY.price}>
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
            legend={STAMP_DUTY.place}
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
              hint={STAMP_DUTY.firstTimeBuyerHint}
              legend={STAMP_DUTY.firstTimeBuyer}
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
                {stampDutyDates(view.ratesEffectiveFrom, view.sourcesCheckedOn)}
              </p>
            </div>
          ) : (
            <p className={stampDutyNote} data-testid="stamp-duty-empty" id="stamp-duty-empty">
              {emptyPrompt}
            </p>
          )}

          <p className={stampDutyNote}>{STAMP_DUTY.notIncluded}</p>

          <LiveRegion
            message={figure && lineLabel ? stampDutyAnnouncement(lineLabel, figure) : ""}
          />
        </div>
      ) : null}
    </div>
  );
};
