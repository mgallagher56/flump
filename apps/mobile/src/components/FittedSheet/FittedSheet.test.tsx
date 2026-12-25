import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { callProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { FittedSheet } from "./FittedSheet";
import type { FittedSheetProps } from "./FittedSheet";
import { fittedSheetStates } from "./FittedSheet.states";
import { useShapeAtOpening } from "./useShapeAtOpening";

const HIDDEN = { includeHiddenElements: true } as const;

const windowOf = (width: number, height: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height, scale: 2, fontScale: 1 });

const ui = (props: Partial<FittedSheetProps> = {}) => (
  <ThemeProvider scheme="light">
    <FittedSheet {...fittedSheetStates.short} {...props} />
  </ThemeProvider>
);

const sheet = () => screen.getByTestId("fitted-sheet", HIDDEN);
const card = () => screen.queryByTestId("fitted-page-card", HIDDEN);

describe("FittedSheet", () => {
  afterEach(() => jest.restoreAllMocks());

  it("on a tablet is a centred card as tall as its words, not the platform's full-height sheet", async () => {
    windowOf(1080, 810);
    await render(ui());
    expect(sheet().props.transparent).toBe(true);
    expect(sheet().props.presentationStyle).toBeUndefined();
    const look = viewStyle(screen.getByTestId("fitted-page", HIDDEN).props.style);
    expect(look).toMatchObject({ flexShrink: 1, maxWidth: 480 });
    expect(look.flex).toBeUndefined();
    expect(look.flexGrow).toBeUndefined();
    expect(look.height).toBeUndefined();
    expect(viewStyle(card()?.props.style)).toMatchObject({
      alignItems: "center",
      justifyContent: "center",
    });
    expect(screen.getByTestId("fitted-page-header")).toBeOnTheScreen();
    expect(screen.getByText("One short point.")).toBeOnTheScreen();
  });

  it.each([
    [599, "pageSheet"],
    [600, undefined],
  ])("a window %i wide opens it as %s", async (width, presentationStyle) => {
    windowOf(width, 900);
    await render(ui());
    expect(sheet().props.presentationStyle).toBe(presentationStyle);
    expect(card() === null).toBe(presentationStyle === "pageSheet");
    expect(screen.getByTestId("fitted-page")).toBeOnTheScreen();
    expect(screen.getByTestId("fitted-page-header")).toBeOnTheScreen();
  });

  it("closes from a tap outside the card, from Back and from VoiceOver's escape", async () => {
    windowOf(1080, 810);
    const onRequestClose = jest.fn();
    await render(ui({ onRequestClose }));
    await fireEvent.press(screen.getByTestId("fitted-page-scrim", HIDDEN));
    expect(onRequestClose).toHaveBeenCalledTimes(1);
    await act(() => callProp(sheet(), "onRequestClose"));
    expect(onRequestClose).toHaveBeenCalledTimes(2);
    await act(() => callProp(screen.getByTestId("fitted-page"), "onAccessibilityEscape"));
    expect(onRequestClose).toHaveBeenCalledTimes(3);
  });

  it("keeps the way it opened while it is up, and takes the new width at the next opening", async () => {
    const dimensions = windowOf(1080, 810);
    const view = await render(ui());
    dimensions.mockReturnValue({ width: 390, height: 810, scale: 2, fontScale: 1 });
    await act(async () => {
      Dimensions.set({ window: { width: 390, height: 810, scale: 2, fontScale: 1 } });
    });
    await view.rerender(ui({ children: null }));
    expect(card()).not.toBeNull();
    await view.rerender(ui({ visible: false }));
    await view.rerender(ui());
    expect(card()).toBeNull();
  });

  it("keeps its shape while it closes in a window resized under it", async () => {
    const seen: Array<boolean> = [];
    const { rerender } = await renderHook(
      ({ visible, roomy }: { visible: boolean; roomy: boolean }) => {
        seen.push(useShapeAtOpening(visible, roomy));
      },
      { initialProps: { visible: true, roomy: true } },
    );
    await rerender({ visible: true, roomy: false });
    await rerender({ visible: false, roomy: false });
    expect(new Set(seen)).toEqual(new Set([true]));
    seen.length = 0;
    await rerender({ visible: true, roomy: false });
    expect(new Set(seen)).toEqual(new Set([false]));
  });

  it.each([390, 1080])("holds at 200%% text in a window %i wide", async (width) => {
    windowOf(width, 810);
    await expectHoldsAtDoubleText(<FittedSheet {...fittedSheetStates.short} />);
  });
});
