import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WorkLogFilters } from "./WorkLogFilters";
import type { WorkLogFiltersProps } from "./WorkLogFilters";
import { workLogFiltersStates } from "./WorkLogFilters.states";

const show = (props: WorkLogFiltersProps) =>
  render(
    <ThemeProvider scheme="light">
      <WorkLogFilters {...props} />
    </ThemeProvider>,
  );

describe("WorkLogFilters", () => {
  it("offers every client, each one by name, and no client set only when some work has none", async () => {
    const onChange = jest.fn();
    await show({ ...workLogFiltersStates.allWork, onChange });
    await userEvent.press(screen.getByTestId("work-log-filters-client"));
    expect(screen.getAllByRole("radio").map((r) => String(r.props.accessibilityLabel))).toEqual([
      "All clients",
      "Albion Retail",
      "Britannia Media Ltd",
      "No client set",
    ]);
    await userEvent.press(screen.getByRole("radio", { name: "Albion Retail" }));
    expect(onChange).toHaveBeenCalledWith({ client: "Albion Retail" });

    await screen.unmount();
    await show({
      ...workLogFiltersStates.allWork,
      choices: { clients: ["Albion Retail"], hasNoClient: false },
    });
    await userEvent.press(screen.getByTestId("work-log-filters-client"));
    expect(screen.queryByText("No client set")).toBeNull();
  });

  it("hands on a whole date, and an open end while a date is part typed or cleared", async () => {
    const onChange = jest.fn();
    await show({ ...workLogFiltersStates.noClientSet, onChange });
    await fireEvent.changeText(screen.getByTestId("work-log-filters-from-day"), "5");
    expect(onChange).toHaveBeenLastCalledWith({ fromDate: "2026-11-05" });
    await fireEvent.changeText(screen.getByTestId("work-log-filters-to-day"), "");
    expect(onChange).toHaveBeenLastCalledWith({ toDate: "" });
    await userEvent.press(screen.getByRole("button", { name: "Clear, From date" }));
    expect(onChange).toHaveBeenLastCalledWith({ fromDate: "" });
  });

  it("asks for a real date while the boxes do not make one", async () => {
    await show(workLogFiltersStates.noClientSet);
    const ask = "Enter a real date to filter by it.";
    expect(screen.queryByText(ask)).toBeNull();
    await fireEvent.changeText(screen.getByTestId("work-log-filters-to-day"), "31");
    await fireEvent.changeText(screen.getByTestId("work-log-filters-to-month"), "11");
    expect(screen.getByText(ask)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("work-log-filters-to-day"), "30");
    expect(screen.queryByText(ask)).toBeNull();
  });

  it("says so when the range runs backwards", async () => {
    await show(workLogFiltersStates.reversedRange);
    expect(screen.getByText("The to date must be on or after the from date.")).toBeOnTheScreen();
    await screen.unmount();
    await show(workLogFiltersStates.noClientSet);
    expect(screen.queryByText("The to date must be on or after the from date.")).toBeNull();
  });

  it.each(Object.entries(workLogFiltersStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<WorkLogFilters {...props} />);
  });
});
