import {
  DETAILS,
  NOT_SET,
  OWN_PENSION,
  ownPercentLeftOut,
  salaryYearly,
} from "@flump/copy/pension";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { IconTile } from "../IconTile/IconTile";
import { createStyles } from "../PensionDetails/PensionDetails.styles";
import { PensionFact } from "../PensionDetails/PensionFact";
import { Text } from "../Text/Text";

export interface OwnPensionDetailsProps {
  /** The saved income, or null when none is saved: it reads "Not set". */
  income: number | null;
  /** A rate saved in the profile, which this page leaves out and says so. */
  savedPercent: number;
  /** Opens Income's Edit pay details sheet. */
  onEditIncome: () => void;
  onOpenSelfAssessment: () => void;
  /** Shown first inside the card: the pots (`PotList`). */
  children?: ReactNode;
  /** Defaults to "own-pension-details". */
  testID?: string;
}

/**
 * "Your pots" for a self-employed person, as web's `OwnPensionDetails`: the pots, then their
 * income. There is no employer, rate or method to ask for, so nothing is edited here.
 */
export function OwnPensionDetails({
  income,
  savedPercent,
  onEditIncome,
  onOpenSelfAssessment,
  children,
  testID = "own-pension-details",
}: OwnPensionDetailsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.header}>
        <IconTile name="clipboard-list" tone="sky" growWithText={!largeText} />
        <View style={styles.headerText}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {DETAILS.title}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {OWN_PENSION.description}
          </Text>
        </View>
      </View>
      <Card variant="glass">
        {children}
        <View style={styles.facts} testID={`${testID}-facts`}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {OWN_PENSION.facts}
          </Text>
          <PensionFact
            label={OWN_PENSION.income}
            value={income === null ? NOT_SET : salaryYearly(income)}
            unset={income === null}
            testID={`${testID}-income`}
          />
          <Button
            label={OWN_PENSION.editIncomePhone}
            variant="link"
            accessibilityRole="link"
            size="sm"
            style={styles.link}
            testID={`${testID}-edit-income`}
            onPress={onEditIncome}
          />
          {savedPercent > 0 ? (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-percent-note`}>
              {ownPercentLeftOut(savedPercent)}
            </Text>
          ) : null}
          <Text textStyle="body.sm" color="secondary">
            {OWN_PENSION.recordPayments}
          </Text>
          <Button
            label={OWN_PENSION.openSelfAssessment}
            variant="link"
            accessibilityRole="link"
            size="sm"
            style={styles.link}
            testID={`${testID}-self-assessment`}
            onPress={onOpenSelfAssessment}
          />
        </View>
      </Card>
    </View>
  );
}
