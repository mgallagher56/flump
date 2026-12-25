import { HOME_SECTIONS } from "@flump/copy/homeCards";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef, ReactNode } from "react";
import { Platform, ScrollView, StatusBar, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { focusScreenReader } from "../../device/focusScreenReader";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useFocusAfterDraw } from "../../navigation/useFocusAfterDraw";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { IconTile } from "../IconTile/IconTile";
import { Pressable } from "../Pressable/Pressable";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./BottomSheet.styles";
import { SheetScrollContext } from "./sheetScroll";
import type { SheetScroll } from "./sheetScroll";

export interface BottomSheetProps {
  visible: boolean;
  title: string;
  /** Read out in place of the title, for a step that also says what a press just did. */
  spokenTitle?: string;
  onClose: () => void;
  /** iOS only: the sheet has left the screen. */
  onDismiss?: () => void;
  /** The button that closes it. "Done" where the sheet saves as it goes. */
  closeLabel?: string;
  children: ReactNode;
  /** Pinned over the closing button, so only for what must be seen at once, such as a failed save. */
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
  spokenTitle = title,
  onClose,
  onDismiss,
  closeLabel = HOME_SECTIONS.done,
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
  // A step's heading is at its top, so in view. It is new with the step, and iOS leaves the focus
  // where it was when asked for a view it has not drawn yet.
  const { target: heading, focusTarget } = useFocusAfterDraw<ComponentRef<typeof View>>({
    alreadyShown: true,
  });
  const read = useRef(step);
  useEffect(() => {
    if (visible && read.current !== step) {
      focusTarget();
    }
    read.current = step;
  }, [visible, step, focusTarget]);
  const list = useRef<ScrollViewInstance | null>(null);
  const [held, setHeld] = useState(false);
  // Where the list is scrolled and how far it can go, for a drag inside it (`SheetScroll`).
  const place = useRef({ at: 0, room: 0, content: 0 });
  // Each step, and each opening, is a new list that starts at its top without a scroll to say so.
  const setList = useCallback((view: ScrollViewInstance | null) => {
    list.current = view;
    place.current.at = 0;
  }, []);
  const scroll = useMemo<SheetScroll>(
    () => ({
      hold: setHeld,
      at: () => place.current.at,
      by: (delta) => {
        const { at, room, content } = place.current;
        const next = Math.min(Math.max(0, content - room), Math.max(0, at + delta));
        if (next !== at) {
          place.current.at = next;
          list.current?.scrollTo({ y: next, animated: false });
        }
      },
      edges: (tell) =>
        list.current
          ?.getNativeScrollRef()
          ?.measureInWindow((_x, y, _width, height) => tell({ top: y, bottom: y + height })),
    }),
    [],
  );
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
      onShow={() => {
        focusScreenReader(heading.current);
        // Where the list is taller than its room (large text), its bar says that there is more.
        list.current?.flashScrollIndicators();
      }}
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
          <ScrollView
            key={step}
            ref={setList}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            scrollEnabled={!held}
            scrollEventThrottle={16}
            onScroll={(event) => {
              place.current.at = event.nativeEvent.contentOffset.y;
            }}
            onLayout={(event) => {
              place.current.room = event.nativeEvent.layout.height;
            }}
            onContentSizeChange={(_width, height) => {
              place.current.content = height;
            }}
            testID={`${testID}-list`}
          >
            <View
              ref={heading}
              accessible
              accessibilityRole="header"
              accessibilityLabel={spokenTitle}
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
            <SheetScrollContext.Provider value={scroll}>{children}</SheetScrollContext.Provider>
          </ScrollView>
          <View style={styles.foot}>
            {notice}
            {foot ?? <Button label={closeLabel} testID={`${testID}-done`} onPress={onClose} />}
          </View>
        </SafeAreaView>
      </SafeAreaView>
    </SheetModal>
  );
}
