import { SECTION_INTRO_CLOSE, SECTION_INTRO_COPY } from "@flump/copy/intro";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { callProp, propHandler } from "../../testing/hostTree";
import { onPlatform } from "../../testing/platformOs";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { closeOpenSheets } from "../SheetModal/openSheets";
import { SectionIntro } from "./SectionIntro";
import type { SectionIntroProps } from "./SectionIntro";
import { sectionIntroStates } from "./SectionIntro.states";

const ui = (next: SectionIntroProps) => (
  <ThemeProvider scheme="light">
    <SectionIntro {...next} />
  </ThemeProvider>
);

async function draw(props: SectionIntroProps) {
  const view = await render(ui(props));
  return {
    user: userEvent.setup(),
    rerender: (next: SectionIntroProps) => view.rerender(ui(next)),
  };
}

const HIDDEN = { includeHiddenElements: true } as const;
const sheet = () => screen.getByTestId("section-intro-sheet", HIDDEN);
const noSheet = () => screen.queryByTestId("section-intro-sheet", HIDDEN);

describe("SectionIntro", () => {
  it("shows the section's intro while its switch is on and it is unseen", async () => {
    await draw(sectionIntroStates.tax);
    expect(sheet().props.visible).toBe(true);
    expect(screen.getByRole("header", { name: SECTION_INTRO_COPY.tax.title })).toBeOnTheScreen();
    expect(screen.getByText(SECTION_INTRO_COPY.tax.points[1])).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: SECTION_INTRO_CLOSE })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: SECTION_INTRO_COPY.tax.action })).toBeOnTheScreen();
  });

  it("shows nothing once seen, or while the switch is off", async () => {
    await draw(sectionIntroStates.seen);
    expect(noSheet()).toBeNull();
    await draw({ ...sectionIntroStates.tax, enabledPages: ["budget"] });
    expect(noSheet()).toBeNull();
    // Nothing stored is the default set, which holds no opt-in switch.
    await draw({ ...sectionIntroStates.tax, enabledPages: [] });
    expect(noSheet()).toBeNull();
  });

  it("Close saves the intro as seen, keeping what was seen before, and closes", async () => {
    const onSeen = jest.fn();
    const onAction = jest.fn();
    const { user } = await draw({ ...sectionIntroStates.tax, onSeen, onAction });
    await user.press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
    expect(onSeen).toHaveBeenCalledWith(["tour", "tax"]);
    expect(noSheet()).toBeNull();
    expect(onAction).not.toHaveBeenCalled();
  });

  it("the phone's back or swipe down saves it as seen too", async () => {
    const onSeen = jest.fn();
    await draw({ ...sectionIntroStates.tax, onSeen });
    await act(() => callProp(sheet(), "onRequestClose"));
    expect(onSeen).toHaveBeenCalledWith(["tour", "tax"]);
  });

  it("a link to another page closes it unsaved, and no second intro takes its place", async () => {
    await onPlatform("android", async () => {
      const onSeen = jest.fn();
      await draw({ ...sectionIntroStates.mortgageThenLandlord, onSeen });
      let closing: Promise<boolean> | undefined;
      await act(async () => {
        closing = closeOpenSheets();
      });
      expect(noSheet()).toBeNull();
      expect(onSeen).not.toHaveBeenCalled();
      expect(await closing).toBe(true);
    });
  });

  it("on iOS the action saves it as seen and runs once the sheet has finished closing", async () => {
    await onPlatform("ios", async () => {
      const onSeen = jest.fn();
      const onAction = jest.fn();
      const { user } = await draw({ ...sectionIntroStates.tax, onSeen, onAction });
      // The callback iOS calls once the sheet has finished closing.
      const finishedClosing = propHandler(sheet(), "onDismiss");
      await user.press(screen.getByRole("button", { name: SECTION_INTRO_COPY.tax.action }));
      expect(onSeen).toHaveBeenCalledWith(["tour", "tax"]);
      expect(noSheet()).toBeNull();
      expect(onAction).not.toHaveBeenCalled();
      await act(() => finishedClosing());
      await act(() => finishedClosing());
      expect(onAction.mock.calls).toEqual([["tax"]]);
    });
  });

  it("on Android the action runs as soon as the sheet is hidden", async () => {
    await onPlatform("android", async () => {
      const onAction = jest.fn();
      await draw({ ...sectionIntroStates.tax, onAction });
      // Android presses go through fireEvent: Jest has no ripple view to press.
      await fireEvent.press(screen.getByRole("button", { name: SECTION_INTRO_COPY.tax.action }));
      expect(onAction.mock.calls).toEqual([["tax"]]);
    });
  });

  it("on Mortgage shows the landlord intro once the mortgage one is closed", async () => {
    const onSeen = jest.fn();
    const { user } = await draw({ ...sectionIntroStates.mortgageThenLandlord, onSeen });
    expect(
      screen.getByRole("header", { name: SECTION_INTRO_COPY.mortgage.title }),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
    expect(
      screen.getByRole("header", { name: SECTION_INTRO_COPY.landlord.title }),
    ).toBeOnTheScreen();
    expect(sheet().props.visible).toBe(true);
    await user.press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
    expect(onSeen.mock.calls).toEqual([[["tour", "mortgage"]], [["tour", "mortgage", "landlord"]]]);
    expect(noSheet()).toBeNull();
  });

  it("after an action the next intro waits for the next visit", async () => {
    await onPlatform("android", async () => {
      const onAction = jest.fn();
      await draw({ ...sectionIntroStates.mortgageThenLandlord, onAction });
      await fireEvent.press(
        screen.getByRole("button", { name: SECTION_INTRO_COPY.mortgage.action }),
      );
      expect(noSheet()).toBeNull();
      expect(onAction.mock.calls).toEqual([["mortgage"]]);
    });
  });

  it.each(
    Object.entries({
      tax: sectionIntroStates.tax,
      mortgageThenLandlord: sectionIntroStates.mortgageThenLandlord,
    }),
  )("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<SectionIntro {...props} />);
  });
});
