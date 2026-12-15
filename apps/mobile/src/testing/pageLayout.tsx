/**
 * Tests only: a component drawn in a page of some width (tablet plan, piece 3), as `Screen` lays it
 * out, without drawing a whole screen.
 */
import { screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { NARROW_PAGE_LAYOUT, pageLayoutFor, PageLayoutContext } from "../theme/pageColumn";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { viewStyle } from "./styles";

/** `children` on a wide page this wide (40 either side), or on a phone (null). One tree either way. */
export function AtPageWidth({ width, children }: { width: number | null; children: ReactNode }) {
  return (
    <ThemeProvider scheme="light">
      <PageLayoutContext.Provider
        value={width === null ? NARROW_PAGE_LAYOUT : pageLayoutFor("wide", width, 40)}
      >
        {children}
      </PageLayoutContext.Provider>
    </ThemeProvider>
  );
}

/** A style prop as a host element holds it: an object, an array of them, or nothing. */
const isStyle = (value: unknown): value is StyleProp<ViewStyle> =>
  value === null || value === undefined || typeof value === "object";

/** The flattened style of the view with this test id. */
export function styleOf(testID: string): ViewStyle {
  const style: unknown = screen.getByTestId(testID).props.style;
  if (!isStyle(style)) {
    throw new Error(`expected a style on ${testID}`);
  }
  return viewStyle(style);
}
