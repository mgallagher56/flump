import { HOME_SECTIONS } from "@flump/copy/homeCards";
import { useEffect, useMemo, useRef } from "react";
import type { ComponentRef, ReactNode } from "react";
import { Platform, ScrollView, StatusBar, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { focusScreenReader } from "../../device/focusScreenReader";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { IconTile } from "../IconTile/IconTile";
import { Pressable } from "../Pressable/Pressable";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./BottomSheet.styles";

export interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** iOS only: the sheet has left the screen. */
  onDismiss?: () => void;
  children: ReactNode;
  notice?: ReactNode;
  /** Buttons in place of Done, for a sheet that saves on a press. */
  foot?: ReactNode;
  /** Which step a sheet with several shows. Each is read from its heading, and starts at its top. */
  step?: string;
  /**
   * The step is a form that saves on a press. What was chosen in it is kept as `SheetModal` keeps
   * a form, and a tap outside leaves it up: its own Cancel closes it.
   */
  isForm?: boolean;
  tile?: IntroTile;
  testID: string;
}

export function BottomSheet({
  visible,
  title,
  onClose,
  onDismiss,
  children,
  notice,
  foot,
  step = title,
  isForm = false,
  tile,
  testID,
}: BottomSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const android = Platform.OS === "android";
  const statusBar = android ? (StatusBar.currentHeight ?? 0) : 0;
  const heading = useRef<ComponentRef<typeof View>>(null);
  const read = useRef(step);
  useEffect(() => {
    if (visible && read.current !== step) {
      focusScreenReader(heading.current);
    }
    read.current = step;
  }, [visible, step]);
  return (
    <SheetModal
      form={step}
      savesAsYouGo={!isForm}
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={motion.system || motion.chosen ? "none" : "slide"}
      onRequestClose={onClose}
      onDismiss={onDismiss}
      onShow={() => focusScreenReader(heading.current)}
      testID={testID}
    >
      <SafeAreaView
        edges={android ? [] : ["top"]}
        style={[styles.page, { paddingTop: theme.spacing["12"] + statusBar }]}
        testID={`${testID}-page`}
      >
        <Pressable
          accessible={false}
          focusable={false}
          style={styles.scrim}
          testID={`${testID}-scrim`}
          onPress={isForm ? undefined : onClose}
        >
          {null}
        </Pressable>
        <SafeAreaView
          edges={["bottom", "left", "right"]}
          style={styles.sheet}
          accessibilityViewIsModal
          testID={`${testID}-sheet`}
        >
          <ScrollView key={step} style={styles.list} contentContainerStyle={styles.listContent}>
            <View
              ref={heading}
              accessible
              accessibilityRole="header"
              accessibilityLabel={title}
              style={tile ? styles.stamped : null}
            >
              {tile ? <IconTile name={tile.name} tone={tile.tone} growWithText={false} /> : null}
              <Text
                textStyle={tile ? "heading.lg" : "heading.sm"}
                style={tile ? styles.stampedTitle : null}
              >
                {title}
              </Text>
            </View>
            {children}
          </ScrollView>
          <View style={styles.foot}>
            {notice}
            {foot ?? (
              <Button label={HOME_SECTIONS.done} testID={`${testID}-done`} onPress={onClose} />
            )}
          </View>
        </SafeAreaView>
      </SafeAreaView>
    </SheetModal>
  );
}
