import { THINGS_TO_TRY, TRY_NAME } from "@flump/copy/thingsToTry";
import { PLAN_TRIES } from "@flump/finance-engine/plans";
import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ThingsToTry } from "./ThingsToTry";

describe("ThingsToTry", () => {
  it("lists the five options in their fixed order, with no figure, and opens the one pressed", async () => {
    const onOpen = jest.fn();
    await render(
      <ThemeProvider>
        <ThingsToTry plusOn onOpen={onOpen} />
      </ThemeProvider>,
    );
    const rows = screen.getAllByRole("link");
    expect(rows.map((row) => String(row.props.testID))).toEqual(
      PLAN_TRIES.map((option) => `try-${option}`),
    );
    expect(screen.queryByText(/£|\d/)).toBeNull();
    expect(screen.getByText(THINGS_TO_TRY.plus)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByText(TRY_NAME.setAside));
    expect(onOpen).toHaveBeenCalledWith("setAside");
  });

  it("names Flump Plus only while it is on sale", async () => {
    await render(
      <ThemeProvider>
        <ThingsToTry plusOn={false} onOpen={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.queryByText(THINGS_TO_TRY.plus)).toBeNull();
  });
});
