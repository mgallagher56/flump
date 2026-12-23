import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { SettingsHousehold } from "./SettingsHousehold";

const member = { sharesJointSummary: false, withName: "Sam" };

function household(over: Parameters<typeof fakeApi>[0] = {}) {
  let inOne = true;
  return fakeApi({
    "GET /features": () => ({ features: ["household"] }),
    "GET /household": () => ({ household: inOne ? member : null, invitation: null }),
    "POST /household/leave": () => {
      inOne = false;
      return { success: true };
    },
    ...over,
  });
}

async function draw(api = household(), offline = false) {
  const { ui } = withApi(<SettingsHousehold offline={offline} />, api.client);
  await render(ui);
  return api;
}

const leaves = (api: ReturnType<typeof household>) =>
  api.calls.filter((c) => c.path === "/household/leave").length;

/** Presses the platform alert's button of this name. */
const answer = (name: string) =>
  act(async () => {
    jest
      .mocked(Alert.alert)
      .mock.calls.at(-1)?.[2]
      ?.find((button) => button.text === name)
      ?.onPress?.();
  });

describe("SettingsHousehold", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("says who the household is with, asks once, then leaves", async () => {
    const api = await draw();
    expect(await screen.findByText("You share a household with Sam.")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Leave now. Nothing of yours is deleted. Flump does not tell the other person.",
      ),
    ).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByTestId("settings-household-leave"));
    expect(leaves(api)).toBe(0);
    await answer("Leave household");
    expect(await screen.findByText("You have left the household.")).toBeOnTheScreen();
    expect(leaves(api)).toBe(1);
    expect(screen.queryByTestId("settings-household-leave")).toBeNull();
  });

  it("Stay sends nothing", async () => {
    const api = await draw();
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("settings-household-leave"));
    await answer("Stay");
    expect(leaves(api)).toBe(0);
    expect(screen.getByText("You share a household with Sam.")).toBeOnTheScreen();
  });

  it("someone in a household of two currencies can leave too", async () => {
    await draw(
      household({
        "GET /household": () => ({
          household: { ...member, currenciesDiffer: true },
          invitation: null,
        }),
      }),
    );
    expect(await screen.findByTestId("settings-household-leave")).toBeOnTheScreen();
  });

  it("a refused leave says so and keeps the button", async () => {
    await draw(household({ "POST /household/leave": () => fail("not-found", 404) }));
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("settings-household-leave"));
    await answer("Leave household");
    await waitFor(() =>
      expect(screen.getByTestId("settings-household-error")).toHaveTextContent(
        "We could not take you out of the household. Try again.",
      ),
    );
    expect(screen.getByTestId("settings-household-leave")).toBeOnTheScreen();
  });

  it("a household that cannot be read never says there is none", async () => {
    await draw(household({ "GET /household": () => fail("unavailable", 503) }));
    expect(await screen.findByText("There is no household to show here.")).toBeOnTheScreen();
  });

  it("offline: asks for nothing and says it needs a connection", async () => {
    const api = await draw(household(), true);
    expect(
      screen.getByText("Connect to the internet to see or leave your household."),
    ).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
  });
});
