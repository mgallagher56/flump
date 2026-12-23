import { MONEY_HELP_TITLE } from "@flump/copy/moneyHelpTitle";
import { LEARN_CALCULATORS_HEADING, LEARN_LINKS_HEADING, learnGuideNotice } from "@repo/ui/learn";
import type { LearnGuideEntry } from "@repo/ui/learn";
import { useEffect, useMemo } from "react";
import { Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { DebtHelpLink } from "../../components/DebtHelpLink/DebtHelpLink";
import { MoneyHelperGuidance } from "../../components/MoneyHelperGuidance/MoneyHelperGuidance";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { trackAppEvent } from "../../data/visitCounting";
import { findTool } from "../../navigation/toolItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./LearnGuide.styles";

export interface LearnGuideProps {
  guide: LearnGuideEntry;
  /** Opens one of the topic's calculators in the app, by its slug. */
  onOpenTool: (slug: string) => void;
  /** Opens "Where to get help with money" in the app. */
  onOpenHelp: () => void;
  /** False while the calculators area is not open to this person (rollout flags): no links to it. */
  showCalculators?: boolean;
}

/**
 * One money guide (`flump://learn/<slug>`), as web's `/learn/<slug>` and its shared `LearnGuide`:
 * the header carries the guide's title; then the line under it, each section as a heading with its
 * paragraphs and list, the topic's calculators (each opening in the app), the GOV.UK links (in the
 * browser), the topic's one fixed MoneyHelper line, the link to the help page, and the guidance notice with the month the guide
 * was checked. Every word is web's own data (`@repo/ui/learn`), the same for every reader (advice
 * boundary R4). Nothing is read, so it shows the same offline.
 */
export function LearnGuide({
  guide,
  onOpenTool,
  onOpenHelp,
  showCalculators = true,
}: LearnGuideProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tools = showCalculators ? guide.tools.flatMap((slug) => findTool(slug) ?? []) : [];
  const links = guide.links ?? [];
  // Counting visits: which guide was opened (its fixed slug only), as web's guide page.
  useEffect(() => {
    trackAppEvent({ name: "learn-open", data: { guide: guide.slug } });
  }, [guide.slug]);
  return (
    <Screen edges={["right", "bottom", "left"]} testID={`learn-guide-${guide.slug}`}>
      <View style={styles.page}>
        <Text color="secondary" testID="learn-guide-description">
          {guide.description}
        </Text>
        {guide.sections.map((section) => (
          <View key={section.id} style={styles.section} testID={`learn-section-${section.id}`}>
            <Text accessibilityRole="header" textStyle="heading.md">
              {section.heading}
            </Text>
            {section.body.map((paragraph) => (
              <Text key={paragraph}>{paragraph}</Text>
            ))}
            {section.points ? (
              <View style={styles.points}>
                {section.points.map((point) => (
                  <View key={point} style={styles.point}>
                    <Text importantForAccessibility="no" accessibilityElementsHidden>
                      {"\u2022"}
                    </Text>
                    <Text style={styles.pointText}>{point}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}
        {tools.length > 0 ? (
          <View style={styles.related} testID="learn-guide-calculators">
            <Text accessibilityRole="header" textStyle="heading.sm">
              {LEARN_CALCULATORS_HEADING}
            </Text>
            {tools.map((tool) => (
              <Button
                key={tool.slug}
                label={tool.title}
                variant="link"
                size="sm"
                accessibilityRole="link"
                style={styles.link}
                testID={`learn-guide-tool-${tool.slug}`}
                onPress={() => onOpenTool(tool.slug)}
              />
            ))}
          </View>
        ) : null}
        {links.length > 0 ? (
          <View style={styles.related} testID="learn-guide-links">
            <Text accessibilityRole="header" textStyle="heading.sm">
              {LEARN_LINKS_HEADING}
            </Text>
            {links.map((link) => (
              <Button
                key={link.href}
                label={link.label}
                variant="link"
                size="sm"
                accessibilityRole="link"
                style={styles.link}
                testID={`learn-guide-link-${link.href}`}
                onPress={() => void Linking.openURL(link.href)}
              />
            ))}
          </View>
        ) : null}
        {guide.help === "debt" ? <DebtHelpLink /> : null}
        {guide.help === "pension" ? <MoneyHelperGuidance /> : null}
        <Button
          label={MONEY_HELP_TITLE}
          variant="link"
          size="sm"
          accessibilityRole="link"
          style={styles.link}
          testID="learn-guide-help"
          onPress={onOpenHelp}
        />
        <Text textStyle="body.sm" color="secondary" testID="learn-guide-notice">
          {learnGuideNotice(guide.checked)}
        </Text>
      </View>
    </Screen>
  );
}
