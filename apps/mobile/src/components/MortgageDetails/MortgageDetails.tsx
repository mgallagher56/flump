import { estimateHomeEquity, formatYearsLeft } from "@flump/finance-engine/mortgage";
import { useMemo } from "react";
import { View } from "react-native";
import { DETAILS, equityShareSubline, MORTGAGE } from "../../copy/mortgage";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { IconTile } from "../IconTile/IconTile";
import { Money } from "../Money/Money";
import { formatWholePounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./MortgageDetails.styles";

export interface MortgageDetailsProps {
  isBtl: boolean;
  mortgageType: "repayment" | "interest-only";
  /** Years left, 0 when not saved. Buy to let lists none. */
  remainingTerm: number;
  /** The chosen mortgage account's name, or null when none is chosen. */
  accountName: string | null;
  /** "Saved. Last updated November 2026", already in words. */
  savedLine: string;
  /** The engine's equity inputs, or null with no home value or two possible homes. */
  homeEquity: {
    homeValue: number;
    homeSharePercent: number | null;
    mortgageBalance: number;
    mortgageSharePercent: number | null;
  } | null;
  /** Opens S8's edit form for the mortgage. Left out offline. */
  onEdit?: () => void;
  /** Defaults to "mortgage-details". */
  testID?: string;
}

/** One fact, read as label and value together. */
function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.row} testID={testID}>
      <Text textStyle="label.md" color="secondary">
        {label}
      </Text>
      <Text tabular>{value}</Text>
    </View>
  );
}

/**
 * "Your details", as web's `MortgageSummary` (E12 S11): the teal tile (web's clipboard list, M3) and heading, the one Edit
 * button, the Saved line, and the saved facts the hero and strip do not already show: type, the
 * mortgage account, repayment type, years left and "Your equity" (the engine's
 * `estimateHomeEquity`, at the person's own share, in the ordinary text colour whatever its sign).
 */
export function MortgageDetails({
  isBtl,
  mortgageType,
  remainingTerm,
  accountName,
  savedLine,
  homeEquity,
  onEdit,
  testID = "mortgage-details",
}: MortgageDetailsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const equity = homeEquity ? estimateHomeEquity(homeEquity) : null;
  const share = homeEquity
    ? equityShareSubline(
        homeEquity.homeSharePercent,
        homeEquity.mortgageSharePercent,
        homeEquity.mortgageBalance !== 0,
      )
    : null;
  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.header}>
        <IconTile name="clipboard-list" tone="teal" testID={`${testID}-tile`} />
        <View style={styles.headerText}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {DETAILS.title}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {DETAILS.description}
          </Text>
        </View>
      </View>
      {onEdit ? (
        <Button
          label={DETAILS.edit}
          variant="secondary"
          size="sm"
          style={styles.edit}
          testID={`${testID}-edit`}
          onPress={onEdit}
        />
      ) : null}
      <Card variant="glass">
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-saved`}>
          {savedLine}
        </Text>
        <Fact label={DETAILS.type} value={isBtl ? MORTGAGE.btl : MORTGAGE.residential} />
        <Fact label={DETAILS.account} value={accountName ?? DETAILS.noneLinked} />
        <Fact
          label={DETAILS.repaymentType}
          value={mortgageType === "repayment" ? DETAILS.repayment : DETAILS.interestOnly}
        />
        {!isBtl && remainingTerm > 0 ? (
          <Fact
            label={DETAILS.yearsLeft}
            value={formatYearsLeft(remainingTerm)}
            testID={`${testID}-years-left`}
          />
        ) : null}
        {equity ? (
          <View
            accessible
            accessibilityLabel={[DETAILS.equity, formatWholePounds(equity.yours), share]
              .filter(Boolean)
              .join(", ")}
            style={styles.row}
            testID={`${testID}-equity`}
          >
            <Text textStyle="label.md" color="secondary">
              {DETAILS.equity}
            </Text>
            <Money value={equity.yours} size="md" />
            {share ? (
              <Text textStyle="body.sm" color="secondary">
                {share}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Card>
    </View>
  );
}
