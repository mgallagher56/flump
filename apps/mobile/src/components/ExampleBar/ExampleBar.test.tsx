import { EXAMPLE_BAR } from "@flump/copy/example";
import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ExampleBar } from "./ExampleBar";

it("says that the figures are examples and leads to an account", async () => {
  const onCreateAccount = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <ExampleBar onCreateAccount={onCreateAccount} />
    </ThemeProvider>,
  );
  expect(screen.getByText(EXAMPLE_BAR.title)).toBeOnTheScreen();
  expect(screen.getByText(EXAMPLE_BAR.note)).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByRole("button", { name: EXAMPLE_BAR.createAccount }));
  expect(onCreateAccount).toHaveBeenCalledTimes(1);
});
