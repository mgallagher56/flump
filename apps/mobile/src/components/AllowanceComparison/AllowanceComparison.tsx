import { ALLOWANCE_COMPARISON, allowanceComparisonWords } from "@flump/copy/allowanceComparison";
import type { AllowanceComparisonWordsInput } from "@flump/copy/allowanceComparison";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { formatWholePounds, Money, spokenPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./AllowanceComparison.styles";

export interface AllowanceComparisonProps extends AllowanceComparisonWordsInput {
  /** What the estimate is missing, with its action. Holds the section open while it is there. */
  unknownEstimate?: ReactNode;
  /** The page's one notice about the estimate, last in the section. */
  notice?: ReactNode;
  /** Opens the GOV.UK page about the allowances. */
  onOpenSource: (url: string) => void;
  /** Defaults to "allowance-comparison". */
  testID?: string;
}

/**
 * Web's `AllowanceComparison`: the expenses recorded for a self-employed or rental source beside
 * the trading or property allowance, which is larger, which one the estimate uses and who cannot
 * use it. Closed until opened, and remembered. It never says which to claim.
 */
export function AllowanceComparison({
  unknownEstimate,
  notice,
  onOpenSource,
  testID = "allowance-comparison",
  ...input
}: AllowanceComparisonProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const { comparison } = input;
  const words = allowanceComparisonWords(input);
  const limit = words.limited
    ? `${ALLOWANCE_COMPARISON.limitedTo} ${formatWholePounds(comparison.allowance)}`
    : null;
  const promptShown = input.allowanceUsedInEstimate === null && unknownEstimate !== undefined;
  const figures = [
    {
      key: "recorded",
      label: ALLOWANCE_COMPARISON.recorded,
      value: comparison.recordedExpenses,
      note: null,
    },
    { key: "allowance", label: words.allowance, value: comparison.usableAllowance, note: limit },
  ];
  return (
    <CollapsibleSection
      title={words.title}
      description={words.rule}
      summary={words.rule}
      tile={{ name: "scale", tone: "violet" }}
      open={promptShown ? true : undefined}
      persistKey={
        comparison.source === "rental" ? "tax.property-allowance" : "tax.trading-allowance"
      }
      testID={testID}
    >
      <View style={styles.base}>
        <View style={[styles.figures, stacked ? styles.figuresStacked : null]}>
          {figures.map(({ key, label, value, note }) => (
            <View
              key={key}
              accessible
              accessibilityLabel={[label, spokenPounds(value), note].filter(Boolean).join(", ")}
              style={styles.figure}
              testID={`${testID}-${key}`}
            >
              <Text textStyle="body.sm" color="secondary">
                {label}
              </Text>
              <Money value={value} size="lg" />
              {note ? (
                <Text textStyle="body.sm" color="secondary" tabular>
                  {note}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
        <View style={styles.lines}>
          {words.share ? (
            <Text tabular testID={`${testID}-share`}>
              {words.share}
            </Text>
          ) : null}
          <Text testID={`${testID}-words`}>{words.comparison}</Text>
          {promptShown ? unknownEstimate : null}
          {words.rest.map((sentence) => (
            <Text key={sentence} tabular>
              {sentence}
            </Text>
          ))}
        </View>
        <CollapsibleDrawer
          label={words.whoCannot}
          openLabel={words.whoCannot}
          testID={`${testID}-exclusions`}
        >
          {words.exclusions.map((who) => (
            <Text key={who} textStyle="body.sm" color="secondary">
              {who}
            </Text>
          ))}
        </CollapsibleDrawer>
        <Button
          label={ALLOWANCE_COMPARISON.sourceLink}
          variant="link"
          size="sm"
          accessibilityRole="link"
          style={styles.link}
          testID={`${testID}-source`}
          onPress={() => onOpenSource(comparison.sourceUrl)}
        />
        {notice}
      </View>
    </CollapsibleSection>
  );
}
