import { EXAMPLE_NOTICE } from "@flump/copy/example";
import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ExampleNotice } from "./ExampleNotice";

it("says that nothing is saved, with a way to an account and a way back", async () => {
  const onCreateAccount = jest.fn();
  const onKeepLooking = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <ExampleNotice onCreateAccount={onCreateAccount} onKeepLooking={onKeepLooking} />
    </ThemeProvider>,
  );
  expect(screen.getByRole("header", { name: EXAMPLE_NOTICE.title })).toBeOnTheScreen();
  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: EXAMPLE_NOTICE.keepLooking }));
  expect(onKeepLooking).toHaveBeenCalledTimes(1);
  expect(onCreateAccount).not.toHaveBeenCalled();
  await user.press(screen.getByRole("button", { name: EXAMPLE_NOTICE.createAccount }));
  expect(onCreateAccount).toHaveBeenCalledTimes(1);
});
