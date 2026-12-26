import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { FormField } from "../FormField/FormField";
import { PinField } from "./PinField";

async function show(onComplete: (pin: string) => void | Promise<void> = jest.fn()) {
  await render(
    <ThemeProvider scheme="light">
      <FormField label="PIN">
        <PinField accessibilityLabel="PIN" onComplete={onComplete} testID="pin" />
      </FormField>
    </ThemeProvider>,
  );
}

const field = () => screen.getByTestId("pin");
const type = (text: string) =>
  act(async () => {
    await fireEvent.changeText(field(), text);
  });
const dots = () => screen.queryAllByTestId("pin-dot", { includeHiddenElements: true });

describe("PinField", () => {
  it("shows a dot for each digit and never the digits", async () => {
    const onComplete = jest.fn();
    await show(onComplete);
    await type("259");
    expect(dots()).toHaveLength(3);
    expect(screen.queryByText(/\d/, { includeHiddenElements: true })).toBeNull();
    expect(field()).toHaveProp("secureTextEntry", true);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("sends the PIN once with the last digit, then empties", async () => {
    const onComplete = jest.fn();
    await show(onComplete);
    await type("259137");
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith("259137");
    expect(dots()).toHaveLength(0);
  });

  it("takes digits only", async () => {
    const onComplete = jest.fn();
    await show(onComplete);
    await type("25 9-1a");
    expect(dots()).toHaveLength(4);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("ignores typing while a PIN is being checked", async () => {
    const checking = Promise.withResolvers<undefined>();
    const onComplete = jest.fn(async () => checking.promise);
    await show(onComplete);
    await type("259137");
    await type("804462");
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(dots()).toHaveLength(6);
    await act(async () => checking.resolve(undefined));
    expect(dots()).toHaveLength(0);
  });

  it("is kept from password managers", async () => {
    await show();
    expect(field()).toHaveProp("autoComplete", "off");
    expect(field()).toHaveProp("textContentType", "none");
    expect(field()).toHaveProp("importantForAutofill", "no");
  });
});
