import { RECEIPT, RECORD_FORM } from "@flump/copy/selfAssessment";
import { useMemo, useRef } from "react";
import type { ComponentRef } from "react";
import { AccessibilityInfo, findNodeHandle, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ReceiptSource } from "../../data/receiptFiles";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Pressable } from "../Pressable/Pressable";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./ReceiptSourceSheet.styles";

const SOURCES: ReadonlyArray<{ source: ReceiptSource; label: string }> = [
  { source: "camera", label: RECEIPT.takePhoto },
  { source: "photos", label: RECEIPT.choosePhoto },
  { source: "files", label: RECEIPT.chooseFile },
];

export interface ReceiptSourceSheetProps {
  /** Shows the sheet while true. The parent sets it false in `onClose`. */
  visible: boolean;
  /** Asks the parent to close it: a source was pressed, or Cancel, the back button or outside. */
  onClose: () => void;
  /** The source pressed, once the phone can open its picker: on iOS, when the sheet has closed. */
  onChoose: (source: ReceiptSource) => void;
  /** Defaults to "receipt-source". */
  testID?: string;
}

/**
 * Where a receipt comes from: the camera, the photos or the files, in a small sheet over the
 * record form. The choices used to open inside the form, with a Cancel of their own just above the
 * form's (owner's design review, 22 December 2026). A tap outside, the back button or Cancel
 * closes it. Screen readers start on its title.
 */
export function ReceiptSourceSheet({
  visible,
  onClose,
  onChoose,
  testID = "receipt-source",
}: ReceiptSourceSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  const chosen = useRef<ReceiptSource | null>(null);
  const focusTitle = () => {
    const node = titleRef.current ? findNodeHandle(titleRef.current) : null;
    if (node != null) {
      AccessibilityInfo.setAccessibilityFocus(node);
    }
  };
  const hand = () => {
    const source = chosen.current;
    chosen.current = null;
    if (source) {
      onChoose(source);
    }
  };
  const choose = (source: ReceiptSource) => {
    chosen.current = source;
    onClose();
    // iOS drops a picker presented while a sheet is still closing, so there it waits for
    // `onDismiss`, which Android never calls.
    if (Platform.OS !== "ios") {
      hand();
    }
  };
  return (
    <SheetModal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={motion.system || motion.chosen ? "none" : "slide"}
      onRequestClose={onClose}
      onShow={focusTitle}
      onDismiss={hand}
      testID={testID}
    >
      <View style={styles.page}>
        {/* A tap outside cancels. Not for a screen reader or keyboard, which have Cancel. */}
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
            <View
              ref={titleRef}
              accessible
              accessibilityRole="header"
              accessibilityLabel={RECEIPT.add}
            >
              <Text textStyle="heading.sm">{RECEIPT.add}</Text>
            </View>
            {SOURCES.map(({ source, label }) => (
              <Button
                key={source}
                label={label}
                variant="outline"
                testID={`${testID}-${source}`}
                onPress={() => choose(source)}
              />
            ))}
          </ScrollView>
          <View style={styles.foot}>
            <Button
              label={RECORD_FORM.cancel}
              variant="ghost"
              testID={`${testID}-cancel`}
              onPress={onClose}
            />
          </View>
        </SafeAreaView>
      </View>
    </SheetModal>
  );
}
