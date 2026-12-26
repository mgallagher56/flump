import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { fakeAppLock } from "../../testing/fakeAppLock";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AppLockScreens } from "./AppLockScreens";

jest.mock("../../auth/useAppLock", () => ({ useAppLockDetails: () => ({ biometricKind: null }) }));
jest.mock("../../features/account-data/useReplacePin", () => ({
  useReplacePin: () => ({ pending: false, problem: null, replacePin: jest.fn() }),
}));

const type = (pin: string) =>
  act(async () => {
    await fireEvent.changeText(screen.getByTestId("new-pin"), pin);
  });

it.each([
  ["counts as new before the lock opens", true, ["new", "save"]],
  ["does not count when it could not be saved", false, ["new", "save", "not new"]],
])("a chosen PIN %s", async (_name, isSaved, expected) => {
  const order: Array<string> = [];
  const choosePin = async () => {
    order.push("save");
    return isSaved;
  };
  await render(
    <ThemeProvider scheme="light">
      <AppLockScreens
        lock={{ ...fakeAppLock().lock, choosePin }}
        phase="setPin"
        onNewPin={(isChosen) => order.push(isChosen ? "new" : "not new")}
        onSignOut={() => {}}
      />
    </ThemeProvider>,
  );
  await type("259137");
  await type("259137");
  expect(order).toEqual(expected);
});
