import { UpdateHouseholdSharedAccountRequest } from "@flump/api-contract";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Alert } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SettingsHousehold } from "./SettingsHousehold";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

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

const account = (id: string, name: string) => ({
  id,
  name,
  type: "Saving",
  balance: 10,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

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
    let down = true;
    await draw(
      household({
        "GET /household": () =>
          down ? fail("unavailable", 503) : { household: member, invitation: null },
      }),
    );
    expect(await screen.findByTestId("settings-household-error")).toHaveTextContent(
      "We could not load your household. Try again.",
    );
    expect(screen.queryByText("There is no household to show here.")).toBeNull();
    down = false;
    await userEvent.setup().press(screen.getByTestId("settings-household-retry"));
    expect(await screen.findByTestId("settings-household-leave")).toBeOnTheScreen();
  });

  it("no reply to a leave: says so whatever is read later, and only a confirmed leave says they have left", async () => {
    let answers: "member" | "down" | "off" | "back" = "member";
    const { ui, queryClient } = withApi(
      <SettingsHousehold offline={false} />,
      household({
        "GET /household": () => {
          if (answers === "down") {
            return fail("unavailable", 503);
          }
          return answers === "off"
            ? fail("not-found", 404)
            : { household: member, invitation: null };
        },
        "POST /household/leave": () => {
          if (answers === "back") {
            return { success: true };
          }
          answers = "down";
          return fail("unavailable", 503);
        },
      }).client,
    );
    await render(ui);
    await userEvent.setup().press(await screen.findByTestId("settings-household-leave"));
    await answer("Leave household");
    const unconfirmed = "We could not check whether you have left. Try again.";
    await waitFor(() =>
      expect(screen.getByTestId("settings-household-error")).toHaveTextContent(unconfirmed),
    );
    // As on coming back to the app: the read fails again, and the message stays.
    await act(async () => queryClient.invalidateQueries());
    expect(await screen.findByTestId("settings-household-retry")).toBeOnTheScreen();
    expect(screen.getByTestId("settings-household-error")).toHaveTextContent(unconfirmed);
    // Households switched off on the server: no membership is read, which proves nothing.
    answers = "off";
    await act(async () => queryClient.invalidateQueries());
    expect(screen.getByTestId("settings-household-error")).toHaveTextContent(unconfirmed);
    expect(screen.queryByText("You have left the household.")).toBeNull();
    // Try again sends the leave again, and the server's answer settles it.
    answers = "back";
    await userEvent.setup().press(screen.getByTestId("settings-household-retry"));
    expect(await screen.findByText("You have left the household.")).toBeOnTheScreen();
  });

  it("iOS reads out that the person has left, as a live line reaches Android alone", async () => {
    const spoken = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await draw();
    await userEvent.setup().press(await screen.findByTestId("settings-household-leave"));
    await answer("Leave household");
    await waitFor(() => expect(spoken).toHaveBeenCalledWith("You have left the household."));
  });

  describe("the accounts they share", () => {
    const ISA = "11111111-1111-4111-8111-111111111111";
    const BILLS = "22222222-2222-4222-8222-222222222222";
    /** A server that keeps which of the two accounts are shared. */
    const sharing = (over: Parameters<typeof fakeApi>[0] = {}) => {
      let shared = [ISA, BILLS];
      return household({
        "GET /household": () => ({
          household: { ...member, sharedAccountIds: shared },
          invitation: null,
        }),
        "GET /accounts": () => [
          account(ISA, "Rainy day"),
          account(BILLS, "Bills"),
          account("33333333-3333-4333-8333-333333333333", "Private one"),
        ],
        "POST /household/shared-accounts": (body) => {
          const { accountId } = UpdateHouseholdSharedAccountRequest.parse(body);
          shared = shared.filter((id) => id !== accountId);
          return { accountId, shared: false };
        },
        ...over,
      });
    };
    const stopIsa = async () => {
      await userEvent.setup().press(await screen.findByTestId(`settings-household-stop-${ISA}`));
    };

    it("stops sharing one at once, with no second question, and leaves the other", async () => {
      const api = await draw(sharing());
      expect(await screen.findByText("Rainy day")).toBeOnTheScreen();
      expect(screen.queryByText("Private one")).toBeNull();
      expect(screen.getByRole("button", { name: "Stop sharing Rainy day" })).toBeOnTheScreen();
      await stopIsa();
      expect(await screen.findByText("You have stopped sharing Rainy day.")).toBeOnTheScreen();
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(api.calls.filter((c) => c.path === "/household/shared-accounts")).toEqual([
        expect.objectContaining({ body: { accountId: ISA, shared: false } }),
      ]);
      expect(screen.queryByTestId(`settings-household-stop-${ISA}`)).toBeNull();
      expect(screen.getByTestId(`settings-household-stop-${BILLS}`)).toBeOnTheScreen();
    });

    it("refused: says so and keeps the button", async () => {
      await draw(sharing({ "POST /household/shared-accounts": () => fail("not-found", 404) }));
      await stopIsa();
      expect(await screen.findByTestId("settings-household-stop-error")).toHaveTextContent(
        "We could not stop sharing Rainy day. Try again.",
      );
      expect(screen.getByTestId(`settings-household-stop-${ISA}`)).toBeOnTheScreen();
    });

    it("no reply: never says nothing changed, and a stop that landed after all counts", async () => {
      await draw(sharing({ "POST /household/shared-accounts": () => fail("unavailable", 503) }));
      await stopIsa();
      expect(await screen.findByTestId("settings-household-stop-error")).toHaveTextContent(
        "We could not check whether you still share Rainy day. Try again.",
      );
      await screen.unmount();
      let landed = false;
      await draw(
        sharing({
          "GET /household": () => ({
            household: { ...member, sharedAccountIds: landed ? [BILLS] : [ISA, BILLS] },
            invitation: null,
          }),
          "POST /household/shared-accounts": () => {
            landed = true;
            return fail("unavailable", 503);
          },
        }),
      );
      await stopIsa();
      expect(await screen.findByText("You have stopped sharing Rainy day.")).toBeOnTheScreen();
      expect(screen.queryByTestId("settings-household-stop-error")).toBeNull();
    });

    it("says when they share none, and shows no list when the server does not say", async () => {
      await draw(
        household({
          "GET /household": () => ({
            household: { ...member, sharedAccountIds: [] },
            invitation: null,
          }),
          "GET /accounts": () => [],
        }),
      );
      expect(await screen.findByText("You do not share any accounts.")).toBeOnTheScreen();
      await screen.unmount();
      await draw();
      expect(await screen.findByTestId("settings-household-leave")).toBeOnTheScreen();
      expect(screen.queryByText("Accounts you share")).toBeNull();
    });

    it("names that cannot be read never stop someone stopping; each is numbered, and Try again reads them", async () => {
      let down = true;
      await draw(
        sharing({
          "GET /accounts": () =>
            down ? fail("client", 400) : [account(ISA, "Rainy day"), account(BILLS, "Bills")],
        }),
      );
      expect(await screen.findByTestId("settings-household-accounts-error")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Stop sharing Account 2" })).toBeOnTheScreen();
      await stopIsa();
      expect(await screen.findByText("You have stopped sharing Account 1.")).toBeOnTheScreen();
      // The one left keeps its number.
      expect(screen.getByRole("button", { name: "Stop sharing Account 2" })).toBeOnTheScreen();
      down = false;
      await userEvent.setup().press(screen.getByTestId("settings-household-accounts-retry"));
      expect(await screen.findByText("Bills")).toBeOnTheScreen();
    });

    it("the screen reader goes to what was stopped, as its button has gone", async () => {
      jest.mocked(focusScreenReader).mockClear();
      await draw(sharing());
      await stopIsa();
      await screen.findByText("You have stopped sharing Rainy day.");
      expect(focusScreenReader).toHaveBeenCalledTimes(1);
      expect(focusScreenReader).toHaveBeenCalledWith(expect.anything());
    });
  });

  it("offline: asks for nothing and says it needs a connection", async () => {
    const api = await draw(household(), true);
    expect(
      screen.getByText("Connect to the internet to see or leave your household."),
    ).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
  });
});
