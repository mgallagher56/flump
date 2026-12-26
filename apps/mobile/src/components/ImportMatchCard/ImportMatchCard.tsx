import { matchFileRows, matchOptions, MATCHES } from "@flump/copy/importReview";
import type { ImportMatch, MatchChoice } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { formatPounds } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import { createStyles } from "./ImportMatchCard.styles";

export interface ImportMatchCardProps {
  match: ImportMatch;
  choice: MatchChoice;
  onPick: (choice: MatchChoice) => void;
  disabled?: boolean;
  testID?: string;
}

export function ImportMatchCard({
  match,
  choice,
  onPick,
  disabled = false,
  testID = `import-match-${match.id}`,
}: ImportMatchCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  const side = (
    title: string,
    rows: ReadonlyArray<{ name: string; value: number }>,
    isKept: boolean,
    id: string,
  ) => (
    <View
      key={`${id}-${largeText ? "stacked" : "beside"}`}
      style={largeText ? styles.stackedSide : styles.side}
      testID={id}
    >
      <Text textStyle="body.sm" color="secondary">
        {title}
      </Text>
      {rows.map(({ name, value }, i) => (
        <View
          accessible
          accessibilityLabel={`${name}, ${formatPounds(value)}${isKept ? "" : `, ${MATCHES.replaced}`}`}
          key={`${name}:${i}`}
        >
          <Text
            textStyle={isKept ? "label.md" : "body.md"}
            color={isKept ? "primary" : "secondary"}
          >
            {name}
          </Text>
          <Text
            tabular
            textStyle="numeric.md"
            color={isKept ? "primary" : "secondary"}
            style={isKept ? null : styles.struck}
          >
            {formatPounds(value)}
          </Text>
        </View>
      ))}
    </View>
  );
  return (
    <Card testID={testID}>
      <View style={styles.base}>
        <View style={[styles.sides, largeText ? styles.stacked : null]}>
          {side(MATCHES.inFlump, [match], choice !== "file", `${testID}-saved`)}
          {largeText ? null : (
            <View style={styles.arrow}>
              <Icon name="arrow-right" size="sm" color="secondary" />
            </View>
          )}
          {side(MATCHES.inFile, matchFileRows(match), choice !== "saved", `${testID}-file`)}
        </View>
        <OptionList
          label={MATCHES.choiceFor(match.name)}
          labelHidden
          options={matchOptions(match)}
          value={choice}
          onChange={onPick}
          disabled={disabled}
          variant={largeText ? "list" : "segmented"}
          testID={`${testID}-choice`}
        />
      </View>
    </Card>
  );
}
