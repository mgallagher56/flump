import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import type { AlertButton } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { McpConnectedApps } from "./McpConnectedApps";
import type { McpConnectedAppsProps } from "./McpConnectedApps";
import { mcpConnectedAppsStates } from "./McpConnectedApps.states";

const WAITING = "00000000-0000-4000-8000-000000000901";
const APPROVED = "00000000-0000-4000-8000-000000000902";
const DISCONNECTED = "00000000-0000-4000-8000-000000000903";

function setup(overrides: Partial<McpConnectedAppsProps> = {}) {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const props: McpConnectedAppsProps = {
    ...mcpConnectedAppsStates.mixed,
    onApprove: jest.fn(async () => true),
    onDisconnect: jest.fn(async () => true),
    onNotify: jest.fn(),
    onGoToDataAccess: jest.fn(),
    ...overrides,
  };
  /** The last confirm's title, message and buttons. */
  const lastAlert = (): [string, string, Array<AlertButton>] => {
    const call = alert.mock.calls.at(-1);
    return [call?.[0] ?? "", call?.[1] ?? "", call?.[2] ?? []];
  };
  /** Presses a confirm's button, as the system alert does, and lets the screen hear of it. */
  const press = async (text: string) => {
    await act(async () => {
      await lastAlert()[2]
        .find((b) => b.text === text)
        ?.onPress?.();
    });
  };
  return { alert, props, lastAlert, press };
}

const draw = (props: McpConnectedAppsProps) =>
  render(
    <ThemeProvider scheme="light">
      <McpConnectedApps {...props} />
    </ThemeProvider>,
  );

/** A named state's data, keeping the test's own handlers. */
const dataOf = ({ apps, needsData, error }: McpConnectedAppsProps) => ({ apps, needsData, error });

afterEach(() => jest.restoreAllMocks());

describe("McpConnectedApps", () => {
  beforeEach(() => jest.useRealTimers());

  it("lists each app with its name, status, first connected day in London and last use", async () => {
    const { props } = setup();
    await draw(props);
    expect(screen.getByText("Claude")).toBeOnTheScreen();
    expect(screen.getByText("Waiting for approval")).toBeOnTheScreen();
    expect(screen.getByText("First connected 21 Dec 2026")).toBeOnTheScreen();
    expect(screen.getByText("Not used yet")).toBeOnTheScreen();
    expect(screen.getByText("Last used 20 Dec 2026")).toBeOnTheScreen();
    expect(screen.getByText("Unnamed AI app")).toBeOnTheScreen();
    expect(screen.getByText("Disconnected")).toBeOnTheScreen();
    const list = screen.getByTestId("connected-apps-list");
    expect(list.props.accessibilityRole).toBe("list");
    expect(list.props.accessibilityLabel).toBe("Connected apps");
  });

  it("says when no apps are connected", async () => {
    const { props } = setup(dataOf(mcpConnectedAppsStates.empty));
    await draw(props);
    expect(screen.getByText(/^No apps connected yet\. An app shows here/)).toBeOnTheScreen();
  });

  it("says when the apps could not be read, never that there are none, and tries again", async () => {
    const onReload = jest.fn();
    const { props } = setup({ apps: [], loadFailed: true, onReload });
    await draw(props);
    expect(
      screen.getByText("We could not load your connected apps. Try again in a moment."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("connected-apps-empty")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Try again" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("says in the confirm that names and details are shared, when they are", async () => {
    const { props, lastAlert } = setup({ sharesDetails: true });
    await draw(props);
    await userEvent.setup().press(screen.getByRole("button", { name: "Approve Claude" }));
    expect(lastAlert()[1]).toMatch(/It will also see names and details\.$/);
  });

  it("shows no list and no empty line while loading", async () => {
    const { props } = setup(dataOf(mcpConnectedAppsStates.loading));
    await draw(props);
    expect(screen.queryByTestId("connected-apps-empty")).toBeNull();
    expect(screen.queryByTestId("connected-apps-list")).toBeNull();
    expect(screen.getByText("Step 3: Connected apps", { exact: true })).toBeOnTheScreen();
  });

  it("approves only after a confirm that names the app and what it can read", async () => {
    const { props, lastAlert, press } = setup();
    await draw(props);
    await userEvent.setup().press(screen.getByRole("button", { name: "Approve Claude" }));
    const [title, message, buttons] = lastAlert();
    expect(title).toBe("Approve Claude?");
    expect(message).toBe(
      'It can then read what you share under "What AI can use": Budget, Accounts and net worth. It can also propose changes, and nothing it proposes is saved until you review and save it in Flump. You can disconnect it here at any time.',
    );
    expect(buttons.map((b) => b.style)).toEqual(["cancel", "default"]);
    expect(props.onApprove).not.toHaveBeenCalled();
    await press("Approve");
    await waitFor(() => expect(props.onApprove).toHaveBeenCalledWith(WAITING));
    await waitFor(() => expect(props.onNotify).toHaveBeenCalledWith("App approved"));
  });

  it("disconnects only after a destructive confirm, and toasts only on success", async () => {
    const { props, lastAlert, press } = setup({ onDisconnect: jest.fn(async () => false) });
    await draw(props);
    await userEvent.setup().press(screen.getByRole("button", { name: "Disconnect chat.example" }));
    expect(lastAlert()[0]).toBe("Disconnect chat.example?");
    await press("Disconnect");
    await waitFor(() => expect(props.onDisconnect).toHaveBeenCalledWith(APPROVED));
    expect(props.onNotify).not.toHaveBeenCalled();
  });

  it("has no actions for a disconnected app", async () => {
    const { props } = setup();
    await draw(props);
    expect(screen.queryByTestId(`approve-app-${DISCONNECTED}`)).toBeNull();
    expect(screen.queryByTestId(`disconnect-app-${DISCONNECTED}`)).toBeNull();
  });

  it("holds back Approve while nothing is shared, pointing at What AI can use", async () => {
    const { props } = setup(dataOf(mcpConnectedAppsStates.nothingShared));
    await draw(props);
    expect(screen.getByRole("button", { name: "Approve Claude" })).toBeDisabled();
    await userEvent.setup().press(screen.getByTestId("connected-apps-go-to-data-access"));
    expect(props.onGoToDataAccess).toHaveBeenCalledTimes(1);
  });

  it("shows the safe message of a failed action", async () => {
    const { props } = setup(dataOf(mcpConnectedAppsStates.failed));
    await draw(props);
    expect(
      screen.getByText("The app could not be disconnected. Try again in a moment."),
    ).toBeOnTheScreen();
  });
});
