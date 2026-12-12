import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Text } from "../../components/Text/Text";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { StatusMessage } from "./StatusMessage";

type Node = ReturnType<typeof screen.getByTestId>;

/** The nearest native view holding `node`: the one whose style places it. */
function hostAbove(node: Node): Node {
  let parent = node.parent;
  while (parent && typeof parent.type !== "string") {
    parent = parent.parent;
  }
  if (!parent) {
    throw new Error("no native view above");
  }
  return parent;
}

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
