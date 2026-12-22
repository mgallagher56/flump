import { router as appRouter, Stack } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { useState } from "react";
import NewAccountRoute from "../../app/(app)/accounts/new";
import { Button } from "../components/Button/Button";
import { Text } from "../components/Text/Text";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { linkedPath } from "./nativeIntent";
import { ADD_ACCOUNT_TYPE, quickActionPath } from "./quickActions";

/** Like the real form, it reads its starting type once, as it mounts. */
function MockForm({ open, onCancel }: { open: { type?: string }; onCancel: () => void }) {
  const [type] = useState(open.type ?? "any");
  return (
    <>
      <Text>{`Form for ${type}`}</Text>
      <Button label="Cancel" onPress={onCancel} />
    </>
  );
}
jest.mock("../screens/AccountForm/AccountForm", () => ({
  AccountFormScreen: (props: Parameters<typeof MockForm>[0]) => <MockForm {...props} />,
}));
jest.mock("./shell", () => ({
  useShell: () => ({ offline: false, retry: () => {}, signOut: () => {} }),
}));

const Root = () => (
  <ThemeProvider scheme="light">
    <Stack />
  </ThemeProvider>
);
const open = (initialUrl: string) =>
  renderRouter(
    { _layout: Root, index: () => <Text>Home</Text>, "accounts/new": NewAccountRoute },
    { initialUrl },
  );

describe("the add account page, opened by a link (F4)", () => {
  it("a second link with another type starts that form, not the one already open", async () => {
    await open(quickActionPath("addDebt"));
    expect(screen.getByText(`Form for ${ADD_ACCOUNT_TYPE.debt}`)).toBeOnTheScreen();
    await act(async () => appRouter.navigate(linkedPath("flump://quick/addSavingsAccount") ?? "/"));
    expect(screen.getByText(`Form for ${ADD_ACCOUNT_TYPE.savings}`)).toBeOnTheScreen();
  });

  it("Cancel goes Home when the form is the only page", async () => {
    const router = await open("/accounts/new");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Cancel" })));
    expect(router.getPathname()).toBe("/");
  });
});
