import { useMemo } from "react";
import { Linking, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { Text } from "../Text/Text";
import { createStyles } from "./RulesDrawer.styles";

/** One group of finished lines, under its own heading when it has one. */
interface RulesSection {
  heading?: string;
  lines: ReadonlyArray<string>;
}

/** A source on GOV.UK or another official site, opened in the browser. */
interface RulesLink {
  label: string;
  url: string;
}

export interface RulesDrawerProps {
  /** The drawer's name, as web's title ("What happens to unused pension savings"). */
  title: string;
  /** A quiet line before the sections, as web's note ("Shown because your employment type..."). */
  intro?: string;
  /** Finished lines from the engine, in web's order. */
  sections: ReadonlyArray<RulesSection>;
  /** Quieter lines after the sections ("Rules checked on 4 December 2026."). */
  notes?: ReadonlyArray<string>;
  links?: ReadonlyArray<RulesLink>;
  /** Defaults to "rules-drawer". */
  testID?: string;
}

/**
 * A quiet drawer of UK rules as facts, the same for everyone and closed by default, as web's
 * `UnusedPensionSavings` and `SelfEmployedPensions` (E12 S21): finished lines under headings, then
 * notes and the official sources. Every line is the engine's, built from its rules, so no figure or
 * date is typed here. It holds none of the person's figures and no estimate.
 */
export function RulesDrawer({
  title,
  intro,
  sections,
  notes = [],
  links = [],
  testID = "rules-drawer",
}: RulesDrawerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <CollapsibleDrawer label={title} openLabel={title} testID={testID}>
      <View style={styles.body} testID={`${testID}-body`}>
        {intro ? (
          <Text textStyle="body.sm" color="secondary" tabular>
            {intro}
          </Text>
        ) : null}
        {sections.map((section, i) => (
          <View key={section.heading ?? `section-${i}`} style={styles.group}>
            {section.heading ? (
              <Text accessibilityRole="header" textStyle="label.md">
                {section.heading}
              </Text>
            ) : null}
            {section.lines.map((line) => (
              <Text key={line} tabular>
                {line}
              </Text>
            ))}
          </View>
        ))}
        {notes.length > 0 ? (
          <View style={styles.group}>
            {notes.map((line) => (
              <Text key={line} textStyle="body.sm" color="secondary" tabular>
                {line}
              </Text>
            ))}
          </View>
        ) : null}
        {links.map((link) => (
          <Button
            key={link.url}
            label={link.label}
            variant="link"
            size="sm"
            accessibilityRole="link"
            style={styles.link}
            onPress={() => void Linking.openURL(link.url)}
          />
        ))}
      </View>
    </CollapsibleDrawer>
  );
}
