import { act, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { AccessibilityInfo, Animated } from "react-native";
import { MotionProvider } from "../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { isStyle, viewStyle } from "./styles";

const HIDDEN = { includeHiddenElements: true } as const;

/** The phone's Reduce Motion setting, as the motion hooks read it. */
export const phoneReducesMotion = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(on);

const inTheApp = (inner: ReactElement | null) => (
  <ThemeProvider scheme="light">
    <MotionProvider>{inner}</MotionProvider>
  </ThemeProvider>
);

/**
 * Draws `children` once the app's motion provider knows the phone's setting, as in the app, where
 * the provider is mounted long before any page. Returns a way to draw again with new props.
 */
export async function renderInMotion(children: ReactElement | null) {
  const view = await render(inTheApp(null));
  await act(async () => {});
  await view.rerender(inTheApp(children));
  return { redraw: (next: ReactElement | null) => view.rerender(inTheApp(next)) };
}

/**
 * Runs every timing on the JS driver, whose steps Jest's fake clock can play: Jest has no native
 * driver, so a native timing would never move. Returns the spy, for a test file that
 * restores it alone.
 */
export function animateOnJsDriver() {
  const { timing } = Animated;
  return jest
    .spyOn(Animated, "timing")
    .mockImplementation((value, config) => timing(value, { ...config, useNativeDriver: false }));
}

/** An animated element's style as it is drawn now. */
export function styleNow(testID: string) {
  const style: unknown = screen.getByTestId(testID, HIDDEN).props.style;
  return viewStyle(isStyle(style) ? style : undefined);
}

/** One part of an animated element's transform as it is drawn now, such as `translateX`. */
export function transformNow(testID: string, part: "translateX" | "translateY" | "scaleX"): number {
  const { transform } = styleNow(testID);
  const steps: ReadonlyArray<object> = Array.isArray(transform) ? transform : [];
  const found = steps.flatMap((s) => Object.entries(s)).find(([name]) => name === part);
  if (!found) {
    throw new Error(`${testID} has no ${part}.`);
  }
  return Number(found[1]);
}
