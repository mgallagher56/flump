import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { GoalsInOrderLink } from "./GoalsInOrderLink";

describe("GoalsInOrderLink", () => {
  it("says where it leads and opens it", async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <GoalsInOrderLink onPress={onPress} />
      </ThemeProvider>,
    );
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "See your goals and debts in order" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
