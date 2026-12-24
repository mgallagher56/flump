import type { PageHelpKey } from "@flump/api-contract";
import { PAGE_HELP_BUTTON, pageHelpCopy, SECTION_INTRO_CLOSE } from "@flump/copy/intro";
import { useContext, useMemo, useState } from "react";
import { View } from "react-native";
import { useUkRules } from "../../country/ukRules";
import {
  PAGE_HELP_VISUAL,
  pageHelpChip,
  SECTION_SWITCH_TILE,
} from "../../illustrations/introVisuals";
import { isAskPage, PageHelpAskContext } from "../../navigation/pageHelpAsk";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroChip, IntroPoints } from "../IntroPoints/IntroPoints";
import { Pressable } from "../Pressable/Pressable";
import { Screen } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./PageHelp.styles";

export interface PageHelpProps {
  /** The page whose help this is (PAGE_HELP_KEYS). */
  page: PageHelpKey;
}

/**
 * "How this page works" (web's `PageHelp`; Marc, 16 Dec 2026): a round button in the page header's
 * bar, beside Pause motion and the menu, named "How this page works", that opens the page's help
 * any time in a sheet: the page's name (Home, which has none, its heading) level with the close button
 * and held there while the help scrolls, its example or stamp, then the
 * heading and points from the shared copy. The phone's back or swipe down closes it too. Signed in, on Budget, "Ask about this page" follows the points (`PageHelpAskContext`).
 */
export function PageHelp({ page }: PageHelpProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const reduceMotion = motion.system !== false || motion.chosen;
  const [open, setOpen] = useState(false);
  const renderAsk = useContext(PageHelpAskContext);
  const ukRules = useUkRules();
  const copy = pageHelpCopy(page, ukRules);
  const visual = PAGE_HELP_VISUAL[page];
  const chip = pageHelpChip(visual, ukRules);
  const headingInBar = !useLargeText() && chip === null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={PAGE_HELP_BUTTON}
        testID="page-help-button"
        style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
        onPress={() => setOpen(true)}
      >
        <Icon name="info" color="primary" />
      </Pressable>
      <SheetModal
        looking
        visible={open}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
        testID="page-help-sheet"
      >
        <Screen
          testID={`page-help-${page}`}
          sheet
          header={
            <View style={styles.top}>
              {chip ? (
                <View style={styles.title}>
                  <IntroChip chip={chip} />
                </View>
              ) : null}
              {headingInBar ? (
                <Text textStyle="heading.lg" accessibilityRole="header" style={styles.title}>
                  {copy.heading}
                </Text>
              ) : null}
              <Pressable
                accessibilityLabel={SECTION_INTRO_CLOSE}
                style={({ pressed }) => [
                  styles.button,
                  styles.close,
                  pressed ? styles.pressed : null,
                ]}
                testID="page-help-close"
                onPress={() => setOpen(false)}
              >
                <Icon name="x" color="primary" />
              </Pressable>
            </View>
          }
        >
          <View style={styles.body}>
            {visual.kind === "area" ? (
              <IntroPicture area={visual.area} />
            ) : (
              <IntroPicture
                tiles={[
                  visual.kind === "section" ? SECTION_SWITCH_TILE[visual.section] : visual.tile,
                ]}
              />
            )}
            <IntroPoints heading={headingInBar ? null : copy.heading} points={copy.points} />
            {renderAsk && isAskPage(page) ? renderAsk(page) : null}
          </View>
        </Screen>
      </SheetModal>
    </>
  );
}
