/**
 * Two taps that land before the screen re-renders, so before a button shows it is busy: two clicks
 * on the button's native view inside one act, as a screen reader's double tap presses it (the
 * pattern of `CheckIn.test.tsx`). Two `fireEvent.press` calls would each open an act of their own,
 * and awaiting the first re-renders the button as disabled, so only an in-flight guard is tested
 * this way.
 */
import { act } from "@testing-library/react-native";
import type { HasProps } from "./hostTree";

/** The press event a native view's click handler reads. */
interface Tap {
  nativeEvent: Record<string, never>;
  target: number;
  currentTarget: number;
  stopPropagation(): void;
}

type Click = (event: Tap) => void;

const isClick = (value: unknown): value is Click => typeof value === "function";

export async function doubleTap(node: HasProps): Promise<void> {
  const click: unknown = node.props.onClick;
  if (!isClick(click)) {
    throw new Error("The node has no native click handler");
  }
  const tap: Tap = {
    nativeEvent: {},
    target: 1,
    currentTarget: 1,
    stopPropagation: () => undefined,
  };
  await act(async () => {
    click(tap);
    click(tap);
  });
}
