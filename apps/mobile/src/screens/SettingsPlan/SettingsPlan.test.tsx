import type { EntitlementsResponse } from "@flump/api-contract";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ScrollView, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SettingsPlan } from "./SettingsPlan";

const FREE = { plus: false, until: null, source: null, shared: false };
const PLUS = { ...FREE, plus: true };
const planApi = (entitlements: () => EntitlementsResponse, features: ReadonlyArray<string>) =>
  fakeApi({
    "GET /features": () => ({ features }),
    "GET /me/entitlements": entitlements,
    "GET /user-profile": () => ({ employmentType: "self-employed" }),
  });
jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));
/** The words of what a screen reader was last taken to. */
const focused = () => {
  const view = jest.mocked(focusScreenReader).mock.lastCall?.[0];
  return view && "props" in view ? view.props : null;
};

/** The page's parts in the order they are drawn. */
const ids = () =>
  Array.from(
    JSON.stringify(screen.toJSON()).matchAll(
      /"testID":"(plus-hero|plus-benefits|plus-compare|settings-plan)"/g,
    ),
    ([, id]) => id,
  );

const pay = (_plan: EntitlementsResponse, onPaying: () => void) => (
  <Button label="Pay" onPress={onPaying} />
);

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

  describe("what Flump Plus adds", () => {
    it("comes before the plan for somebody without it, and every button goes to the plan", async () => {
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      const api = planApi(() => FREE, ["plus", "homeCharts", "connectAi"]);
      await render(withApi(<SettingsPlan offline={false} canBuy />, api.client).ui);
      await screen.findByTestId("plus-hero");
      expect(ids()).toEqual(["plus-hero", "plus-benefits", "plus-compare", "settings-plan"]);
      await fireEvent(screen.getByTestId("settings-plan-place"), "layout", {
        nativeEvent: { layout: { x: 0, y: 2400, width: 320, height: 200 } },
      });
      const buttons = screen.getAllByRole("button", { name: "Get Flump Plus" });
      // The opening, charts, Connect AI and the comparison.
      expect(buttons).toHaveLength(4);
      for (const button of buttons) {
        scrollTo.mockClear();
        await fireEvent.press(button);
        expect(scrollTo).toHaveBeenCalledWith({ y: 2400, animated: false });
        expect(focused()).toMatchObject({ children: "Your plan" });
      }
      scrollTo.mockRestore();
    });

    it.each([
      ["on", ["debt"], true],
      ["off", ["pension"], false],
    ])("names a chart whose area this person has %s", async (_is, enabledPages, isNamed) => {
      const api = fakeApi({
        "GET /features": () => ({ features: ["plus", "homeCharts", "debt"] }),
        "GET /me/entitlements": () => FREE,
        "GET /user-profile": () => ({ enabledPages }),
      });
      await render(withApi(<SettingsPlan offline={false} canBuy />, api.client).ui);
      await screen.findByTestId("plus-charts");
      expect(JSON.stringify(screen.toJSON()).includes("Debt countdown")).toBe(isNamed);
    });

    it("puts work first for somebody who works for themselves", async () => {
      const api = planApi(() => FREE, ["plus", "homeCharts", "workLog"]);
      await render(withApi(<SettingsPlan offline={false} canBuy />, api.client).ui);
      await screen.findByTestId("plus-work");
      const page = JSON.stringify(screen.toJSON());
      expect(page.indexOf('"plus-work"')).toBeLessThan(page.indexOf('"plus-charts"'));
    });

    it("stops offering Plus once the store has a payment in hand", async () => {
      const api = planApi(() => FREE, ["plus", "plans"]);
      await render(
        withApi(<SettingsPlan offline={false} canBuy planAction={pay} />, api.client).ui,
      );
      await screen.findByTestId("plus-hero");
      expect(screen.getAllByRole("button", { name: "Get Flump Plus" })).toHaveLength(3);
      await fireEvent.press(screen.getByRole("button", { name: "Pay" }));
      expect(screen.queryByRole("button", { name: "Get Flump Plus" })).toBeNull();
      expect(ids()[0]).toBe("plus-hero");
    });

    it("comes after the plan, with nothing to buy, for somebody who has it", async () => {
      const api = planApi(() => PLUS, ["plus", "plans"]);
      await render(withApi(<SettingsPlan offline={false} canBuy />, api.client).ui);
      await screen.findByTestId("plus-hero");
      expect(ids()).toEqual(["settings-plan", "plus-hero", "plus-benefits", "plus-compare"]);
      expect(screen.queryByRole("button", { name: "Get Flump Plus" })).toBeNull();
    });

    it("moves the plan to the top once it is bought", async () => {
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      let bought = false;
      const api = planApi(() => (bought ? PLUS : FREE), ["plus", "plans"]);
      const { ui, queryClient } = withApi(<SettingsPlan offline={false} canBuy />, api.client);
      await render(ui);
      await screen.findByTestId("plus-hero");
      scrollTo.mockClear();
      jest.mocked(focusScreenReader).mockClear();
      bought = true;
      await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.entitlements() }));
      await waitFor(() => expect(ids()[0]).toBe("settings-plan"));
      expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
      expect(focused()).toMatchObject({ children: "Your plan" });
      scrollTo.mockRestore();
    });

    it.each([
      ["in a build that cannot sell it", false, ["plus", "plans"]],
      ["while everything it adds is closed", true, ["plus"]],
    ])("is left out %s", async (_when, canBuy, features) => {
      const api = planApi(() => FREE, features);
      await render(withApi(<SettingsPlan offline={false} canBuy={canBuy} />, api.client).ui);
      await screen.findByTestId("settings-plan-name");
      expect(ids()).toEqual(["settings-plan"]);
    });

    it("is left out when the switches could not be read", async () => {
      const api = fakeApi({
        "GET /features": () => fail("client", 400),
        "GET /me/entitlements": () => FREE,
      });
      await render(withApi(<SettingsPlan offline={false} canBuy />, api.client).ui);
      await screen.findByTestId("settings-plan-name");
      expect(ids()).toEqual(["settings-plan"]);
    });
  });
});
