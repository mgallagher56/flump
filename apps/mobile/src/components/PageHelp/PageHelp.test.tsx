import {
  PAGE_HELP_BUTTON,
  PAGE_HELP_COPY,
  PAGE_HELP_NOTE,
  SECTION_INTRO_CLOSE,
  SECTION_SWITCH_COPY,
  TOUR_AREA_COPY,
} from "@flump/api-contract";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { callProp, stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PageHelp } from "./PageHelp";
import type { PageHelpProps } from "./PageHelp";
import { pageHelpStates } from "./PageHelp.states";

const HIDDEN = { includeHiddenElements: true } as const;

async function openHelp(props: PageHelpProps) {
  await render(
    <ThemeProvider scheme="light">
      <PageHelp {...props} />
    </ThemeProvider>,
  );
  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: PAGE_HELP_BUTTON }));
  return user;
}

describe("PageHelp", () => {
  it("is one button named How this page works, with its sheet closed", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PageHelp {...pageHelpStates.budget} />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("button").map((b) => stringProp(b, "accessibilityLabel"))).toEqual([
      PAGE_HELP_BUTTON,
    ]);
    expect(screen.queryByTestId("page-help-sheet", HIDDEN)).toBeNull();
  });

  it("opens the page's help: its example with the note, its area, heading, points and note", async () => {
    await openHelp(pageHelpStates.budget);
    expect(screen.getByTestId("page-help-budget")).toBeOnTheScreen();
    expect(screen.getByText(TOUR_AREA_COPY.budget.tip)).toBeOnTheScreen();
    expect(screen.getByText(TOUR_AREA_COPY.budget.area)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: PAGE_HELP_COPY.budget.heading })).toBeOnTheScreen();
    for (const point of PAGE_HELP_COPY.budget.points) {
      expect(screen.getByText(point)).toBeOnTheScreen();
    }
    expect(screen.getByText(PAGE_HELP_NOTE)).toBeOnTheScreen();
  });

  it("names a section page's section beside its stamp, and Home's has no name", async () => {
    await openHelp(pageHelpStates.tax);
    expect(screen.getByText(SECTION_SWITCH_COPY.tax.label)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: PAGE_HELP_COPY.tax.heading })).toBeOnTheScreen();
    await openHelp(pageHelpStates.home);
    expect(screen.getByRole("header", { name: PAGE_HELP_COPY.home.heading })).toBeOnTheScreen();
    expect(screen.queryByText(TOUR_AREA_COPY.accounts.area)).toBeNull();
  });

  it("Close and the phone's back both close it, and it opens again", async () => {
    const user = await openHelp(pageHelpStates.budget);
    await user.press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
    expect(screen.queryByTestId("page-help-sheet", HIDDEN)).toBeNull();
    await user.press(screen.getByRole("button", { name: PAGE_HELP_BUTTON }));
    const sheet = screen.getByTestId("page-help-sheet", HIDDEN);
    await act(() => callProp(sheet, "onRequestClose"));
    expect(screen.queryByTestId("page-help-sheet", HIDDEN)).toBeNull();
  });

  it.each(Object.entries(pageHelpStates))("%s's sheet holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<PageHelp {...props} />, {
      ready: async () => {
        await userEvent.setup().press(screen.getByRole("button", { name: PAGE_HELP_BUTTON }));
      },
    });
  });
});
