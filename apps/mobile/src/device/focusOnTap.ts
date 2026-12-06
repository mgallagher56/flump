/**
 * A tap anywhere in a number field's box, its unit or sign included, types in the field (S22
 * device check: tapping "years" did nothing). The text input claims taps on itself first; a drag
 * still scrolls. After Android's Back closes the keyboard the field keeps its focus, and focusing
 * a focused field opens nothing, so a tap then blurs and focuses it again to bring the keyboard
 * back (S22 device re-check). That blur is not the end of typing: the field skips its tidy-up for
 * it (`reopening`), so "3" on its way to "30" is not held at a minimum.
 */
import { useRef } from "react";
import type { RefObject } from "react";
import { Keyboard } from "react-native";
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
