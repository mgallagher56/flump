import { PLAN } from "@flump/copy/plan";
import { PLUS_PAGE, plusCompareRows } from "@flump/copy/plusBenefits";
import type { PlusBenefitsOn, PlusCompareRow } from "@flump/copy/plusBenefits";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { Text } from "../Text/Text";
import { createStyles } from "./PlusCompare.styles";

export interface PlusCompareProps {
  on: PlusBenefitsOn;
  /** Goes to the plans and their prices. Left out for somebody who has Plus. */
  onGet?: () => void;
}

function useStyles() {
  const theme = useTheme();
  return useMemo(() => createStyles(theme), [theme]);
}

const inWords = (value: string | boolean) =>
  typeof value === "string" ? value : value ? PLUS_PAGE.included : PLUS_PAGE.notIncluded;

function Has({ value }: { value: string | boolean }) {
  const styles = useStyles();
  if (value === true) {
    return <Icon name="circle-check" size="md" color="teal" />;
  }
  return (
    <Text textStyle="body.sm" tabular style={styles.centred}>
      {value === false ? "–" : value}
    </Text>
  );
}

/** What each plan has, read as one line. At large text the plans go under what they are about. */
function Row({ name, free, plus }: PlusCompareRow) {
  const styles = useStyles();
  const largeText = useLargeText();
  const spoken = `${name}. ${PLAN.freeName}: ${inWords(free)}. ${PLAN.plusName}: ${inWords(plus)}.`;
  if (largeText) {
    return (
      <View accessible accessibilityLabel={spoken} style={[styles.stacked, styles.rule]}>
        <Text textStyle="label.md">{name}</Text>
        <Text textStyle="body.sm" tabular>{`${PLAN.freeName}: ${inWords(free)}`}</Text>
        <Text textStyle="body.sm" tabular>{`${PLAN.plusName}: ${inWords(plus)}`}</Text>
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel={spoken} style={[styles.row, styles.rule]}>
      <View style={styles.name}>
        <Text textStyle="body.sm">{name}</Text>
      </View>
      <View style={styles.plan}>
        <Has value={free} />
      </View>
      <View style={[styles.plan, styles.plus]}>
        <Has value={plus} />
      </View>
    </View>
  );
}

/** The free plan and Plus side by side, as web's `PlusCompare` but for the price, the store's. */
export function PlusCompare({ on, onGet }: PlusCompareProps) {
  const styles = useStyles();
  const largeText = useLargeText();
  const { everyone, work } = plusCompareRows(on);
  return (
    <View style={styles.base} testID="plus-compare">
      <Text accessibilityRole="header" textStyle="heading.lg">
        {PLUS_PAGE.compare}
      </Text>
      <Card padding="none">
        <View>
          {largeText ? null : (
            <View
              style={styles.row}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={styles.name} />
              <View style={styles.plan}>
                <Text textStyle="label.md" style={styles.centred}>
                  {PLAN.freeName}
                </Text>
                <Text textStyle="body.sm" color="secondary" style={styles.centred}>
                  {PLUS_PAGE.free}
                </Text>
              </View>
              <View style={[styles.plan, styles.plus]}>
                <Text textStyle="label.md" style={styles.centred}>
                  {PLAN.plusName}
                </Text>
              </View>
            </View>
          )}
          {everyone.map((row) => (
            <Row key={row.name} {...row} />
          ))}
          {work.length > 0 ? (
            <View style={[styles.group, styles.rule]}>
              <Text accessibilityRole="header" textStyle="label.md">
                {PLUS_PAGE.work.title}
              </Text>
            </View>
          ) : null}
          {work.map((row) => (
            <Row key={row.name} {...row} />
          ))}
        </View>
      </Card>
      <Text textStyle="body.sm" color="secondary">
        {PLUS_PAGE.everythingElse}
      </Text>
      {onGet ? <Button label={PLUS_PAGE.get} testID="plus-compare-get" onPress={onGet} /> : null}
    </View>
  );
}
