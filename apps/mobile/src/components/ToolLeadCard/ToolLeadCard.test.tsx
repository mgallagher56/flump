import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ToolLeadCard } from "./ToolLeadCard";
import type { ToolLeadCardProps } from "./ToolLeadCard";
import { toolLeadCardStates } from "./ToolLeadCard.states";
import { leadCardLayout, PICTURE_WIDTH, TINT_STRENGTH } from "./ToolLeadCard.styles";

const draw = (
  props: ToolLeadCardProps,
  { scheme = "light", textScale = 1 }: { scheme?: "light" | "dark"; textScale?: number } = {},
) =>
  render(
    <ThemeProvider scheme={scheme} textScale={textScale}>
      <ToolLeadCard {...props} />
    </ThemeProvider>,
  );

const picture = () =>
  screen.queryByTestId("tool-lead-card-picture", { includeHiddenElements: true });

describe("ToolLeadCard", () => {
  beforeEach(() => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
  });
  afterEach(() => jest.restoreAllMocks());

  it("is one link, named by its title and line, that opens the tool", async () => {
    const onPress = jest.fn();
    await draw({ ...toolLeadCardStates.teal, onPress });
    expect(screen.getAllByRole("link")).toHaveLength(1);
    await userEvent.setup().press(
      screen.getByRole("link", {
        name: "What you keep from a pay rise. After tax and National Insurance",
      }),
    );
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(["light", "dark"] as const)("washes the %s card in a faint tint", async (scheme) => {
    await draw(toolLeadCardStates.violet, { scheme });
    expect(viewStyle(screen.getByTestId("tool-lead-card-tint").props.style).opacity).toBe(
      TINT_STRENGTH[scheme],
    );
  });

  it("draws its picture no narrower than its words can be read at", () => {
    expect(PICTURE_WIDTH.min).toBeGreaterThanOrEqual(280);
  });

  it.each([
    [0, 1, false, 286],
    [288, 1, false, 286],
    [358, 1, false, 286],
    [408, 1, false, 326],
    [565, 1, true, 311],
    [493, 1, false, 394],
    [565, 1.3, false, 400],
    [672, 1, true, 370],
  ])("in %i points at text scale %f: beside %s, picture %i wide", (width, scale, beside, wide) => {
    expect(leadCardLayout(width, scale)).toEqual({ beside, pictureWidth: wide });
  });

  it("gives the words the card at large text: no picture, no arrow", async () => {
    await draw(toolLeadCardStates.sky, { textScale: 1.5 });
    expect(picture()).toBeNull();
    expect(screen.queryByTestId("tool-lead-card-arrow")).toBeNull();
  });

  it.each(Object.entries(toolLeadCardStates))("%s draws and holds at 200%% text", async (_, p) => {
    const view = await draw(p);
    expect(picture()).toBeTruthy();
    await view.unmount();
    await expectHoldsAtDoubleText(<ToolLeadCard {...p} />);
  });
});
