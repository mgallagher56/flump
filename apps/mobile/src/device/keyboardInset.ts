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

/** Half a 48 point touch target: a press is kept in view as the control round the point touched. */
const TOUCH_HALF = 24;

export interface PressInView {
  /** Where the page was last touched, in window points. */
  touchY: number;
  /** The bottom overlay's top, in window points. */
  overlayTop: number;
  /** The scroll area's top on screen, in window points. */
  viewportTop: number;
  /** The scroll area's height on screen. */
  viewport: number;
  scrollY: number;
  margin: number;
  /** How much of the top a pinned header covers, as `FieldInView`. */
  covered?: number;
}

/**
 * Where to scroll so the control just pressed stays above a bottom overlay that arrived after the
 * press (a "Saved" toast), or null when it is not under it. It only ever scrolls down: the room
 * below the content gives the page that far to go, and a control above the overlay stays put.
 */
export function scrollToKeepPress({
  touchY,
  overlayTop,
  viewportTop,
  viewport,
  scrollY,
  margin,
  covered = 0,
}: PressInView): number | null {
  const to = scrollToShowField({
    fieldY: scrollY + (touchY - viewportTop) - TOUCH_HALF,
    fieldHeight: 2 * TOUCH_HALF,
    scrollY,
    viewport,
    inset: Math.max(0, viewportTop + viewport - overlayTop),
    margin,
    covered,
  });
  return to !== null && to > scrollY ? to : null;
}

export interface FrameInView extends FieldInView {
  /** The frame's top and height inside the scrolled content: the field and the lines around it. */
  frameY: number;
  frameHeight: number;
  /** Whether the frame's end (a form's buttons) matters more than its start: `FieldFrameValue`. */
  keepEnd?: boolean;
}

/**
 * Where to scroll so the focused field's frame sits above the keyboard, or null when it already
 * does. A frame that fits shows whole. One that does not shows the field alone, as a field without
 * a frame; with `keepEnd` its end comes up instead, as far as the field's top allows, so the
 * buttons under the field stay in reach without the field itself going out of view. A field
 * taller than the room shows its start, as `scrollToShowField`.
 */
export function scrollToShowFrame({
  frameY,
  frameHeight,
  keepEnd = false,
  ...field
}: FrameInView): number | null {
  const { scrollY, viewport, inset, margin, covered = 0 } = field;
  const room = viewport - inset - covered;
  if (frameHeight + margin <= room) {
    return scrollToShowField({ ...field, fieldY: frameY, fieldHeight: frameHeight });
  }
  if (!keepEnd || field.fieldHeight + margin > room) {
    return scrollToShowField(field);
  }
  const visibleTop = scrollY + covered;
  const visibleBottom = scrollY + viewport - inset;
  const frameEnd = frameY + frameHeight + margin;
  const fieldEnd = field.fieldY + field.fieldHeight + margin;
  if (field.fieldY >= visibleTop && fieldEnd <= visibleBottom && frameEnd <= visibleBottom) {
    return null;
  }
  // The frame's end just above the keyboard, unless that takes the field's top out of view.
  const endAbove = frameEnd - (viewport - inset);
  const fieldAtTop = field.fieldY - margin - covered;
  const to = Math.max(0, Math.min(endAbove, fieldAtTop));
  // Already as far as the field's top allows: nothing to scroll.
  return Math.abs(to - scrollY) < 1 ? null : to;
}

/**
 * Scrolls the field being typed in above the keyboard, given by a form's `Screen` (a no-op
 * anywhere else). Each text control calls it when it gains focus, because moving between fields
 * with the keyboard already open sends no keyboard event, and Android's scroll view counts the
 * part behind the keyboard as visible. Given the field's frame (its `FormField`: label, control,
 * hint and error line), the whole frame is brought above the keyboard while it fits, and again
 * whenever it grows while the field has focus (a held limit line appearing as you type, S22 device
 * check at 200% text); without one, the focused text input alone. See `scrollToShowFrame`.
 */
export const ScrollFieldIntoView = createContext<
  (frame?: ViewInstance | null, options?: { keepEnd?: boolean }) => void
>(() => {});

/** The view around a field and its lines, for the control inside it to bring above the keyboard. */
export interface FieldFrameValue {
  view: RefObject<ViewInstance | null>;
  /**
   * The frame's end matters most: when the frame is taller than the room above the keyboard, its
   * end (a form's buttons) comes up rather than the field alone. A `FormField`'s own frame leaves it
   * off; a form that wraps its last field and its buttons (Send feedback) sets it.
   */
  keepEnd?: boolean;
}

/** The view around a field and its lines (`FormField`). None outside a `FormField`. */
export const FieldFrame = createContext<FieldFrameValue | null>(null);

/** The form's way to bring the focused field, with its `FormField` lines, above the keyboard. */
export function useScrollFieldIntoView(): () => void {
  const show = useContext(ScrollFieldIntoView);
  const frame = useContext(FieldFrame);
  return useCallback(
    () => show(frame?.view.current ?? null, { keepEnd: frame?.keepEnd ?? false }),
    [show, frame],
  );
}
