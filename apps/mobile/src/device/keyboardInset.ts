/**
 * The keyboard's height while it is open, for a form that must scroll clear of it (E12 S8 device
 * check, 27 November 2026). Edge to edge on Android the window no longer shrinks for the keyboard,
 * and `KeyboardAvoidingView` measured from under the stack header padded too little: at 200% text
 * Save stayed under the keyboard. So the screen adds the keyboard's height below its content and
 * scrolls the field being typed in above the keyboard itself, the same on both platforms.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { RefObject } from "react";
import { Keyboard, Platform } from "react-native";
import type { ViewInstance } from "react-native";

/** The keyboard events to follow: iOS tells before the keyboard moves, Android only after. */
const keyboardEvents = () =>
  Platform.OS === "ios"
    ? ({ show: "keyboardWillShow", hide: "keyboardWillHide" } as const)
    : ({ show: "keyboardDidShow", hide: "keyboardDidHide" } as const);

/** The keyboard's height in points, 0 while it is closed. */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const { show, hide } = keyboardEvents();
    const shown = Keyboard.addListener(show, (e) => setInset(Math.max(0, e.endCoordinates.height)));
    const hidden = Keyboard.addListener(hide, () => setInset(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return inset;
}

/**
 * Whether the keyboard is open, whatever its height (a floating keyboard reports little or none).
 * Something floating over the page's bottom hides while it is, so it never covers the field being
 * typed in (WCAG 2.4.11): the quick actions plus does.
 */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const { show, hide } = keyboardEvents();
    const opened = Keyboard.addListener(show, () => setShown(true));
    const closed = Keyboard.addListener(hide, () => setShown(false));
    return () => {
      opened.remove();
      closed.remove();
    };
  }, []);
  return shown;
}

export interface FieldInView {
  /** The field's top and height inside the scrolled content. */
  fieldY: number;
  fieldHeight: number;
  /** How far the content is scrolled now. */
  scrollY: number;
  /** The scroll area's height on screen. */
  viewport: number;
  /** The keyboard's height, covering the bottom of the scroll area. */
  inset: number;
  /** Room to leave between the field and the keyboard. */
  margin: number;
  /**
   * How much of the top of the scroll area a pinned header covers (a calculator's held outcome);
   * a field under it is not in view. 0 when nothing is pinned.
   */
  covered?: number;
}

/**
 * Where to scroll so the field sits above the keyboard, or null when it already does. A field
 * taller than the space left is lined up with the top instead, so its start is what shows. The top
 * is just below a pinned header, when there is one.
 */
export function scrollToShowField({
  fieldY,
  fieldHeight,
  scrollY,
  viewport,
  inset,
  margin,
  covered = 0,
}: FieldInView): number | null {
  const visibleTop = scrollY + covered;
  const visibleBottom = scrollY + viewport - inset;
  const fieldBottom = fieldY + fieldHeight + margin;
  if (fieldY >= visibleTop && fieldBottom <= visibleBottom) {
    return null;
  }
  const aboveKeyboard = viewport - inset;
  if (fieldHeight + margin > aboveKeyboard - covered || fieldY < visibleTop) {
    return Math.max(0, fieldY - margin - covered);
  }
  return Math.max(0, fieldBottom - aboveKeyboard);
}

/**
 * Scrolls the field being typed in above the keyboard, given by a form's `Screen` (a no-op
 * anywhere else). Each text control calls it when it gains focus, because moving between fields
 * with the keyboard already open sends no keyboard event, and Android's scroll view counts the
 * part behind the keyboard as visible. Given the field's frame (its `FormField`: label, control,
 * hint and error line), the whole frame is brought above the keyboard while it fits, and again
 * whenever it grows while the field has focus (a held limit line appearing as you type, S22 device
 * check at 200% text); without one, the focused text input alone.
 */
export const ScrollFieldIntoView = createContext<(frame?: ViewInstance | null) => void>(() => {});

/**
 * The view around a field and its lines (`FormField`), for the control inside it to bring above
 * the keyboard as a whole. None outside a `FormField`.
 */
export const FieldFrame = createContext<RefObject<ViewInstance | null> | null>(null);

/** The form's way to bring the focused field, with its `FormField` lines, above the keyboard. */
export function useScrollFieldIntoView(): () => void {
  const show = useContext(ScrollFieldIntoView);
  const frame = useContext(FieldFrame);
  return useCallback(() => show(frame?.current ?? null), [show, frame]);
}
