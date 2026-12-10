/**
 * The keyboard props for a figure field, spread on its `TextInput` in place of `keyboardType` and
 * `onSubmitEditing`.
 *
 * On iOS a figure field's keyboard key only closes the keyboard; the form's Save or Update button
 * does the saving, so a person can still Cancel. React Native 0.88 sends `onSubmitEditing` from
 * both the return key and the toolbar's Done (each calls `textInputShouldSubmitOnReturn`), and has
 * no submit behaviour that closes the keyboard without submitting ("submit", "blurAndSubmit" and
 * "newline" are all there is). So the field gets "blurAndSubmit", which closes the keyboard on
 * either key, and its `onSubmitEditing` is left off, so the submit reaches nothing.
 *
 * iOS's number and decimal pads have no return key at all, so those also get React Native's own
 * toolbar above the pad, with one Done button. Each input gets its own toolbar (a shared
 * `InputAccessoryView` attaches to one input only under the new architecture). The signed fields'
 * numbers and punctuation keyboard has a return key, so it gets no toolbar.
 *
 * Android is unchanged: its pads have a key that closes the keyboard and submits, and every other
 * keyboard on either platform keeps its return key and `onSubmitEditing`.
 */
import { Platform } from "react-native";
import type { TextInputProps } from "react-native";
import { KEYBOARD } from "../copy/keyboard";

type KeyboardType = TextInputProps["keyboardType"];

/** iOS's pads with no return key, which get the toolbar's Done. */
const PADS_WITHOUT_RETURN: ReadonlySet<KeyboardType> = new Set([
  "number-pad",
  "decimal-pad",
  "numeric",
]);

/** iOS keyboards that type a figure: the pads, and the signed fields' keyboard with a minus key. */
const FIGURE_KEYBOARDS: ReadonlySet<KeyboardType> = new Set([
  ...PADS_WITHOUT_RETURN,
  "numbers-and-punctuation",
]);

export type NumericKeyboardProps = Pick<
  TextInputProps,
  "keyboardType" | "onSubmitEditing" | "submitBehavior" | "inputAccessoryViewButtonLabel"
>;

export function numericKeyboardProps(
  keyboardType: KeyboardType,
  onSubmitEditing?: () => void,
): NumericKeyboardProps {
  if (Platform.OS === "ios" && PADS_WITHOUT_RETURN.has(keyboardType)) {
    return {
      keyboardType,
      submitBehavior: "blurAndSubmit",
      inputAccessoryViewButtonLabel: KEYBOARD.done,
    };
  }
  if (Platform.OS === "ios" && FIGURE_KEYBOARDS.has(keyboardType)) {
    return { keyboardType, submitBehavior: "blurAndSubmit" };
  }
  return onSubmitEditing ? { keyboardType, onSubmitEditing } : { keyboardType };
}
