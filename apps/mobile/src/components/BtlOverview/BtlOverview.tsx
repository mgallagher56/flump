import { BTL_OVERVIEW, btlPropertyCount, grossYieldLine } from "@flump/copy/mortgage";
import type { BtlPropertyYield } from "@flump/finance-engine/self-assessment";
import { useMemo } from "react";
import { View } from "react-native";
import { useUkRules } from "../../country/ukRules";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./BtlOverview.styles";

export interface BtlOverviewProps {
  /**
   * The rental Property accounts saved on Accounts, each with its gross yield for the current tax
   * year from the rent linked to it in Self Assessment (the engine's `selectBtlPropertyYields`).
   */
  properties: ReadonlyArray<BtlPropertyYield>;
  /** Opens Accounts, where each rental property is kept. */
  onManage: () => void;
  /**
   * With no rental property saved, adds it here instead (owner, 12 Dec 2026: an area adds its own
   * accounts; Accounts is the shared data, not where an area sends people to add). Left out when
   * the mortgage is already on a property, or could be on two: then "Edit on Accounts" stays.
   */
  onAddProperty?: () => void;
  /** Defaults to "btl-overview". */
  testID?: string;
}

const hasYield = (
  property: BtlPropertyYield,
): property is BtlPropertyYield & { yieldPct: number } => property.yieldPct !== null;

/**
 * Web's `BtlOverview` (E12 S22 PR D): the properties the person lets, each with its gross yield,
 * and web's prompt when any has no linked rent. Facts only: no yield is called good or poor, and
 * the yields come from the engine; this only puts them into words.
 */
export function BtlOverview({
  properties,
  onManage,
  onAddProperty,
  testID = "btl-overview",
}: BtlOverviewProps) {
  const ukRules = useUkRules();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const count = properties.length;
  const anyWithoutRent = properties.some((property) => !hasYield(property));
  const adds = count === 0 && onAddProperty !== undefined;
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={BTL_OVERVIEW.title}
        description={BTL_OVERVIEW.description}
        tile={{ name: "building-2", tone: "teal" }}
        testID={`${testID}-header`}
        action={
          adds ? (
            <Button
              label={BTL_OVERVIEW.add}
              icon="plus"
              variant="outline"
              size="sm"
              testID={`${testID}-add`}
              onPress={onAddProperty}
            />
          ) : (
            <Button
              label={BTL_OVERVIEW.manage}
              variant="outline"
              size="sm"
              testID={`${testID}-manage`}
              onPress={onManage}
            />
          )
        }
      />
      <Card variant="glass">
        <View style={styles.card}>
          <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-count`}>
            {count === 0 ? BTL_OVERVIEW.none : btlPropertyCount(count)}
          </Text>
          {count > 0 ? (
            <View
              accessibilityLabel={BTL_OVERVIEW.listLabel}
              accessibilityRole="list"
              style={styles.list}
            >
              {properties.map((property) => (
                <View
                  key={property.id}
                  accessible
                  accessibilityLabel={
                    hasYield(property)
                      ? `${property.name}, ${grossYieldLine(property.yieldPct)}`
                      : property.name
                  }
                  style={styles.item}
                  testID={`${testID}-property-${property.id}`}
                >
                  <Text>{property.name}</Text>
                  {hasYield(property) ? (
                    <Text textStyle="body.sm" color="secondary" tabular>
                      {grossYieldLine(property.yieldPct)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
          {anyWithoutRent && ukRules ? (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-prompt`}>
              {BTL_OVERVIEW.prompt}
            </Text>
          ) : null}
        </View>
      </Card>
    </View>
  );
}
