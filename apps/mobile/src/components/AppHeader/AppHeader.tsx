import { useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BACK, OPEN_MENU } from "../../copy/navigation";
import { useTheme, useThemeChoice } from "../../theme/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Icon } from "../Icon";
import { OrbGroup } from "../OrbGroup";
import { type OrbArea, orbsFit, showsOrbs } from "../OrbGroup/OrbGroup.styles";
import { Pressable } from "../Pressable";
import { Text } from "../Text";
import { ThemeCycleButton } from "../ThemeCycleButton";
import { createStyles } from "./AppHeader.styles";

export interface AppHeaderProps {
  /** The screen's name, the page title under the bar's buttons. */
  title: string;
  /** Opens the More list. Left out on More itself. */
  onOpenMenu?: () => void;
  /** A page stacked over the tabs: Back, at the start of the bar. */
  onBack?: () => void;
  /** The screen's area: three orbs in its tones beside the title (web's `OrbGroup`). None in Settings. */
  orbArea?: OrbArea;
}

/**
 * The top bar over each tab and each page stacked on them (E12 S4, plan 9.7): Back on a stacked
 * page, and, as web's phone top bar, the colour theme button (System, Light, Dark, E12 S9) and a
 * menu button that opens the More list. Under it, the screen's name as the page title at web's
 * `pageTitle` size (W1 spec 4), on the canvas below the bar's border as the prototype draws it,
 * with the area's orbs at its end; at large text the title takes their room, as on web.
 * One header everywhere, not the platform's on stacked pages.
 */
export function AppHeader({ title, onOpenMenu, onBack, orbArea }: AppHeaderProps) {
  const theme = useTheme();
  const { preference, setPreference } = useThemeChoice();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { width } = useWindowDimensions();
  const textScale = useTextScale();
  const titleWidth = width - 2 * theme.spacing["page.gutter.sm"];
  const orbs =
    orbArea !== undefined && showsOrbs(orbArea) && orbsFit(theme, titleWidth, textScale)
      ? orbArea
      : undefined;
  return (
    <SafeAreaView edges={["top", "right", "left"]} style={styles.bar}>
      <View testID="header-bar" style={[styles.row, onBack ? styles.rowWithBack : null]}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={BACK}
            testID="header-back"
            style={styles.menu}
            onPress={onBack}
          >
            <Icon name="chevron-left" color="primary" />
          </Pressable>
        ) : null}
        <View style={styles.spacer} />
        <ThemeCycleButton preference={preference} onChange={setPreference} />
        {onOpenMenu ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={OPEN_MENU}
            testID="header-menu"
            style={styles.menu}
            onPress={onOpenMenu}
          >
            <Icon name="menu" color="primary" />
          </Pressable>
        ) : null}
      </View>
      {/* A page with no name (an unknown link) has no heading, not an empty one. */}
      {title ? (
        <View
          testID="header-title-block"
          style={[styles.titleBlock, orbs ? styles.titleBlockWithOrbs : null]}
        >
          <Text
            accessibilityRole="header"
            textStyle="pageTitle"
            wholeWords
            style={orbs ? styles.titleBesideOrbs : null}
          >
            {title}
          </Text>
          {orbs ? <OrbGroup area={orbs} testID="header-orbs" /> : null}
        </View>
      ) : null}
    </SafeAreaView>
  );
}
