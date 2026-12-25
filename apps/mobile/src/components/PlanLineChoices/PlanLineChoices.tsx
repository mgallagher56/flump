import type { PickedLine } from "@flump/finance-engine/plans";
import { useMemo } from "react";
import { View } from "react-native";
import { planLineKey } from "../../features/budget/plans/planDrafts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { FormField } from "../FormField/FormField";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./PlanLineChoices.styles";

export interface PlanLineChoicesProps {
  label: string;
  offered: ReadonlyArray<PickedLine>;
  picked: ReadonlyArray<PickedLine>;
  error?: string | null;
  onPick: (lines: ReadonlyArray<PickedLine>) => void;
  testID: string;
}

export function PlanLineChoices({
  label,
  offered,
  picked,
  error = null,
  onPick,
  testID,
}: PlanLineChoicesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ticked = new Set(picked.map(({ ref }) => planLineKey(ref)));
  return (
    <FormField label={label} error={error}>
      <View style={styles.lines}>
        {offered.map((line) => {
          const key = planLineKey(line.ref);
          return (
            <TickBox
              key={key}
              label={line.name}
              checked={ticked.has(key)}
              onChange={(next) =>
                onPick(
                  offered.flatMap(({ ref, name }) =>
                    (planLineKey(ref) === key ? next : ticked.has(planLineKey(ref)))
                      ? [{ ref, name }]
                      : [],
                  ),
                )
              }
              testID={`${testID}-${key}`}
            />
          );
        })}
      </View>
    </FormField>
  );
}
