import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { rootChildren } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { LockCover } from "./LockCover";

it("covers with the logo in the middle and nothing to press", async () => {
  await render(
    <ThemeProvider scheme="light">
      <LockCover />
    </ThemeProvider>,
  );
  expect(screen.getByTestId("lock-cover")).toBeOnTheScreen();
  expect(screen.queryByRole("button")).toBeNull();
  const [content] = rootChildren();
  expect(StyleSheet.flatten(content?.props.style)).toMatchObject({
    justifyContent: "center",
    alignItems: "center",
  });
});
