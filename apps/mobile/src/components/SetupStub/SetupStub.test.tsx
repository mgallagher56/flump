import { render, screen } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { SetupStub } from "./SetupStub";

const at = (compact: boolean) => (
  <ThemeProvider scheme="light">
    <SetupStub compact={compact} testID="stub">
      <Text>Finish</Text>
    </SetupStub>
  </ThemeProvider>
);
const top = () => Number(viewStyle(screen.getByTestId("stub").props.style).paddingTop);

describe("SetupStub", () => {
  it("holds what it is given, in less room when compact", async () => {
    await render(at(false));
    expect(screen.getByText("Finish")).toBeOnTheScreen();
    const full = top();
    await screen.rerender(at(true));
    expect(top()).toBeLessThan(full);
  });
});
