import { HOME_SECTIONS } from "@flump/copy/homeCards";
import { useMemo, useRef } from "react";
import type { ComponentRef, ReactNode } from "react";
import { Platform, ScrollView, StatusBar, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Pressable } from "../Pressable/Pressable";
import { SheetWindow } from "../SheetModal/SheetWindow";
import { Text } from "../Text/Text";
import { createStyles } from "./BottomSheet.styles";

export interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  notice?: ReactNode;
  testID: string;
}

export function BottomSheet({
  visible,
  title,
  onClose,
  children,
  notice,
  testID,
}: BottomSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const android = Platform.OS === "android";
  const statusBar = android ? (StatusBar.currentHeight ?? 0) : 0;
  const heading = useRef<ComponentRef<typeof View>>(null);
  return (
    <SheetWindow
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={motion.system || motion.chosen ? "none" : "slide"}
      onRequestClose={onClose}
      onLinkClose={onClose}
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
          onPress={onClose}
        >
          {null}
        </Pressable>
        <SafeAreaView
          edges={["bottom", "left", "right"]}
          style={styles.sheet}
          accessibilityViewIsModal
          testID={`${testID}-sheet`}
        >
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title}>
              <Text textStyle="heading.sm">{title}</Text>
            </View>
            {children}
          </ScrollView>
          <View style={styles.foot}>
            {notice}
            <Button label={HOME_SECTIONS.done} testID={`${testID}-done`} onPress={onClose} />
          </View>
        </SafeAreaView>
      </SafeAreaView>
    </SheetWindow>
  );
}
