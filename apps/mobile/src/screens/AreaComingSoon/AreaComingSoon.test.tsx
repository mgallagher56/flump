import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AreaComingSoon } from "./AreaComingSoon";

describe("AreaComingSoon", () => {
  it("names the area as web names it, coming soon in web's words, with no figure and one way back to More", async () => {
    jest.useRealTimers();
    const onGo = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <AreaComingSoon area="retirement" onGo={onGo} />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("header", { name: "Retirement plan is coming soon" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "We are opening Flump one area at a time, so each one is checked properly before it opens. This one is not open to you yet. Your other pages work as normal.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/£/)).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await userEvent.setup().press(screen.getByRole("button", { name: "Go to More" }));
    expect(onGo).toHaveBeenCalledTimes(1);
  });
});
