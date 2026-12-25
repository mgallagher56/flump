import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WaitingAppRequest } from "./WaitingAppRequest";
import type { WaitingAppRequestProps } from "./WaitingAppRequest";
import { WAITING, waitingAppRequestStates } from "./WaitingAppRequest.states";

const draw = (props: WaitingAppRequestProps) =>
  render(
    <ThemeProvider scheme="light">
      <WaitingAppRequest {...props} />
    </ThemeProvider>,
  );

const confirmAlerts = () =>
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((b) => b.style !== "cancel")?.onPress?.();
  });

describe("WaitingAppRequest", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

  it("approves the app that waits, after a confirm that says what it can read", async () => {
    const alertSpy = confirmAlerts();
    const onApprove = jest.fn(async () => true);
    const onNotify = jest.fn();
    await draw({ ...waitingAppRequestStates.one, onApprove, onNotify });
    expect(screen.getByText(/^Approve it only if you have just connected it/)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Approve Claude" }));
    expect(alertSpy.mock.calls[0]?.slice(0, 2)).toEqual([
      "Approve Claude?",
      expect.stringContaining("Budget, Accounts and net worth"),
    ]);
    expect(onApprove).toHaveBeenCalledWith(WAITING.id);
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("App approved"));
  });

  it("says why in the request when approving fails, for that app only", async () => {
    confirmAlerts();
    const onNotify = jest.fn();
    const props = {
      ...waitingAppRequestStates.one,
      onApprove: async () => false,
      error: "Turn on at least one item.",
      onNotify,
    };
    const { rerender } = await draw(props);
    expect(screen.queryByTestId("waiting-app-request-error")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("waiting-app-approve"));
    await waitFor(() => expect(screen.getByText("Turn on at least one item.")).toBeOnTheScreen());
    expect(onNotify).not.toHaveBeenCalled();
    await rerender(
      <ThemeProvider scheme="light">
        <WaitingAppRequest {...props} apps={[{ ...WAITING, id: "another" }]} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("waiting-app-request-error")).toBeNull();
  });

  it("points at What AI can use, with no Approve, while nothing is shared", async () => {
    const onGoToDataAccess = jest.fn();
    await draw({ ...waitingAppRequestStates.nothingShared, onGoToDataAccess });
    expect(screen.queryByTestId("waiting-app-approve")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Go to What AI can use" }));
    expect(onGoToDataAccess).toHaveBeenCalledTimes(1);
  });

  it("goes to the list when several wait", async () => {
    const onGoToApps = jest.fn();
    await draw({ ...waitingAppRequestStates.many, onGoToApps });
    expect(screen.queryByTestId("waiting-app-approve")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "See the apps waiting" }));
    expect(onGoToApps).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: "while the apps load", apps: null },
    { name: "when none waits", apps: [{ ...WAITING, status: "approved" as const }] },
  ])("shows nothing $name", async ({ apps }) => {
    await draw({ ...waitingAppRequestStates.one, apps });
    expect(screen.queryByTestId("waiting-app-request")).toBeNull();
  });

  it.each(Object.entries(waitingAppRequestStates))(
    "holds at 200%% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<WaitingAppRequest {...props} />);
    },
  );
});
