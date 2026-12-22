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
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { OptionList } from "../OptionList/OptionList";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../Text/Text";
import { ToolInputs } from "../ToolInputs/ToolInputs";
import { useSettledAnnouncement } from "../ToolOutcome/ToolOutcome";
import { createStyles } from "./StampDutyEstimate.styles";

export interface StampDutyEstimateProps extends StampDutyInputs {
  /**
   * The active loan tool's price, as the engine's solver results (`estimatesStampDutyFromTool`),
   * or null to ask for a typed price.
   */
  fromEstimate: StampDutyFromEstimate | null;
  onPropertyPriceChange: (value: number | null) => void;
  onJurisdictionChange: (value: UkPropertyTaxJurisdiction) => void;
  onAllFirstTimeBuyersMainHomeChange: (value: boolean) => void;
  /** Opens the section on first draw (the gallery and tests). Defaults to closed. */
  initiallyOpen?: boolean;
  /** Defaults to "stamp-duty". */
  testID?: string;
}

const PLACES = [
  { value: "ENGLAND_NI", label: STAMP_DUTY.englandNi },
  { value: "SCOTLAND", label: STAMP_DUTY.scotland },
  { value: "WALES", label: STAMP_DUTY.wales },
] as const satisfies ReadonlyArray<{ value: UkPropertyTaxJurisdiction; label: string }>;

const YES_NO = [
  { value: "yes", label: STAMP_DUTY.yes },
  { value: "no", label: STAMP_DUTY.no },
] as const;

const PROMPTS: Record<StampDutyPrompt, string> = {
  price: STAMP_DUTY.promptPrice,
  place: STAMP_DUTY.promptPlace,
  rate: STAMP_DUTY.promptRate,
  "first-time-buyer": STAMP_DUTY.promptFirstTimeBuyer,
};

const SHORT_NOTES = { low: STAMP_DUTY.shortLow, high: STAMP_DUTY.shortHigh } as const;

/** A typed price: blank, or any amount from £0, as web's `CurrencyInput`. */
const POUNDS = { min: 0, max: Number.POSITIVE_INFINITY, step: 1 } as const;

/**
 * "Stamp duty estimate" (E12 S22), web's `StampDutyEstimate` behind one closed drawer. Where the
 * property is is never prefilled (E39 MA7); the first-time buyer question shows only where the
 * regime has a relief. The figure, its tax's name, the short-deposit note and the two dates are
 * the engine's (`stampDutyView`, through `calculatePropertyTransactionTax` only). Scenario only:
 * nothing is stored or sent. On a wide page the price and questions sit beside the figure (layout
 * law 3's `SimulatorSplitLayout`); web's panel does not split yet and stays one column at every
 * width, a difference the parity log records.
 */
export function StampDutyEstimate({
  initiallyOpen = false,
  testID = "stamp-duty",
  ...props
}: StampDutyEstimateProps) {
  return (
    <CollapsibleDrawer
      label={STAMP_DUTY.drawer}
      openLabel={STAMP_DUTY.drawer}
      initiallyOpen={initiallyOpen}
      testID={testID}
    >
      {/* Mounted only while open, so the figure is read out only where it is seen. */}
      <Panel {...props} testID={testID} />
    </CollapsibleDrawer>
  );
}

function Panel({
  propertyPriceGbp,
  jurisdiction,
  allFirstTimeBuyersMainHome,
  fromEstimate,
  onPropertyPriceChange,
  onJurisdictionChange,
  onAllFirstTimeBuyersMainHomeChange,
  testID,
}: Omit<StampDutyEstimateProps, "initiallyOpen" | "testID"> & { testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const view = useMemo(
    () =>
      stampDutyView({ propertyPriceGbp, jurisdiction, allFirstTimeBuyersMainHome, fromEstimate }),
    [propertyPriceGbp, jurisdiction, allFirstTimeBuyersMainHome, fromEstimate],
  );
  const label = view.taxLabel ? stampDutyLabel(view.taxLabel) : null;
  const shown = view.result && view.figure && label ? { figure: view.figure, label } : null;
  const shortNote = view.shortNote ? SHORT_NOTES[view.shortNote] : null;
  const dates =
    view.ratesEffectiveFrom && view.sourcesCheckedOn
      ? stampDutyDates(view.ratesEffectiveFrom, view.sourcesCheckedOn)
      : null;
  useSettledAnnouncement(shown ? stampDutyAnnouncement(shown.label, shown.figure) : undefined);

  // On a wide page the price and the two questions sit in 5 twelfths beside the figure and its notes
  // in 7, so the questions never run the page's whole width above the figure (layout law 3; web's
  // panel does not split yet). Stacked 16 apart, as before, anywhere else. One tree throughout.
  return (
    <View style={styles.panel} testID={`${testID}-panel`}>
      <SimulatorSplitLayout
        controls={
          <>
            {view.usesEstimate ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-basis`}>
                {STAMP_DUTY.basis}
              </Text>
            ) : (
              <ToolInputs
                fields={[
                  {
                    key: "propertyPriceGbp",
                    label: STAMP_DUTY.price,
                    kind: "money",
                    limit: POUNDS,
                    value: propertyPriceGbp,
                  },
                ]}
                onChange={(_key, value) => onPropertyPriceChange(value)}
                testID={`${testID}-inputs`}
              />
            )}
            <OptionList
              label={STAMP_DUTY.place}
              options={PLACES}
              value={jurisdiction}
              onChange={onJurisdictionChange}
              testID={`${testID}-place`}
            />
            {view.asksFirstTimeBuyer ? (
              <OptionList
                label={STAMP_DUTY.firstTimeBuyer}
                hint={STAMP_DUTY.firstTimeBuyerHint}
                options={YES_NO}
                value={
                  allFirstTimeBuyersMainHome === null
                    ? null
                    : allFirstTimeBuyersMainHome
                      ? "yes"
                      : "no"
                }
                onChange={(value) => onAllFirstTimeBuyersMainHomeChange(value === "yes")}
                testID={`${testID}-first-time`}
              />
            ) : null}
          </>
        }
        results={
          <>
            {shown ? (
              // The figure, the short note and the dates read as one stop, as SavedMortgage's result.
              <View
                accessible
                accessibilityLabel={[`${shown.label}: ${shown.figure}`, shortNote, dates]
                  .filter(Boolean)
                  .join(", ")}
                style={styles.result}
                testID={`${testID}-result`}
              >
                <Text textStyle="label.md" tabular testID={`${testID}-figure`}>
                  {`${shown.label}: ${shown.figure}`}
                </Text>
                {shortNote ? (
                  <Text textStyle="body.sm" color="secondary" testID={`${testID}-short`}>
                    {shortNote}
                  </Text>
                ) : null}
                {dates ? (
                  <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-dates`}>
                    {dates}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-empty`}>
                {PROMPTS[view.prompt]}
              </Text>
            )}
            <Text textStyle="body.sm" color="secondary">
              {STAMP_DUTY.notIncluded}
            </Text>
          </>
        }
        testID={`${testID}-split`}
      />
    </View>
  );
}
