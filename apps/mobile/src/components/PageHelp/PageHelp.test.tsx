import type { FeatureKey } from "@flump/api-contract";
import {
  PAGE_HELP_BUTTON,
  PAGE_HELP_COPY,
  SECTION_INTRO_CLOSE,
  SECTION_SWITCH_COPY,
  TOUR_AREA_COPY,
} from "@flump/copy/intro";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Dimensions } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fakeApi, testQueryClient } from "../../data/fakeApi";
import { PageHelpAskContext } from "../../navigation/pageHelpAsk";
import { callProp, stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { renderAppAskSection } from "../AskSection/AskSection";
import { PageHelp } from "./PageHelp";
import type { PageHelpProps } from "./PageHelp";
import { pageHelpStates } from "./PageHelp.states";

const HIDDEN = { includeHiddenElements: true } as const;

const STATUS = { enabled: true, optedIn: true, used: 0, limit: 3, resetsOn: "2027-01-01" };

/**
 * Signed in: the app's data door on a fake `/v1` with these flags (AI questions open on the
 * backend), and the section the signed-in layout gives the help. `signedIn: false` leaves the
 * section out, as the signed-out calculators' header has none.
 */
function withFlags(ui: ReactElement, features: ReadonlyArray<FeatureKey> = [], signedIn = true) {
  const api = fakeApi({
    "GET /features": () => ({ features }),
    "GET /ask/status": () => STATUS,
  });
  return {
    api,
    ui: (
      <ApiProvider client={api.client} queryClient={testQueryClient()}>
        <PageHelpAskContext.Provider value={signedIn ? renderAppAskSection : null}>
          {ui}
        </PageHelpAskContext.Provider>
      </ApiProvider>
    ),
  };
}

async function openHelp(
  props: PageHelpProps,
  features: ReadonlyArray<FeatureKey> = [],
  signedIn = true,
) {
  const { api, ui } = withFlags(
    <ThemeProvider scheme="light">
      <PageHelp {...props} />
    </ThemeProvider>,
    features,
    signedIn,
  );
  await render(ui);
  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: PAGE_HELP_BUTTON }));
  // Lets the flags and the ask status reads settle.
  await act(async () => {});
  return { user, api };
}

const paths = (api: ReturnType<typeof fakeApi>) => api.calls.map((c) => `${c.method} ${c.path}`);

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

  it("opens the page's help: its name level with the close button, example, heading and points, and no note", async () => {
    await openHelp(pageHelpStates.budget);
    expect(screen.getByTestId("page-help-budget")).toBeOnTheScreen();
    expect(screen.getByText(TOUR_AREA_COPY.budget.tip)).toBeOnTheScreen();
    expect(screen.getByText(TOUR_AREA_COPY.budget.area)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: PAGE_HELP_COPY.budget.heading })).toBeOnTheScreen();
    const close = screen.getByRole("button", { name: SECTION_INTRO_CLOSE });
    expect(screen.queryByText(SECTION_INTRO_CLOSE)).toBeNull();
    expect(viewStyle(close.props.style)).toMatchObject({ marginLeft: "auto", minHeight: 48 });
    for (const point of PAGE_HELP_COPY.budget.points) {
      expect(screen.getByText(point)).toBeOnTheScreen();
    }
    expect(screen.queryByText(/Open this again/)).toBeNull();
  });

  it("holds the close button above the scrolling help, with Home's heading beside it", async () => {
    const window = { width: 390, height: 844, scale: 3, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await openHelp(pageHelpStates.home);
    const bar = screen.getByTestId("page-help-home-header");
    expect(bar).toContainElement(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
    expect(bar).toContainElement(screen.getByRole("header", { name: PAGE_HELP_COPY.home.heading }));
    dimensions.mockRestore();
  });

  it.each([
    [1080, 810],
    [744, 1133],
  ])("on a tablet %i by %i it is a card as tall as the help", async (width, height) => {
    const dimensions = jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width, height, scale: 2, fontScale: 1 });
    await openHelp(pageHelpStates.home);
    const sheet = screen.getByTestId("page-help-sheet", HIDDEN);
    expect(sheet.props.presentationStyle).not.toBe("pageSheet");
    expect(sheet.props.transparent).toBe(true);
    expect(viewStyle(screen.getByTestId("page-help-home").props.style).flex).toBeUndefined();
    dimensions.mockRestore();
  });

  it("names a section page's section beside its stamp, and Home's has no name", async () => {
    await openHelp(pageHelpStates.tax);
    expect(screen.getByText(SECTION_SWITCH_COPY.tax.label)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: PAGE_HELP_COPY.tax.heading })).toBeOnTheScreen();
    await openHelp(pageHelpStates.home);
    expect(screen.getByRole("header", { name: PAGE_HELP_COPY.home.heading })).toBeOnTheScreen();
    expect(screen.queryByText(TOUR_AREA_COPY.accounts.area)).toBeNull();
  });

  it("on Budget with the ask flag on, the help ends with Ask about this page", async () => {
    const { api } = await openHelp(pageHelpStates.budget, ["ask", "budget"]);
    expect(screen.getByTestId("ask-section")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "How can I improve my budget?" })).toBeOnTheScreen();
    expect(paths(api)).toEqual(["GET /features", "GET /ask/status"]);
  });

  it("on Budget with the ask flag off, there is no Ask section and no ask status read", async () => {
    const { api } = await openHelp(pageHelpStates.budget, ["budget"]);
    expect(screen.queryByTestId("ask-section")).toBeNull();
    expect(paths(api)).toEqual(["GET /features"]);
  });

  it("on a page other than Budget, there is no Ask section even with the flag on", async () => {
    const { api } = await openHelp(pageHelpStates.tax, ["ask", "budget"]);
    expect(screen.queryByTestId("ask-section")).toBeNull();
    expect(paths(api)).toEqual([]);
  });

  it("without the signed-in section (signed out), Budget's help has no Ask section", async () => {
    const { api } = await openHelp(pageHelpStates.budget, ["ask", "budget"], false);
    expect(screen.queryByTestId("ask-section")).toBeNull();
    expect(paths(api)).toEqual([]);
  });

  it("closed, the help reads nothing", async () => {
    const { api, ui } = withFlags(
      <ThemeProvider scheme="light">
        <PageHelp page="budget" />
      </ThemeProvider>,
      ["ask", "budget"],
    );
    await render(ui);
    await act(async () => {});
    expect(paths(api)).toEqual([]);
  });

  it("Close and the phone's back both close it, and it opens again", async () => {
    const { user } = await openHelp(pageHelpStates.budget);
    await user.press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
    expect(screen.queryByTestId("page-help-sheet", HIDDEN)).toBeNull();
    await user.press(screen.getByRole("button", { name: PAGE_HELP_BUTTON }));
    const sheet = screen.getByTestId("page-help-sheet", HIDDEN);
    await act(() => callProp(sheet, "onRequestClose"));
    expect(screen.queryByTestId("page-help-sheet", HIDDEN)).toBeNull();
  });

  it.each(Object.entries(pageHelpStates))("%s's sheet holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(withFlags(<PageHelp {...props} />).ui, {
      ready: async () => {
        await userEvent.setup().press(screen.getByRole("button", { name: PAGE_HELP_BUTTON }));
      },
    });
  });
});
