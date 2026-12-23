import { useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { Modal, Platform, StyleSheet, View } from "react-native";
import { InSheetContext } from "../../navigation/scrollingTitle";
import { SwitcherCoverContext } from "../../navigation/switcherCover";
import { NARROW_PAGE_LAYOUT, PageLayoutContext } from "../../theme/pageColumn";
import { sheetGone, sheetUp } from "./openSheets";
import type { OpenSheet } from "./openSheets";
import { SheetEditContext } from "./sheetEdit";

export type SheetModalProps = Omit<ComponentProps<typeof Modal>, "onRequestClose" | "onDismiss"> & {
  onRequestClose?: () => void;
  onLinkClose?: () => void;
  onDismiss?: () => void;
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
 * On iOS the sheet follows a finger that pulls it down and closes when let go, by the platform's
 * own gesture (Marc, 22 Dec 2026; STYLE-GUIDE 11.1). Once something in it is typed or chosen
 * (`useMarkSheetEdited`) the pull springs back instead, so nothing typed is lost: Cancel closes it.
 * iOS asks to close even for a pull it held back, so that ask is not passed on. Android's asks come
 * from Back, which closes as before.
 *
 * A link or a reminder that opens a page closes the sheets over it first (`closeOpenSheets`), by
 * the same rule: one with something typed or chosen in it stays, and the page opens once the person
 * is done with it. `onLinkClose` is for a sheet whose
 * `onRequestClose` does more or less than close it.
 */
export function SheetModal({
  children,
  visible,
  onRequestClose,
  onLinkClose = onRequestClose,
  onDismiss,
  ...props
}: SheetModalProps) {
  const cover = useContext(SwitcherCoverContext);
  const markOuter = useContext(SheetEditContext);
  const [edited, setEdited] = useState(false);
  // Each opening starts clean.
  if (edited && !visible) {
    setEdited(false);
  }
  // A list opened from a form is a sheet on a sheet: a choice in it edits the form too.
  const markEdited = useCallback(() => {
    setEdited(true);
    markOuter();
  }, [markOuter]);
  const ios = Platform.OS === "ios";
  const held = ios && edited;

  const sheet = useRef<OpenSheet>({ close: undefined });
  useEffect(() => {
    const it = sheet.current;
    it.close = edited ? undefined : onLinkClose;
    // Let go of with the page it belongs to, however long the sheet takes to slide away.
    return () => {
      it.close = undefined;
    };
  }, [edited, onLinkClose]);
  useEffect(() => (visible ? sheetUp(sheet.current) : undefined), [visible]);
  return (
    <Modal
      {...props}
      visible={visible}
      onDismiss={() => {
        sheetGone(sheet.current);
        onDismiss?.();
      }}
      allowSwipeDismissal={ios && !held && onRequestClose !== undefined}
      onRequestClose={held ? undefined : onRequestClose}
    >
      <SheetEditContext.Provider value={markEdited}>
        <PageLayoutContext.Provider value={NARROW_PAGE_LAYOUT}>
          <InSheetContext.Provider value>{children}</InSheetContext.Provider>
        </PageLayoutContext.Provider>
      </SheetEditContext.Provider>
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
