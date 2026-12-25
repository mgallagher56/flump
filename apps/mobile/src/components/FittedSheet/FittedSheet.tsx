import { useMemo } from "react";
import type { ReactNode } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { SafeArea } from "../../device/safeArea";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { MOBILE_WIDTH_STEPS } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Pressable } from "../Pressable/Pressable";
import { Screen } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { createStyles } from "./FittedSheet.styles";
import { useShapeAtOpening } from "./useShapeAtOpening";

export interface FittedSheetProps {
  visible: boolean;
  /** The close button's, Back's, the swipe down's (a phone) and a tap outside's (a tablet). */
  onRequestClose: () => void;
  onLinkClose?: () => void;
  /** iOS only: the sheet has left the screen. */
  onDismiss?: () => void;
  /** Held above the words while they scroll. */
  header?: ReactNode;
  children: ReactNode;
  testID: string;
  /** What the sheet shows, the same on a phone and a tablet. */
  pageTestID: string;
}

/**
 * A sheet with only a few words to read. On a phone it is the platform's page sheet. That sheet
 * takes nearly the whole of a tablet however little it holds, so from the tablet width step it is
 * a card in the middle of the window, as tall as its words (STYLE-GUIDE 12.3). It keeps the shape
 * it opened in until it has gone: iOS cannot change a sheet it is already showing.
 */
export function FittedSheet({
  visible,
  onRequestClose,
  header,
  children,
  testID,
  pageTestID,
  ...props
}: FittedSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const still = motion.system !== false || motion.chosen;
  const roomy = useWindowDimensions().width >= MOBILE_WIDTH_STEPS.tablet;
  const asCard = useShapeAtOpening(visible, roomy);
  if (!asCard) {
    return (
      <SheetModal
        {...props}
        looking
        visible={visible}
        animationType={still ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={onRequestClose}
        testID={testID}
      >
        <Screen sheet header={header} testID={pageTestID}>
          {children}
        </Screen>
      </SheetModal>
    );
  }
  return (
    <SheetModal
      {...props}
      looking
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={still ? "none" : "fade"}
      onRequestClose={onRequestClose}
      testID={testID}
    >
      <SafeArea
        edges={["top", "right", "bottom", "left"]}
        style={styles.page}
        testID={`${pageTestID}-card`}
      >
        {/* Not for a screen reader or a keyboard, which have the sheet's own Close. */}
        <Pressable
          accessible={false}
          focusable={false}
          style={styles.scrim}
          testID={`${pageTestID}-scrim`}
          onPress={onRequestClose}
        >
          {null}
        </Pressable>
        <View
          style={styles.card}
          accessibilityViewIsModal
          onAccessibilityEscape={onRequestClose}
          testID={pageTestID}
        >
          {header ? (
            <View style={styles.header} testID={`${pageTestID}-header`}>
              {header}
            </View>
          ) : null}
          <ScrollView style={styles.words} contentContainerStyle={styles.wordsContent}>
            {children}
          </ScrollView>
        </View>
      </SafeArea>
    </SheetModal>
  );
}
