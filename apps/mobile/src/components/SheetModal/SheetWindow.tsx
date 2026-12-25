import { StatusBar } from "expo-status-bar";
import { useContext } from "react";
import type { ComponentProps } from "react";
import { Modal, Platform, StyleSheet, View } from "react-native";
import { ButtonsFillContext, NARROW_PAGE_LAYOUT, PageLayoutContext } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { InSheetContext } from "./inSheet";
import { useNoticeInstead } from "./savingOff";
import { SwitcherCoverContext } from "./switcherCover";
import { useOpenSheet } from "./useOpenSheet";

export type SheetWindowProps = Omit<
  ComponentProps<typeof Modal>,
  "onRequestClose" | "onDismiss"
> & {
  onRequestClose?: () => void;
  onLinkClose?: () => void;
  onDismiss?: () => void;
  /** Nothing in it is saved, so it opens in an example too. */
  looking?: boolean;
};

/**
 * The app's only React Native `Modal` (a test bans any other import of it): a sheet (Budget, Pay,
 * Self Assessment, a select field) is a native window above the signed-in shell, so the iOS app
 * switcher cover `SessionGate` draws over the shell would sit under it. While that cover is on, the
 * sheet draws the same cover as its last child, over its own page (E12 S18 security review), in a
 * view marked `accessibilityViewIsModal` so VoiceOver cannot read the page under it either. The
 * cover is iOS only, so Android needs no `importantForAccessibility` on the page. A sheet is
 * narrower than a wide page under it, so what it holds is laid out as one column (tablet plan,
 * piece 3), whether or not it holds a `Screen` of its own, and that `Screen` never draws the title
 * of the page under it.
 *
 * Used as it is, with `onLinkClose` given, by a sheet with nothing to lose: one that saves each
 * change at once, or whose switches only change what it shows. A form uses `SheetModal`.
 *
 * On Android a sheet's window copies the clock and signal icons' colour from the page under it as it
 * opens. A sheet that covers the top of the screen is in the theme's colours whatever that page has
 * there (an example's bar is dark in both), so it says its own colour while it is open. A see-through
 * one leaves the page's top showing and keeps the page's.
 *
 * Where nothing can be saved (an example), a sheet that is not `looking` never opens: the notice that
 * says so opens in its place (`useNoticeInstead`).
 */
export function SheetWindow({
  children,
  visible,
  onRequestClose,
  onLinkClose,
  onDismiss,
  looking = false,
  ...props
}: SheetWindowProps) {
  const wanted = visible ?? false;
  const held = useNoticeInstead(wanted && !looking, onRequestClose ?? onLinkClose);
  const shown = wanted && !held;
  const { scheme } = useTheme();
  const coversTop = Platform.OS === "android" && shown && props.transparent !== true;
  const cover = useContext(SwitcherCoverContext);
  const gone = useOpenSheet(shown, onLinkClose);
  return (
    <>
      {coversTop ? <StatusBar style={scheme === "dark" ? "light" : "dark"} /> : null}
      <Modal
        {...props}
        visible={shown}
        onDismiss={() => {
          gone();
          onDismiss?.();
        }}
        allowSwipeDismissal={Platform.OS === "ios" && onRequestClose !== undefined}
        onRequestClose={onRequestClose}
      >
        <PageLayoutContext.Provider value={NARROW_PAGE_LAYOUT}>
          <InSheetContext.Provider value>
            <ButtonsFillContext value={props.transparent === true}>{children}</ButtonsFillContext>
          </InSheetContext.Provider>
        </PageLayoutContext.Provider>
        {cover ? (
          <View
            style={StyleSheet.absoluteFill}
            accessibilityViewIsModal
            testID="sheet-switcher-cover"
          >
            {cover}
          </View>
        ) : null}
      </Modal>
    </>
  );
}
