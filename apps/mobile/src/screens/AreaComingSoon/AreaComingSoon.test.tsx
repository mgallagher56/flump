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

describe("an area only for the UK", () => {
  it("says so, never that it is coming soon", async () => {
    await render(
      <ThemeProvider scheme="light">
        <AreaComingSoon area="retirement" ukOnly onGo={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "This page is only for the UK" })).toBeOnTheScreen();
    expect(screen.queryByText(/coming soon|before it opens/)).toBeNull();
  });
});
