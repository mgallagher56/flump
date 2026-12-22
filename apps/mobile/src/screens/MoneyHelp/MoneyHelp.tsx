import { MONEY_HELP } from "@flump/copy/moneyHelp";
import { useMemo } from "react";
import { Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { Screen } from "../../components/Screen/Screen";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Text } from "../../components/Text/Text";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./MoneyHelp.styles";

/**
 * Where to get help with money (`flump://page/moneyHelp`), as web's `/learn/help`: the header
 * carries the title, then the same list from the same words, each link opening in the browser. It
 * takes no props on purpose: every reader sees the same list in the same order, and no figure can
 * trigger, move or change it (advice policy R3, R4). Nothing is read, so it shows the same offline.
 */
export function MoneyHelp() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen edges={["right", "bottom", "left"]} testID="money-help">
      <View style={styles.page}>
        <Text color="secondary">{MONEY_HELP.intro}</Text>
        <Text color="secondary">{MONEY_HELP.opens}</Text>
        {MONEY_HELP.groups.map((group) => (
          <View key={group.id} style={styles.group} testID={`money-help-${group.id}`}>
            <Text accessibilityRole="header" textStyle="heading.md">
              {group.heading}
            </Text>
            {group.lead ? <Text color="secondary">{group.lead}</Text> : null}
            <Card>
              {group.entries.map((entry, index) => (
                <View key={entry.url} style={[styles.entry, index > 0 ? styles.divided : null]}>
                  <Button
                    label={entry.name}
                    variant="link"
                    size="sm"
                    accessibilityRole="link"
                    style={styles.link}
                    onPress={() => void Linking.openURL(entry.url)}
                  />
                  <Text textStyle="body.sm" color="secondary">
                    {entry.line}
                  </Text>
                  <StatusBadge label={entry.nations} />
                </View>
              ))}
            </Card>
          </View>
        ))}
        <Text textStyle="body.sm" color="secondary" testID="money-help-notice">
          {`${MONEY_HELP.notice} ${MONEY_HELP.foot}`}
        </Text>
      </View>
    </Screen>
  );
}
