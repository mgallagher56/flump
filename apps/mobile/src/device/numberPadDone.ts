/**
 * iOS's number and decimal pads have no return key, so without help a figure field's keyboard
 * closes only when the page is dragged. React Native draws its own toolbar above those pads, with
 * one right-hand button that closes the keyboard, when the input is given that button's label. Each
 * input gets its own toolbar (a shared `InputAccessoryView` attaches to one input only under the
 * new architecture). Android's pads have a key that closes the keyboard, so it gets nothing; other
 * iOS keyboards keep their return key, and React Native ignores the label on them.
 */
import { Platform } from "react-native";
import type { TextInputProps } from "react-native";

/** The toolbar button's words. */
const NUMBER_PAD_DONE = "Done";

const NUMBER_PADS: ReadonlySet<TextInputProps["keyboardType"]> = new Set([
  "number-pad",
  "decimal-pad",
  "numeric",
]);

/** Spread on a `TextInput`: the Done button's label on iOS when the keyboard is a number pad. */
export function numberPadDone(
  keyboardType: TextInputProps["keyboardType"],
): Pick<TextInputProps, "inputAccessoryViewButtonLabel"> {
  return Platform.OS === "ios" && NUMBER_PADS.has(keyboardType)
    ? { inputAccessoryViewButtonLabel: NUMBER_PAD_DONE }
    : {};
}
