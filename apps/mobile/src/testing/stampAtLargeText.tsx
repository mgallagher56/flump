import { render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";

/**
 * A heading's stamp grows with the text while there is room, and keeps its 40 points from 150% text,
 * so the words have the width (device check, 23 Dec 2026: "Balanc / e history" beside a stamp twice
 * its size at iPhone's largest text).
 */
export async function expectStampLeavesRoom(ui: ReactElement, testID: string): Promise<void> {
  const at = (textScale: number) => (
    <ThemeProvider scheme="light" textScale={textScale}>
      {ui}
    </ThemeProvider>
  );
  const tile = () => screen.getByTestId(testID, { includeHiddenElements: true });
  const view = await render(at(1.25));
  expect(tile()).toHaveStyle({ width: 50 });
  await view.rerender(at(1.5));
  expect(tile()).toHaveStyle({ width: 40 });
  await view.rerender(at(3.12));
  expect(tile()).toHaveStyle({ width: 40 });
}
