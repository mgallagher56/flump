import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, StatusBar } from "react-native";
import { DISCARD } from "../../copy/forms";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SCREEN_READER_SETTLE_MS } from "../../navigation/useFocusAfterDraw";
import { callProp } from "../../testing/hostTree";
import { onPlatform } from "../../testing/platformOs";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { SheetModal } from "../SheetModal/SheetModal";
import { Switch } from "../Switch/Switch";
import { BottomSheet } from "./BottomSheet";
import { bottomSheetStates } from "./BottomSheet.states";
import { SheetScrollContext } from "./sheetScroll";
import type { SheetScroll } from "./sheetScroll";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const draw = (onClose: () => void) =>
  render(
    <ThemeProvider scheme="light">
      <BottomSheet {...bottomSheetStates.short} onClose={onClose}>
        <Switch label="Count it" value={false} onValueChange={jest.fn()} testID="switch" />
      </BottomSheet>
    </ThemeProvider>,
  );

/** The sheet at one of its steps. */
/** Gives the sheet's list a room of 400, and 500 to show in it. */
const measure = async () => {
  const list = screen.getByTestId(`${bottomSheetStates.short.testID}-list`);
  await fireEvent(list, "layout", { nativeEvent: { layout: { height: 400 } } });
  await fireEvent(list, "contentSizeChange", 340, 500);
};

const sheet = (step: string) => (
  <ThemeProvider scheme="light">
    <BottomSheet {...bottomSheetStates.short} step={step} />
  </ThemeProvider>
);

const page = () => screen.getByTestId("bottom-sheet-page", { includeHiddenElements: true });

const widest = (name: string) =>
  viewStyle(screen.getByRole("button", { name }).props.style).maxWidth;

describe("BottomSheet", () => {
  it("has its title as a heading, and closes from Done or a tap outside", async () => {
    const onClose = jest.fn();
    await draw(onClose);
    expect(screen.getByRole("header", { name: "What counts in your net worth" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await fireEvent.press(
      screen.getByTestId("bottom-sheet-scrim", { includeHiddenElements: true }),
    );
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("takes its own buttons in place of Done", async () => {
    await render(
      <ThemeProvider scheme="light">
        <BottomSheet
          {...bottomSheetStates.short}
          foot={<Button label="Save" testID="save" onPress={jest.fn()} />}
        />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  });

  it("its buttons fill it on an iPad, while a full sheet's stop short as a page's do", async () => {
    const window = { width: 1080, height: 810, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await render(
      <ThemeProvider scheme="light">
        <BottomSheet visible title="Choose" onClose={jest.fn()} testID="sheet">
          <SheetModal visible onRequestClose={jest.fn()}>
            <Button label="Save" />
          </SheetModal>
        </BottomSheet>
      </ThemeProvider>,
    );
    expect(widest("Done")).toBeUndefined();
    expect(widest("Save")).toBe(360);
    dimensions.mockRestore();
  });

  it("something dragged inside it scrolls the list, only as far as it goes, and holds it still", async () => {
    let scroll: SheetScroll | null = null;
    await render(
      <ThemeProvider scheme="light">
        <BottomSheet {...bottomSheetStates.short}>
          <SheetScrollContext.Consumer>
            {(value) => {
              scroll = value;
              return null;
            }}
          </SheetScrollContext.Consumer>
        </BottomSheet>
      </ThemeProvider>,
    );
    await measure();
    const drag = scroll as SheetScroll | null;
    await act(() => drag?.by(60));
    expect(drag?.at()).toBe(60);
    // 500 tall in a room of 400: 100 is as far as it goes.
    await act(() => drag?.by(60));
    expect(drag?.at()).toBe(100);
    await act(() => drag?.by(-300));
    expect(drag?.at()).toBe(0);
    await act(() => drag?.hold(true));
    expect(screen.getByTestId(`${bottomSheetStates.short.testID}-list`)).toHaveProp(
      "scrollEnabled",
      false,
    );
  });

  it("reads its heading again when it moves on to a next step, and not on any other change", async () => {
    await render(sheet("add"));
    jest.mocked(focusScreenReader).mockClear();
    await screen.rerender(sheet("add"));
    expect(focusScreenReader).not.toHaveBeenCalled();
    jest.useFakeTimers();
    await screen.rerender(sheet("edit"));
    // iOS finds nothing to focus until the new step is on the screen.
    expect(focusScreenReader).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(SCREEN_READER_SETTLE_MS));
    jest.useRealTimers();
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
  });

  it("a next step's list starts at its top, however far the last one was scrolled", async () => {
    let scroll: SheetScroll | null = null;
    const at = (step: string) => (
      <ThemeProvider scheme="light">
        <BottomSheet {...bottomSheetStates.short} step={step}>
          <SheetScrollContext.Consumer>
            {(value) => {
              scroll = value;
              return null;
            }}
          </SheetScrollContext.Consumer>
        </BottomSheet>
      </ThemeProvider>
    );
    await render(at("list"));
    await measure();
    const drag = scroll as SheetScroll | null;
    await act(() => drag?.by(100));
    expect(drag?.at()).toBe(100);
    await screen.rerender(at("choices"));
    await screen.rerender(at("list"));
    await measure();
    expect(drag?.at()).toBe(0);
    await act(() => drag?.by(60));
    expect(drag?.at()).toBe(60);
  });

  it("a form in it asks before a change is lost, and stays up for a tap outside", async () => {
    await onPlatform("android", async () => {
      const onClose = jest.fn();
      await render(
        <ThemeProvider scheme="light">
          <BottomSheet {...bottomSheetStates.short} isForm onClose={onClose}>
            <Switch label="Count it" value={false} onValueChange={jest.fn()} testID="switch" />
          </BottomSheet>
        </ThemeProvider>,
      );
      await fireEvent.press(
        screen.getByTestId("bottom-sheet-scrim", { includeHiddenElements: true }),
      );
      await act(async () => fireEvent.press(screen.getByTestId("switch")));
      await act(() => callProp(screen.getByTestId("bottom-sheet"), "onRequestClose"));
      expect(onClose).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: DISCARD.confirm }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("Back closes it with no question after a change, as each change has saved", async () => {
    await onPlatform("android", async () => {
      const onClose = jest.fn();
      await draw(onClose);
      await act(async () => fireEvent.press(screen.getByTestId("switch")));
      await act(() => callProp(screen.getByTestId("bottom-sheet"), "onRequestClose"));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("a tall sheet stops 48 points below the status bar, leaving room to tap outside it", async () => {
    await onPlatform("ios", async () => {
      await draw(jest.fn());
      expect(page().props.edges).toMatchObject({ top: "additive" });
      expect(viewStyle(page().props.style).paddingTop).toBe(48);
    });
    const { currentHeight } = StatusBar;
    StatusBar.currentHeight = 52;
    await onPlatform("android", async () => {
      await draw(jest.fn());
      expect(page().props.edges).toMatchObject({ top: "off" });
      expect(viewStyle(page().props.style).paddingTop).toBe(100);
    });
    StatusBar.currentHeight = currentHeight;
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<BottomSheet {...bottomSheetStates.short} />);
  });
});
