import {
  PAGE_HELP_BUTTON,
  pageHelpCopy,
  PAGE_HELP_NOTE,
  SECTION_INTRO_CLOSE,
} from "@flump/api-contract";
import type { PageHelpKey } from "@flump/api-contract";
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
import { Button } from "../Button/Button";
import { Icon } from "../Icon/Icon";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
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
 * any time in a sheet: the page's example or stamp, its name, the heading and points from the
 * shared copy, Close and the note on where to find it again. The phone's back or swipe down closes
 * it too. Signed in, on Budget, "Ask about this page" follows the points (`PageHelpAskContext`).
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
        visible={open}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
        testID="page-help-sheet"
      >
        <Screen testID={`page-help-${page}`} sheet>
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
            <IntroPoints
              chip={pageHelpChip(visual, ukRules)}
              heading={copy.heading}
              points={copy.points}
            />
            {renderAsk && isAskPage(page) ? renderAsk(page) : null}
            <Button
              label={SECTION_INTRO_CLOSE}
              style={styles.close}
              testID="page-help-close"
              onPress={() => setOpen(false)}
            />
            <Text textStyle="body.sm" color="secondary">
              {PAGE_HELP_NOTE}
            </Text>
          </View>
        </Screen>
      </SheetModal>
    </>
  );
}
