import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SearchField } from "./SearchField";
import { searchFieldStates } from "./SearchField.states";

describe("SearchField", () => {
  it("shows its name while empty, with nothing to clear", async () => {
    await render(<SearchField {...searchFieldStates.Empty} />, { wrapper: ThemeProvider });
    expect(screen.getByLabelText("Search pages and help")).toHaveProp(
      "placeholder",
      "Search pages and help",
    );
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });

  it("empties itself from its clear button", async () => {
    const onChangeText = jest.fn();
    await render(<SearchField {...searchFieldStates.Typed} onChangeText={onChangeText} />, {
      wrapper: ThemeProvider,
    });
    await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
    expect(onChangeText).toHaveBeenCalledWith("");
  });
});
