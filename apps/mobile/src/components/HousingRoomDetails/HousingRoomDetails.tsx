import { aMonth, DETAILS, housingFactValue } from "@flump/copy/mortgageEstimates";
import { currentHousingFact, isFigureKnown } from "@flump/finance-engine/mortgage-estimates";
import type {
  CurrentHousingLabel,
  Figure,
  HousingRoom,
} from "@flump/finance-engine/mortgage-estimates";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./HousingRoomDetails.styles";

export interface HousingRoomDetailsProps {
  /** "Left each month before housing" for the switches as set, from the engine. */
  housingRoom: Figure<HousingRoom>;
  includeSavings: boolean;
  includeOtherSpending: boolean;
  onIncludeSavingsChange: (next: boolean) => void;
  onIncludeOtherSpendingChange: (next: boolean) => void;
  /** Opens the Pay tab, where salary is saved on the phone (web's "Open Settings", ruling 3). */
  onOpenPay: () => void;
  /** Opens the Budget tab. */
  onOpenBudget: () => void;
  /** Defaults to "housing-room-details". */
  testID?: string;
}

const HOUSING_LABELS: Record<CurrentHousingLabel, string> = {
  rent: DETAILS.rent,
  mortgage: DETAILS.mortgage,
  housing: DETAILS.housing,
};

/**
 * "Your details" on the Mortgage estimates screen, as web's `HousingRoomSummary` (E12 S22): the two
 * switches with their amounts a month, and the current rent, mortgage payment or housing payment as
 * a plain fact, with "(estimate)" where the engine flags it. With no figure, web's sentence and its
 * two buttons, saying Pay where web says Settings. Each switch's spoken name carries its amount, so
 * the label and the figure are read as one. The switches change only the figure on screen:
 * they are never stored and send nothing.
 */
export function HousingRoomDetails({
  housingRoom,
  includeSavings,
  includeOtherSpending,
  onIncludeSavingsChange,
  onIncludeOtherSpendingChange,
  onOpenPay,
  onOpenBudget,
  testID = "housing-room-details",
}: HousingRoomDetailsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const room = isFigureKnown(housingRoom) ? housingRoom.value : null;
  const fact = room ? currentHousingFact(room) : null;
  return (
    <Card variant="glass" testID={testID}>
      <View style={styles.base}>
        <View style={styles.header}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {DETAILS.title}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {room ? DETAILS.subtitle : DETAILS.missing}
          </Text>
        </View>
        {room ? (
          <>
            <View style={styles.toggle}>
              <Switch
                label={DETAILS.savings}
                accessibilityLabel={`${DETAILS.savings}, ${aMonth(room.plannedSavings)}`}
                value={includeSavings}
                onValueChange={onIncludeSavingsChange}
                testID={`${testID}-savings`}
              />
              {/* Read as part of the switch's name, so not a second time on its own. */}
              <Text
                color="secondary"
                tabular
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                testID={`${testID}-savings-amount`}
              >
                {aMonth(room.plannedSavings)}
              </Text>
            </View>
            <View style={styles.toggle}>
              <Switch
                label={DETAILS.otherSpending}
                accessibilityLabel={`${DETAILS.otherSpending}, ${aMonth(room.otherSpending)}`}
                value={includeOtherSpending}
                onValueChange={onIncludeOtherSpendingChange}
                testID={`${testID}-other`}
              />
              {/* Read as part of the switch's name, so not a second time on its own. */}
              <Text
                color="secondary"
                tabular
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                testID={`${testID}-other-amount`}
              >
                {aMonth(room.otherSpending)}
              </Text>
            </View>
            {fact ? (
              <View
                accessible
                accessibilityLabel={`${HOUSING_LABELS[fact.label]}, ${housingFactValue(fact.monthly, fact.estimated, fact.shared)}`}
                style={styles.fact}
                testID={`${testID}-housing`}
              >
                <Text textStyle="label.md" color="secondary">
                  {HOUSING_LABELS[fact.label]}
                </Text>
                <Text tabular>{housingFactValue(fact.monthly, fact.estimated, fact.shared)}</Text>
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.actions}>
            <Button
              label={DETAILS.openPay}
              variant="outline"
              size="sm"
              testID={`${testID}-open-pay`}
              onPress={onOpenPay}
            />
            <Button
              label={DETAILS.openBudget}
              variant="outline"
              size="sm"
              testID={`${testID}-open-budget`}
              onPress={onOpenBudget}
            />
          </View>
        )}
      </View>
    </Card>
  );
}
