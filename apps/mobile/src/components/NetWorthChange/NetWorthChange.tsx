import { MATCHES } from "@flump/copy/importReview";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon } from "../Icon/Icon";
import { formatPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./NetWorthChange.styles";

export interface NetWorthChangeProps {
  now: number;
  after: number;
  updating?: boolean;
  testID?: string;
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <View accessible>
      <Text textStyle="label.md" color="onHero">
        {label}
      </Text>
      <Text textStyle="numeric.lg" tabular color="heroFigure">
        {formatPounds(value)}
      </Text>
    </View>
  );
}

export function NetWorthChange({
  now,
  after,
  updating = false,
  testID = "net-worth-change",
}: NetWorthChangeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View
      accessibilityState={{ busy: updating }}
      style={[styles.base, updating ? styles.updating : null]}
      testID={testID}
    >
      <Figure label={MATCHES.netWorthNow} value={now} />
      <Icon name="arrow-right" size="md" color="onHero" />
      <Figure label={MATCHES.netWorthAfter} value={after} />
    </View>
  );
}
