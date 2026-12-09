/**
 * The 200% text check for a whole screen that reads its data: the screen is rendered once so every
 * read answers into one cache, then `expectHoldsAtDoubleText` renders it from that cache at the
 * normal and doubled text sizes, so the state checked is the loaded one (a nested ThemeProvider
 * from `withApi` would override the text scale, so the data door is wrapped here directly).
 */
import { act, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Dimensions } from "react-native";
import { ApiProvider } from "../data/ApiProvider";
import { testQueryClient } from "../data/fakeApi";
import type { fakeApi } from "../data/fakeApi";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { expectHoldsAtDoubleText } from "./textScale";

export interface ScreenTextScaleOptions {
  /** A 320 point wide phone, the narrowest supported. */
  readonly narrow?: boolean;
  /** A test id to wait for after the reads have answered: what the check is about. */
  readonly readyTestID?: string;
}

export async function expectScreenHoldsAtDoubleText(
  api: ReturnType<typeof fakeApi>,
  element: ReactElement,
  { narrow = false, readyTestID }: ScreenTextScaleOptions = {},
): Promise<void> {
  if (narrow) {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
  }
  const queryClient = testQueryClient();
  const ui = (
    <ApiProvider client={api.client} queryClient={queryClient}>
      {element}
    </ApiProvider>
  );
  await render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);
  await act(async () => jest.advanceTimersByTimeAsync(0));
  if (readyTestID) {
    await screen.findByTestId(readyTestID);
  }
  await screen.unmount();
  await expectHoldsAtDoubleText(ui);
}
