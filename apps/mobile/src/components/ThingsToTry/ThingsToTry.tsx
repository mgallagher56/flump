import { THINGS_TO_TRY, TRY_DETAIL, TRY_NAME } from "@flump/copy/thingsToTry";
import { PLAN_TRIES } from "@flump/finance-engine/plans";
import type { PlanTry } from "@flump/finance-engine/plans";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { ListRow } from "../ListRow/ListRow";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./ThingsToTry.styles";

export interface ThingsToTryProps {
  plusOn: boolean;
  onOpen: (option: PlanTry) => void;
}

export function ThingsToTry({ plusOn, onOpen }: ThingsToTryProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID="things-to-try">
      <SectionHeader
        title={THINGS_TO_TRY.title}
        description={THINGS_TO_TRY.description}
        tile={{ name: "sliders-horizontal", tone: "rose" }}
        testID="things-to-try-header"
      />
      {plusOn ? <Text color="secondary">{THINGS_TO_TRY.plus}</Text> : null}
      <Card padding="none">
        {PLAN_TRIES.map((option) => (
          <ListRow
            key={option}
            label={TRY_NAME[option]}
            details={[TRY_DETAIL[option]]}
            testID={`try-${option}`}
            onPress={() => onOpen(option)}
          />
        ))}
      </Card>
    </View>
  );
}
