import { render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions } from "react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PageTitle } from "./PageTitle";
import { pageTitleStates } from "./PageTitle.states";

const orbs = () => screen.queryByTestId("header-orbs", { includeHiddenElements: true });

/** The room under the title's words at a text size, beside orbs. */
const roomBelow = async (textScale: number) => {
  const view = await render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <PageTitle {...pageTitleStates.withOrbs} />
    </ThemeProvider>,
  );
  const { paddingBottom } = textStyle(screen.getByTestId("page-title").props.style);
  await view.unmount();
  return paddingBottom;
};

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
    expect(textStyle(screen.getByTestId("page-title").props.style).paddingRight).toBe(
      pageTitleStates.withOrbs.bubbles.room,
    );
  });

  it("leaves a g's bottom room, growing with the text", async () => {
    expect(await roomBelow(1.5)).toBe(6);
    expect(await roomBelow(2)).toBe(8);
  });

  it("large, stands a bigger title under a band of still orbs", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    await render(
      <ThemeProvider scheme="light" textScale={1}>
        <PageTitle {...pageTitleStates.large} />
      </ThemeProvider>,
    );
    expect(orbs()?.children).toHaveLength(4);
    expect(textStyle(screen.getByRole("header").props.style)).toMatchObject({
      fontSize: 36,
      marginTop: -32,
    });
  });

  it("large, is the ordinary title at large text, with no orbs", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={1.5}>
        <PageTitle {...pageTitleStates.large} />
      </ThemeProvider>,
    );
    expect(orbs()).toBeNull();
    const { fontSize, marginTop } = textStyle(screen.getByRole("header").props.style);
    expect([fontSize, marginTop]).toEqual([48, undefined]);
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
