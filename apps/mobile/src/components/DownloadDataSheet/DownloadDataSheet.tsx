import { LEGAL_READER } from "@flump/copy/terms";
import { useMemo, useRef } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ExportDataSection } from "../ExportDataSection/ExportDataSection";
import type { ExportDataSectionProps } from "../ExportDataSection/ExportDataSection";
import { Pressable } from "../Pressable/Pressable";
import { SheetModal } from "../SheetModal/SheetModal";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./DownloadDataSheet.styles";

export interface DownloadDataSheetProps extends Omit<
  ExportDataSectionProps,
  "growsUp" | "headingRef"
> {
  visible: boolean;
  onClose: () => void;
}

/**
 * "Download your data" in a small sheet, where the page under it has room only for one row (the
 * terms screen). It stays open behind the phone's share sheet, so what happened is said on it, above
 * the files so that they stay where they are. A
 * tap outside, the back button or Close closes it. Screen readers start on its heading.
 */
export function DownloadDataSheet({ visible, onClose, ...section }: DownloadDataSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const heading = useRef<TextRef>(null);
  return (
    <SheetModal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={motion.system || motion.chosen ? "none" : "slide"}
      onRequestClose={onClose}
      onShow={() => focusScreenReader(heading.current)}
      testID="download-data"
    >
      <View style={styles.page}>
        {/* Not for a screen reader or keyboard, which have Close. */}
        <Pressable
          accessible={false}
          focusable={false}
          style={styles.scrim}
          testID="download-data-scrim"
          onPress={onClose}
        >
          {null}
        </Pressable>
        <SafeAreaView
          edges={["bottom", "left", "right"]}
          style={styles.sheet}
          accessibilityViewIsModal
          testID="download-data-sheet"
        >
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            <ExportDataSection {...section} growsUp headingRef={heading} />
          </ScrollView>
          <View style={styles.foot}>
            <Button
              label={LEGAL_READER.close}
              variant="ghost"
              testID="download-data-close"
              onPress={onClose}
            />
          </View>
        </SafeAreaView>
      </View>
    </SheetModal>
  );
}
