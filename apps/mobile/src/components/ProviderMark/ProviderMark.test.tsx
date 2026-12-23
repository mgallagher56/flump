import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ProviderMark } from "./ProviderMark";
import { providerMarkStates } from "./ProviderMark.states";

it.each(Object.entries(providerMarkStates))("draws %s's mark, unread", async (name, props) => {
  await render(
    <ThemeProvider>
      <ProviderMark {...props} />
    </ThemeProvider>,
  );
  expect(screen.queryByTestId(`provider-mark-${name}`)).toBeNull();
  expect(
    screen.getByTestId(`provider-mark-${name}`, { includeHiddenElements: true }),
  ).toBeOnTheScreen();
});
