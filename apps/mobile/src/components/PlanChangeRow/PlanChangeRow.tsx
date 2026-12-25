import { PLAN_A_CHANGE, PLAN_USE, planChangeWords } from "@flump/copy/planAChange";
import type { PlanChange } from "@flump/finance-engine/plans";
import { useMemo } from "react";
import { View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./PlanChangeRow.styles";

const { useName: labelToUse } = PLAN_USE;

export interface PlanChangeRowProps {
  change: PlanChange;
  note?: string | null;
  link?: { label: string; onPress: () => void };
  onUse?: () => void;
  useDisabled?: boolean;
  onEdit: () => void;
  onRemove: () => void;
  divided?: boolean;
  testID?: string;
}

export function PlanChangeRow({
  change,
  note = null,
  link,
  onUse,
  useDisabled = false,
  onEdit,
  onRemove,
  divided = false,
  testID = "plan-change",
}: PlanChangeRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = useFigureWords();
  const what = planChangeWords(change);
  const spoken = words.spoken(what);
  return (
    <View style={[styles.base, divided ? styles.divided : null]} testID={testID}>
      <Text tabular accessibilityLabel={spoken}>
        {words.shown(what)}
      </Text>
      {note ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-note`}>
          {note}
        </Text>
      ) : null}
      {link ? (
        <Button
          label={link.label}
          variant="link"
          size="inline"
          accessibilityRole="link"
          style={styles.link}
          testID={`${testID}-link`}
          onPress={link.onPress}
        />
      ) : null}
      <View style={styles.actions}>
        {onUse ? (
          <Button
            label={PLAN_USE.use}
            accessibilityLabel={labelToUse(spoken)}
            variant="secondary"
            size="sm"
            disabled={useDisabled}
            testID={`${testID}-use`}
            onPress={onUse}
          />
        ) : null}
        <Button
          label={PLAN_A_CHANGE.edit}
          accessibilityLabel={PLAN_A_CHANGE.editChange(spoken)}
          variant="outline"
          size="sm"
          testID={`${testID}-edit`}
          onPress={onEdit}
        />
        <Button
          label={PLAN_A_CHANGE.remove}
          accessibilityLabel={PLAN_A_CHANGE.removeChange(spoken)}
          variant="ghost"
          size="sm"
          testID={`${testID}-remove`}
          onPress={onRemove}
        />
      </View>
    </View>
  );
}
