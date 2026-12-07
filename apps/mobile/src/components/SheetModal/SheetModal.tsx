import { useContext } from "react";
import type { ComponentProps } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { SwitcherCoverContext } from "../../navigation/switcherCover";

export type SheetModalProps = ComponentProps<typeof Modal>;

/**
 * The app's only React Native `Modal` (a test bans any other import of it): a sheet (Budget, Pay,
 * Self Assessment, a select field) is a native window above the signed-in shell, so the iOS app
 * switcher cover `SessionGate` draws over the shell would sit under it. While that cover is on, the
 * sheet draws the same cover as its last child, over its own page (E12 S18 security review), in a
 * view marked `accessibilityViewIsModal` so VoiceOver cannot read the page under it either. The
 * cover is iOS only, so Android needs no `importantForAccessibility` on the page.
 */
export function SheetModal({ children, ...props }: SheetModalProps) {
  const cover = useContext(SwitcherCoverContext);
  return (
    <Modal {...props}>
      {children}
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
  );
}
