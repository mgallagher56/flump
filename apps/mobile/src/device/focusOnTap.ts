/**
 * A tap anywhere in a number field's box, its unit or sign included, types in the field (S22
 * device check: tapping "years" did nothing). The text input claims taps on itself first; a drag
 * still scrolls. A field can hold focus with no keyboard open, and focusing a focused field opens
 * nothing, so a tap then blurs and focuses it again to bring the keyboard
 * back (S22 device re-check). That blur is not the end of typing: the field skips its tidy-up for
 * it (`reopening`), so "3" on its way to "30" is not held at a minimum.
 */
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { AppState, codegenNativeCommands, Keyboard, Platform } from "react-native";
import type { TextInputInstance } from "react-native";

export interface FocusOnTap {
  /** Spread on the box around the text input. */
  responder: {
    onStartShouldSetResponder: () => boolean;
    onResponderRelease: () => void;
  };
  /** Whether a blur is the tap's own on the way to reopening the keyboard: skip the tidy-up. */
  reopening: () => boolean;
  /** Call from the text input's `onFocus`: the reopen is done. */
  focused: () => void;
}

export function useFocusOnTap(
  input: RefObject<TextInputInstance | null>,
  editable: boolean,
): FocusOnTap {
  const reopen = useRef(false);
  return {
    responder: {
      onStartShouldSetResponder: () => editable,
      onResponderRelease: () => {
        const field = input.current;
        if (!editable || !field) {
          return;
        }
        if (field.isFocused() && !Keyboard.isVisible()) {
          reopen.current = true;
          field.blur();
        }
        field.focus();
      },
    },
    reopening: () => reopen.current,
    focused: () => {
      reopen.current = false;
    },
  };
}

/**
 * Ends typing when Android's keyboard is put away. Back closes it but leaves the field focused, so
 * the tidy-up a field does when focus leaves never ran: 99 weeks stayed on screen while the estimate
 * used the 52 it was held to. Moving between fields keeps the keyboard open, so it does not count.
 * Leaving the app also closes it, and ends the typing too.
 * iOS takes the focus away with the keyboard itself.
 */
export function useBlurWhenKeyboardCloses(
  input: RefObject<TextInputInstance | null>,
  focused: boolean,
) {
  useEffect(() => {
    if (Platform.OS !== "android" || !focused) {
      return;
    }
    const closed = Keyboard.addListener("keyboardDidHide", () => input.current?.blur());
    return () => closed.remove();
  }, [input, focused]);
}

const focusEvenIfFocused = codegenNativeCommands<{ focus: (input: TextInputInstance) => void }>({
  supportedCommands: ["focus"],
}).focus;

export function useKeyboardWhen(input: RefObject<TextInputInstance | null>, wanted: boolean) {
  const [wantedAtFirst] = useState(wanted);
  const wasWanted = useRef(wanted);
  useEffect(() => {
    if (wanted && !wasWanted.current) {
      input.current?.focus();
    }
    wasWanted.current = wanted;
  }, [input, wanted]);
  useEffect(() => {
    if (Platform.OS !== "android" || !wanted) {
      return;
    }
    const windowInFront = AppState.addEventListener("focus", () => {
      if (input.current && !Keyboard.isVisible()) {
        focusEvenIfFocused(input.current);
      }
    });
    return () => windowInFront.remove();
  }, [input, wanted]);
  return { autoFocus: wantedAtFirst };
}
