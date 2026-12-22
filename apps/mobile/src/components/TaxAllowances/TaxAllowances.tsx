/**
 * Web's `TaxAllowances` (Savings page, UK, behind the `allowances` rollout area): how much of the
 * ISA, Personal Savings and dividend allowances the saved figures use this tax year. It states what
 * is used, the same for everyone. It never shows what is left, a bar, a countdown or a warning
 * (`fable-decider`, 22 December 2026; advice policy R1, R2).
 */
import { ZONE } from "@flump/copy/pay";
import {
  allowanceNotes,
  allowanceRows,
  allowancesIntro,
  allowanceWorking,
  TAX_ALLOWANCES,
} from "@flump/copy/taxAllowances";
import type { TaxAllowances as TaxAllowancesFigures } from "@flump/finance-engine/savings";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { DataList } from "../DataList/DataList";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { Text } from "../Text/Text";
import { createStyles } from "./TaxAllowances.styles";

export interface TaxAllowancesProps {
  /** The engine's figures for this tax year (`selectTaxAllowances`). */
  allowances: TaxAllowancesFigures;
  /** Defaults to "tax-allowances". */
  testID?: string;
}

export function TaxAllowances({ allowances, testID = "tax-allowances" }: TaxAllowancesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const intro = allowancesIntro(allowances);
  return (
    <CollapsibleSection
      title={TAX_ALLOWANCES.title}
      description={intro}
      summary={intro}
      tile={{ name: "percent", tone: "sage" }}
      defaultOpen
      persistKey="savings.tax-allowances"
      testID={testID}
    >
      <View style={styles.base}>
        <DataList rows={allowanceRows(allowances)} testID={`${testID}-rows`} />
        <View style={styles.notes} testID={`${testID}-notes`}>
          {allowanceNotes(allowances).map((line) => (
            <Text key={line} textStyle="body.sm" color="secondary" tabular>
              {line}
            </Text>
          ))}
        </View>
        <CollapsibleDrawer
          label={TAX_ALLOWANCES.working}
          openLabel={TAX_ALLOWANCES.working}
          testID={`${testID}-working`}
        >
          {allowanceWorking(allowances).map((line) => (
            <Text key={line} textStyle="body.sm" color="secondary" tabular>
              {line}
            </Text>
          ))}
        </CollapsibleDrawer>
        <ProjectionNotice lead={ZONE.unverifiedBanner} testID={`${testID}-notice`} />
      </View>
    </CollapsibleSection>
  );
}
