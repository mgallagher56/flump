import { render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PageTitle } from "./PageTitle";
import { pageTitleStates } from "./PageTitle.states";

const orbs = () => screen.queryByTestId("header-orbs", { includeHiddenElements: true });

describe("PageTitle", () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
  });
  afterEach(() => jest.restoreAllMocks());

  it("is the page's one heading, with its orbs beside it and room left for them", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PageTitle {...pageTitleStates.withOrbs} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "Accounts" })).toBeOnTheScreen();
    expect(orbs()).toBeTruthy();
    expect(viewStyle(screen.getByTestId("page-title-block").props.style).minHeight).toBe(40);
  });

  it("draws no orbs without an area", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PageTitle {...pageTitleStates.plain} />
      </ThemeProvider>,
    );
    expect(orbs()).toBeNull();
  });

  it.each(Object.entries(pageTitleStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PageTitle {...props} />);
  });
});
