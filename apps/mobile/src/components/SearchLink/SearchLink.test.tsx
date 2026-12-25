import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SearchLink } from "./SearchLink";
import { searchLinkStates } from "./SearchLink.states";

it("opens the search as a link", async () => {
  const onPress = jest.fn();
  await render(<SearchLink {...searchLinkStates.Default} onPress={onPress} />, {
    wrapper: ThemeProvider,
  });
  await fireEvent.press(screen.getByRole("link", { name: "Search pages and help" }));
  expect(onPress).toHaveBeenCalledTimes(1);
});
