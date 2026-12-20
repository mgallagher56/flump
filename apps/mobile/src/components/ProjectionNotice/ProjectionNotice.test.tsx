import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ProjectionNotice } from "./ProjectionNotice";
import { projectionNoticeStates } from "./ProjectionNotice.states";

describe("ProjectionNotice", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("shows the short line on the neutral surface in %s", async (scheme, tokens) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <ProjectionNotice />
      </ThemeProvider>,
    );
    expect(screen.getByText("Guidance, not advice.")).toBeOnTheScreen();
    expect(screen.getByText("About these estimates")).toBeOnTheScreen();
    expect(screen.queryByText(/Flump works from the figures/)).toBeNull();
    const box = viewStyle(screen.getByTestId("projection-notice").props.style);
    expect(box.backgroundColor).toBe(tokens.colors["status.neutral.bg"]);
  });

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

  it("draws About these estimates as the shared link button: underlined, not bold label text", async () => {
    // Device check (20 Dec 2026): a Pressable round a label Text read as a heading, not a button.
    await render(
      <ThemeProvider scheme="light">
        <ProjectionNotice />
      </ThemeProvider>,
    );
    const words = textStyle(screen.getByText("About these estimates").props.style);
    expect(words.textDecorationLine).toBe("underline");
    expect(words.fontWeight).toBe("400");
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
});
