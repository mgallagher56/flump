import { act } from "@testing-library/react-native";
import type { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { TextStyle } from "react-native";
import { callProp } from "./hostTree";

type Instance = ReturnType<typeof screen.getByText>;

const sizeOf = (get: () => Instance) =>
  (StyleSheet.flatten(get().props.style) as TextStyle).fontSize as number;

/**
 * A `wholeWords` text (Text): no line limit, and a laid-out break inside a word steps it smaller,
 * never below `floor` of its size. `get` re-reads the node after each layout.
 */
export async function expectWholeWords(get: () => Instance, floor: number): Promise<void> {
  expect(get().props.numberOfLines).toBeUndefined();
  const full = sizeOf(get);
  const breakInside = () =>
    act(() => {
      callProp(get(), "onTextLayout", { nativeEvent: { lines: [{ text: "ab" }, { text: "cd" }] } });
    });
  await breakInside();
  expect(sizeOf(get)).toBeLessThan(full);
  for (let i = 0; i < 30; i += 1) {
    await breakInside();
  }
  expect(sizeOf(get)).toBeCloseTo(full * floor, 6);
}
