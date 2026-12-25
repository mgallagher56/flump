import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ProjectionNotice } from "./ProjectionNotice";
import { projectionNoticeStates } from "./ProjectionNotice.states";

describe("ProjectionNotice", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "shows the short line quietly, under a hairline and with no box, in %s",
    async (scheme, tokens) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <ProjectionNotice />
        </ThemeProvider>,
      );
      expect(screen.getByText("Guidance, not advice.")).toBeOnTheScreen();
      expect(screen.getByText("About these estimates")).toBeOnTheScreen();
      expect(screen.queryByText(/Flump works from the figures/)).toBeNull();
      const box = viewStyle(screen.getByTestId("projection-notice").props.style);
      expect(box.backgroundColor).toBeUndefined();
      expect(box.borderWidth).toBeUndefined();
      expect(box).toMatchObject({
        borderTopWidth: 1,
        borderTopColor: tokens.colors["border.subtle"],
      });
    },
  );

  it("pressing About these estimates shows the rest of the words, and again hides them", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ProjectionNotice />
      </ThemeProvider>,
    );
    const user = userEvent.setup();
    // Its own screen reader stop: a button by role, inside a note that is not grouped as one.
    const more = screen.getByRole("button", { name: "About these estimates" });
    expect(screen.getByTestId("projection-notice").props.accessible).toBeUndefined();
    expect(more.props.accessibilityState).toMatchObject({ expanded: false });
    await user.press(more);
    expect(more.props.accessibilityState).toMatchObject({ expanded: true });
    expect(
      screen.getByText(
        "Flump works from the figures you enter and shows estimates, which can differ from what happens in practice. It is not financial, tax, investment or debt advice.",
      ),
    ).toBeOnTheScreen();
    await user.press(more);
    expect(screen.queryByText(/Flump works from the figures/)).toBeNull();
  });

  it("draws About these estimates as a quiet pill, not a link, that still takes a full touch", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ProjectionNotice />
      </ThemeProvider>,
    );
    expect(
      textStyle(screen.getByText("About these estimates").props.style).textDecorationLine,
    ).toBeUndefined();
    expect(viewStyle(screen.getByTestId("projection-notice-more-pill").props.style)).toMatchObject({
      borderWidth: 1,
      borderColor: light.colors["border.subtle"],
      minHeight: 24,
    });
    expect(viewStyle(screen.getByTestId("projection-notice-more").props.style).minHeight).toBe(48);
  });

  it("a lead comes first in the same note in full, then the short line", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ProjectionNotice {...projectionNoticeStates.withLead} />
      </ThemeProvider>,
    );
    expect(
      screen.getByText(
        "Some debts have no APR set, so the estimate uses 0% for them and the real dates may be later. Guidance, not advice.",
      ),
    ).toBeOnTheScreen();
  });

  it.each(Object.entries(projectionNoticeStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<ProjectionNotice {...props} />);
  });

  it.each([
    // The pill is 24 tall beside words of 21; a lead's first line holds words alone.
    ["the short line", undefined, 24],
    ["a lead", "Unverified estimate.", 21],
  ])("centres its icon on the first line of %s", async (_name, lead, height) => {
    const window = { width: 390, height: 844, scale: 3, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await render(
      <ThemeProvider scheme="light">
        <ProjectionNotice lead={lead} />
      </ThemeProvider>,
    );
    expect(viewStyle(screen.getByTestId("projection-notice-icon").props.style)).toMatchObject({
      height,
      justifyContent: "center",
    });
    dimensions.mockRestore();
  });
});
