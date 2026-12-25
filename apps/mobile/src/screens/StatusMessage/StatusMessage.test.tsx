import { render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { Button } from "../../components/Button/Button";
import { Text } from "../../components/Text/Text";
import { hostAbove } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { StatusMessage } from "./StatusMessage";

describe("StatusMessage", () => {
  it("shows the heading as a header and the body, and leaves the body out when there is none", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatusMessage heading="A heading" body="Some words." />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "A heading" })).toBeOnTheScreen();
    expect(screen.getByText("Some words.")).toBeOnTheScreen();
    await render(
      <ThemeProvider scheme="dark">
        <StatusMessage heading="Only a heading" />
      </ThemeProvider>,
    );
    expect(screen.queryByText("Some words.")).toBeNull();
  });

  it("its buttons fill the card on an iPad, as on a phone", async () => {
    const window = { width: 1080, height: 810, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await render(
      <ThemeProvider scheme="light">
        <StatusMessage heading="A heading" after={<Button label="Sign out" />}>
          <Button label="Try again" />
        </StatusMessage>
      </ThemeProvider>,
    );
    for (const name of ["Try again", "Sign out"]) {
      const { style } = screen.getByRole("button", { name }).props;
      expect(StyleSheet.flatten(style).maxWidth).toBeUndefined();
    }
    dimensions.mockRestore();
  });

  it("the card and what sits under it are one column up to 560, centred, never stretched left", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatusMessage heading="A heading" after={<Text testID="under">Under</Text>} />
      </ThemeProvider>,
    );
    const card = StyleSheet.flatten(screen.getByTestId("status-card").props.style);
    const under = StyleSheet.flatten(hostAbove(screen.getByTestId("under")).props.style);
    const stack = StyleSheet.flatten(hostAbove(screen.getByTestId("status-card")).props.style);
    // A stretched child held to its maxWidth starts at the left edge: on a tablet's 720 column
    // the card sat 160 left of centre. Centred by the stack, it fills a phone's width as before.
    expect(stack.alignItems).toBe("center");
    for (const column of [card, under]) {
      expect(column.maxWidth).toBe(560);
      expect(column.width).toBe("100%");
      expect(column.alignSelf).toBeUndefined();
    }
  });
});
