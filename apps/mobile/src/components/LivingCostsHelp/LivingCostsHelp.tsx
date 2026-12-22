import { LIVING_COSTS_HELP } from "@flump/copy/livingCosts";
import type { LearnSlug } from "@repo/ui/learn";
import { useMemo } from "react";
import { Linking, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./LivingCostsHelp.styles";

export interface LivingCostsHelpProps {
  /** Opens the money guide in the app. */
  onOpenGuide: (slug: LearnSlug) => void;
}

const { title, lead, nations, links, guide } = LIVING_COSTS_HELP;

/**
 * Web's "Help with living costs" note: GOV.UK's pages, opened in the browser, and Flump's own
 * guide, opened in the app. It takes no figures on purpose: everyone in the UK sees the same note
 * in the same place, and nothing can trigger, move or change it (advice policy R3, R4). The
 * note counts nothing; the guide counts a visit as it does from anywhere.
 */
export function LivingCostsHelp({ onOpenGuide }: LivingCostsHelpProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID="living-costs-help">
      <Text accessibilityRole="header" textStyle="heading.sm">
        {title}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {`${lead} ${nations}`}
      </Text>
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
      <Button
        label={guide.label}
        variant="link"
        size="sm"
        accessibilityRole="link"
        style={styles.link}
        onPress={() => onOpenGuide(guide.slug)}
      />
    </View>
  );
}
