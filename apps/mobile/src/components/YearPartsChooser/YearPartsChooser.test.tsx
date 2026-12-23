import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { YearPartsChooser } from "./YearPartsChooser";
import { yearPartsChooserStates } from "./YearPartsChooser.states";

async function open(props: Parameters<typeof YearPartsChooser>[0]) {
  await render(
    <ThemeProvider scheme="light">
      <YearPartsChooser {...props} testID="p" />
    </ThemeProvider>,
  );
  await userEvent.setup().press(screen.getByTestId("p-toggle"));
}

describe("YearPartsChooser", () => {
  it("ticks what shows, and passes on the whole hidden list", async () => {
    const onChange = jest.fn();
    await open({ ...yearPartsChooserStates.oneHidden, onChange });
    expect(screen.getAllByRole("checkbox")).toHaveLength(5);
    expect(screen.getByRole("checkbox", { name: "Debts over time" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Each account" })).toBeChecked();
    await userEvent.setup().press(screen.getByTestId("p-accounts"));
    expect(onChange).toHaveBeenLastCalledWith(["owe", "accounts"]);
    await userEvent.setup().press(screen.getByTestId("p-owe"));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("changes nothing offline, and says why", async () => {
    const onChange = jest.fn();
    await open({ ...yearPartsChooserStates.offline, onChange });
    expect(screen.getByTestId("p-offline")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("p-own"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("says when a choice could not be saved", async () => {
    await open(yearPartsChooserStates.failed);
    expect(screen.getByTestId("p-error")).toHaveTextContent(
      "We could not save that choice. Try again.",
    );
  });
});
