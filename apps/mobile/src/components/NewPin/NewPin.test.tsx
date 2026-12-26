import { APP_PIN } from "@flump/copy/appLock";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { NewPin } from "./NewPin";

async function show(onChosen = jest.fn(async (_pin: string) => true)) {
  await render(
    <ThemeProvider scheme="light">
      <NewPin onChosen={onChosen} />
    </ThemeProvider>,
  );
  return onChosen;
}

const type = (text: string) =>
  act(async () => {
    await fireEvent.changeText(screen.getByTestId("new-pin"), text);
  });

describe("NewPin", () => {
  it("asks twice and gives the PIN once both are the same", async () => {
    const onChosen = await show();
    expect(screen.getByText(APP_PIN.new)).toBeOnTheScreen();
    await type("259137");
    expect(screen.getByText(APP_PIN.again)).toBeOnTheScreen();
    expect(onChosen).not.toHaveBeenCalled();
    await type("259137");
    expect(onChosen).toHaveBeenCalledWith("259137");
  });

  it("starts again when the two were different", async () => {
    const onChosen = await show();
    await type("259137");
    await type("259138");
    expect(screen.getByText(APP_PIN.different)).toBeOnTheScreen();
    expect(screen.getByText(APP_PIN.new)).toBeOnTheScreen();
    expect(onChosen).not.toHaveBeenCalled();
  });

  it("refuses one that is easy to guess", async () => {
    await show();
    await type("123456");
    expect(screen.getByText(APP_PIN.tooEasy)).toBeOnTheScreen();
    expect(screen.getByText(APP_PIN.new)).toBeOnTheScreen();
  });

  it("takes the last error away at the next digit, so the same one again is read out again", async () => {
    await show();
    await type("111111");
    expect(screen.getByText(APP_PIN.tooEasy)).toBeOnTheScreen();
    await type("1");
    expect(screen.queryByText(APP_PIN.tooEasy)).toBeNull();
    await type("123456");
    expect(screen.getByText(APP_PIN.tooEasy)).toBeOnTheScreen();
  });

  it("forgets the PIN once it is saved", async () => {
    await show();
    await type("259137");
    await type("259137");
    expect(screen.getByText(APP_PIN.new)).toBeOnTheScreen();
  });

  it("says so and starts again when it could not be saved", async () => {
    await show(jest.fn(async (_pin: string) => false));
    await type("259137");
    await type("259137");
    expect(screen.getByText(APP_PIN.notSaved)).toBeOnTheScreen();
    expect(screen.getByText(APP_PIN.new)).toBeOnTheScreen();
  });
});
