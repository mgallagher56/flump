import { act, render, screen, waitFor } from "@testing-library/react-native";
import { View } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { SettingsPlan } from "./SettingsPlan";

describe("SettingsPlan", () => {
  beforeEach(() => jest.useRealTimers());

  describe("Your plan (Flump Plus)", () => {
    it("shows the plan from GET /me/entitlements while plus is open", async () => {
      const api = fakeApi({
        "GET /features": () => ({ features: ["plus"] }),
        "GET /me/entitlements": () => ({
          plus: true,
          until: "2027-01-16T10:00:00.000Z",
          source: "stripe",
          shared: false,
        }),
      });
      const { ui } = withApi(<SettingsPlan offline={false} />, api.client);
      await render(ui);
      await waitFor(() =>
        expect(screen.getByTestId("settings-plan-name")).toHaveTextContent("Flump Plus"),
      );
      expect(screen.getByTestId("settings-plan-status")).toHaveTextContent(
        "Paid until 16 January 2027",
      );
      expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
    });

    it("draws the caller's action slot under the plan", async () => {
      const api = fakeApi({
        "GET /features": () => ({ features: ["plus"] }),
        "GET /me/entitlements": () => ({ plus: false, until: null, source: null, shared: false }),
      });
      const { ui } = withApi(
        <SettingsPlan
          offline={false}

          planAction={() => <View testID="plan-slot" />}
        />,
        api.client,
      );
      await render(ui);
      await waitFor(() =>
        expect(screen.getByTestId("settings-plan-name")).toHaveTextContent("Flump"),
      );
      expect(screen.getByTestId("plan-slot")).toBeOnTheScreen();
    });

    it("says the plan could not be loaded when the read fails", async () => {
      const api = fakeApi({
        "GET /features": () => ({ features: ["plus"] }),
        // An older backend with no plan route: not retried, so the line shows at once.
        "GET /me/entitlements": () => fail("not-found", 404),
      });
      const { ui } = withApi(<SettingsPlan offline={false} />, api.client);
      await render(ui);
      await waitFor(() =>
        expect(screen.getByTestId("settings-plan-unavailable")).toBeOnTheScreen(),
      );
    });

    it("leaves the plan out, and never reads it, while the plus area is closed", async () => {
      const api = fakeApi({
        "GET /features": () => ({ features: [] }),
        "GET /me/entitlements": () => ({ plus: false, until: null, source: null, shared: false }),
      });
      const { ui } = withApi(<SettingsPlan offline={false} />, api.client);
      await render(ui);
      await waitFor(() => expect(api.calls.some((c) => c.path === "/features")).toBe(true));
      await act(async () => {});
      expect(screen.queryByTestId("settings-plan")).toBeNull();
      expect(api.calls.some((c) => c.path === "/me/entitlements")).toBe(false);
    });

    it("offline says the plan needs a connection and reads nothing", async () => {
      const api = fakeApi({});
      const { ui } = withApi(<SettingsPlan offline />, api.client);
      await render(ui);
      await act(async () => {});
      expect(screen.getByTestId("settings-plan-offline")).toHaveTextContent(
        "Seeing your plan needs a connection.",
      );
      expect(api.request).not.toHaveBeenCalled();
    });
  });

  it("shows somebody their place on a plan for two while it is off sale, and reads nothing offline", async () => {
    const api = fakeApi({
      "GET /features": () => ({ features: ["plus"] }),
      "GET /me/entitlements": () => ({ plus: true, until: null, source: null, shared: true }),
      "GET /plus-sharing": () => ({
        paysForTwo: false,
        canMoveTo: [],
        secondPerson: null,
        invitation: null,
        paidForByOther: { endsAt: null },
      }),
    });
    const { ui } = withApi(<SettingsPlan offline={false} />, api.client);
    await render(ui);
    expect(await screen.findByRole("button", { name: "Leave their plan" })).toBeOnTheScreen();
    expect(screen.getByTestId("settings-plan-status")).toHaveTextContent(
      "Somebody else pays for it",
    );

    const offline = fakeApi({});
    await render(withApi(<SettingsPlan offline />, offline.client).ui);
    expect(offline.calls).toEqual([]);
  });

  it.each([
    ["to somebody whose Plus is from one", ["plus"], true, true],
    ["while it is on sale", ["plus", "plusForTwo"], false, true],
    ["to nobody else", ["plus"], false, false],
  ])("says a plan for two could not be loaded %s", async (_who, features, shared, said) => {
    const api = fakeApi({
      "GET /features": () => ({ features }),
      "GET /me/entitlements": () => ({ plus: shared, until: null, source: null, shared }),
      "GET /plus-sharing": () => fail("client", 400),
    });
    await render(withApi(<SettingsPlan offline={false} />, api.client).ui);
    await screen.findByTestId("settings-plan-name");
    expect(api.calls.some((c) => c.path === "/plus-sharing")).toBe(true);
    await waitFor(() =>
      expect(screen.queryByTestId("plus-for-two-unavailable") !== null).toBe(said),
    );
  });
});
