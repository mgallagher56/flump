import type { EntitlementsResponse } from "@flump/api-contract";
import { FREE_PLAN_LIMITS } from "@flump/business-details";
import { storeRenewalLine } from "@flump/copy/plan";
import { plusBenefitsOn } from "@flump/copy/plusBenefits";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { useEntitlements } from "../../data/entitlements";
import { fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import type { PlusPurchases, PurchaseOutcome } from "../../features/plus/plusPurchases";
import { usePlusPurchaseWith } from "../../features/plus/usePlusPurchase";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanAction, STORE_SUBSCRIPTIONS_URL } from "./PlanAction";
import type { PlanActionProps, PlanPackage } from "./PlanAction";
import {
  annualPackage as annual,
  monthlyPackage as monthly,
  packagesForTwo,
  planActionStates as states,
  storePackages,
} from "./PlanAction.states";

const ORIGIN = "https://site.test.invalid";
const FREE: EntitlementsResponse = { plus: false, until: null, source: null, shared: false };
const PLUS: EntitlementsResponse = {
  plus: true,
  until: "2027-12-20T10:00:00.000Z",
  source: "app_store",
  shared: false,
};

function fakePlus(overrides: Partial<PlusPurchases<PlanPackage>> = {}) {
  return {
    isAvailable: jest.fn(() => true),
    signIn: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
    getPackages: jest.fn(async () => storePackages),
    purchase: jest.fn(async (): Promise<PurchaseOutcome> => ({ kind: "purchased" })),
    restorePurchases: jest.fn(async () => true),
    ...overrides,
  } satisfies PlusPurchases<PlanPackage>;
}

/** A store sheet left open by a test, closed when the test calls `finish`. */
interface OpenStoreSheet {
  finish?: (outcome: PurchaseOutcome) => void;
}

/** The app's wiring in small: the plan from the entitlements query, the store from the hook. */
function Wired({ plus }: { plus: PlusPurchases<PlanPackage> }) {
  const entitlements = useEntitlements();
  const store = usePlusPurchaseWith(plus);
  return entitlements.data ? (
    <PlanAction
      entitlements={entitlements.data}
      marketingOrigin={ORIGIN}
      benefits={states.free.benefits}
      store={store}
      os="ios"
    />
  ) : null;
}

/** The first read says Flump; each read after it answers from `afterwards`. */
async function showWired(plus: PlusPurchases<PlanPackage>, afterwards: FakeRoute = () => PLUS) {
  let reads = 0;
  const api = fakeApi({
    "GET /me/entitlements": (...args) => (reads++ === 0 ? FREE : afterwards(...args)),
  });
  const queryClient = testQueryClient();
  await render(withApi(<Wired plus={plus} />, api.client, queryClient).ui);
  await userEvent.setup().press(await screen.findByRole("button", { name: "See plans" }));
  await screen.findByRole("button", { name: "Buy Flump Plus annual" });
  return { queryClient, reads: () => reads };
}

/** "Your plan" as it opens on Flump, before "See plans" is pressed. */
async function showUnasked(plus: PlusPurchases<PlanPackage>) {
  const api = fakeApi({ "GET /me/entitlements": () => FREE });
  await render(withApi(<Wired plus={plus} />, api.client, testQueryClient()).ui);
  await screen.findByRole("button", { name: "See plans" });
}

async function show(props: PlanActionProps) {
  await render(
    <ThemeProvider scheme="light">
      <PlanAction {...props} />
    </ThemeProvider>,
  );
}

describe("PlanAction", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    // The preset's Linking.openURL is a shared mock: spyOn on it keeps its calls between tests.
    jest.clearAllMocks();
  });

  describe("on Flump with the store set up", () => {
    it("asks the store for nothing until See plans is pressed", async () => {
      const plus = fakePlus();
      await showUnasked(plus);
      const seePlans = screen.getByRole("button", { name: "See plans" });
      expect(screen.getByRole("button", { name: "Restore purchases" })).toBeEnabled();
      expect(screen.queryByRole("button", { name: /^Buy/ })).toBeNull();
      expect(plus.getPackages).not.toHaveBeenCalled();
      await userEvent.setup().press(seePlans);
      await screen.findByRole("button", { name: "Buy Flump Plus annual" });
      expect(plus.getPackages).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("button", { name: "See plans" })).toBeNull();
    });

    it("lists the two plans at the store's prices, in web's order, with a buy button each", async () => {
      await show(states.free);
      expect(screen.getByTestId("plan-action-monthly-price")).toHaveTextContent("£4.99 a month");
      expect(screen.getByTestId("plan-action-annual-price")).toHaveTextContent("£44.99 a year");
      const buttons = screen.getAllByRole("button");
      expect(buttons).toHaveLength(3);
      expect(buttons[0]).toHaveAccessibleName("Buy Flump Plus monthly");
      expect(buttons[1]).toHaveAccessibleName("Buy Flump Plus annual");
      expect(buttons[2]).toHaveAccessibleName("Restore purchases");
    });

    it.each([
      ["ios", "the App Store"],
      ["android", "Google Play"],
    ])(
      "on %s says what Plus adds and how it renews, above the plans, with the terms under them",
      async (os, store) => {
        const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
        await show({ ...states.free, marketingOrigin: ORIGIN, os });
        expect(screen.getByRole("header", { name: "What Plus adds" })).toBeOnTheScreen();
        expect(
          screen.getByText(
            `No monthly limit on issuing invoices. On the free plan you can issue ${FREE_PLAN_LIMITS.invoicesPerMonth} a month.`,
          ),
        ).toBeOnTheScreen();
        expect(screen.getByTestId("plan-action-renewal")).toHaveTextContent(
          storeRenewalLine(os === "ios" ? "ios" : "android"),
        );
        expect(screen.getByTestId("plan-action-renewal")).toHaveTextContent(new RegExp(store));
        const user = userEvent.setup();
        for (const link of screen.getAllByRole("link")) {
          await user.press(link);
        }
        expect(open.mock.calls).toEqual([[`${ORIGIN}/privacy?app=1`], [`${ORIGIN}/terms?app=1`]]);
        // The renewal terms are read before the first price.
        const tree = JSON.stringify(screen.toJSON());
        expect(tree.indexOf("plan-action-renewal")).toBeLessThan(
          tree.indexOf("plan-action-monthly"),
        );
      },
    );

    it("names only what Plus adds for this person", async () => {
      await show(states.free);
      expect(screen.getByText(/invoices/)).toBeOnTheScreen();
      expect(screen.getByText(/tax receipts/)).toBeOnTheScreen();
      expect(screen.queryByText(/AI|[Cc]harts|saved plans/)).toBeNull();
      await show(states.everythingOpen);
      expect(screen.getByText(/^Your own charts on Home/)).toBeOnTheScreen();
      expect(screen.getByText("Up to 100 saved plans. The free plan saves one.")).toBeOnTheScreen();
      expect(screen.getByText(/^Connect AI:/)).toBeOnTheScreen();
      expect(screen.getByText(/AI answers a month/)).toBeOnTheScreen();
    });

    it("offers no plans while everything Plus adds is closed", async () => {
      await show({ ...states.free, benefits: plusBenefitsOn(() => false, { country: "GB" }) });
      expect(screen.queryByRole("button", { name: /Buy Flump Plus|See plans/ })).toBeNull();
      expect(screen.getByRole("button", { name: "Restore purchases" })).toBeOnTheScreen();
    });

    it.each([
      ["pending", 1],
      ["purchased", 1],
      ["cancelled", 0],
    ] as const)("tells the page of a payment in hand (%s)", async (kind, times) => {
      const onPaying = jest.fn();
      const purchase = jest.fn(async (): Promise<PurchaseOutcome> => ({ kind }));
      await show({ ...states.free, onPaying, store: { ...states.free.store, purchase } });
      await fireEvent.press(screen.getByRole("button", { name: "Buy Flump Plus monthly" }));
      await waitFor(() => expect(purchase).toHaveBeenCalled());
      expect(onPaying).toHaveBeenCalledTimes(times);
    });

    it("shows only the plans the store offers and never invents a price", async () => {
      await show({ ...states.free, store: { ...states.free.store, packages: [annual] } });
      expect(screen.getByTestId("plan-action-annual-price")).toHaveTextContent("£44.99 a year");
      expect(screen.queryByTestId("plan-action-monthly")).toBeNull();
      expect(screen.getByRole("button", { name: "Restore purchases" })).toBeOnTheScreen();
    });

    it("shows no lifetime plan even if the store's offering still has one (owner, 22 December 2026)", async () => {
      const lifetime = {
        identifier: "$rc_lifetime",
        packageType: "LIFETIME",
        product: { priceString: "£149.00" },
      };
      await show({ ...states.free, store: { ...states.free.store, packages: [annual, lifetime] } });
      expect(screen.getAllByRole("button")).toHaveLength(2);
      expect(screen.queryByText(/£149/)).toBeNull();
    });

    it("says it is loading, with no plans, while the store is read", async () => {
      await show(states.loading);
      expect(screen.getByTestId("plan-action-loading")).toHaveTextContent("Loading plans…");
      expect(screen.queryByRole("button", { name: /^Buy/ })).toBeNull();
    });

    it("says the plans did not load and Try again reads the store again", async () => {
      const reload = jest.fn();
      await show({ ...states.loadFailed, store: { ...states.loadFailed.store, reload } });
      expect(screen.getByTestId("plan-action-load-failed")).toHaveTextContent(
        "We could not load the plans from the store. Nothing has changed. Try again.",
      );
      await userEvent.setup().press(screen.getByRole("button", { name: "Try again" }));
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it("never shows an empty list: a store with no plans for sale can be asked again", async () => {
      const getPackages = jest
        .fn(async (): Promise<ReadonlyArray<PlanPackage>> => storePackages)
        .mockResolvedValueOnce([]);
      const plus = fakePlus({ getPackages });
      await showUnasked(plus);
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "See plans" }));
      expect(await screen.findByTestId("plan-action-load-failed")).toBeOnTheScreen();
      await user.press(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByRole("button", { name: "Buy Flump Plus annual" })).toBeEnabled();
    });

    it("keeps Try again after a restore that follows a failed load", async () => {
      const getPackages = jest.fn(async () => {
        throw new Error("offline");
      });
      const plus = fakePlus({ getPackages, restorePurchases: jest.fn(async () => false) });
      await showUnasked(plus);
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "See plans" }));
      await screen.findByTestId("plan-action-load-failed");
      await user.press(screen.getByRole("button", { name: "Restore purchases" }));
      expect(await screen.findByTestId("plan-action-problem")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    });

    it("restores without reading the plans, which stay a press away", async () => {
      const plus = fakePlus({ restorePurchases: jest.fn(async () => false) });
      await showUnasked(plus);
      await userEvent.setup().press(screen.getByRole("button", { name: "Restore purchases" }));
      expect(plus.restorePurchases).toHaveBeenCalledTimes(1);
      expect(plus.getPackages).not.toHaveBeenCalled();
      expect(screen.getByTestId("plan-action-problem")).toBeOnTheScreen();
      await userEvent.setup().press(screen.getByRole("button", { name: "See plans" }));
      expect(await screen.findByRole("button", { name: "Buy Flump Plus annual" })).toBeEnabled();
      expect(screen.queryByTestId("plan-action-problem")).toBeNull();
    });

    it("leaves a screen reader where it is when plans arrive after Restore was pressed", async () => {
      const focused = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      const store = Promise.withResolvers<ReadonlyArray<PlanPackage>>();
      const getPackages = jest.fn(() => store.promise);
      await showUnasked(fakePlus({ getPackages, restorePurchases: jest.fn(async () => false) }));
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "See plans" }));
      await user.press(screen.getByRole("button", { name: "Restore purchases" }));
      await act(async () => store.resolve(storePackages));
      expect(await screen.findByRole("button", { name: "Buy Flump Plus annual" })).toBeEnabled();
      expect(focused).not.toHaveBeenCalled();
    });

    it("tells a screen reader of the wait and then takes it to what Plus adds", async () => {
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
      const focused = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      await showUnasked(fakePlus());
      expect(focused).not.toHaveBeenCalled();
      await userEvent.setup().press(screen.getByRole("button", { name: "See plans" }));
      await screen.findByRole("button", { name: "Buy Flump Plus annual" });
      expect(announce).toHaveBeenCalledWith("Loading plans…");
      expect(focused).toHaveBeenCalledTimes(1);
      expect(focused).toHaveBeenCalledWith(
        expect.objectContaining({
          props: expect.objectContaining({ children: "What Plus adds" }),
        }),
        "focus",
      );
    });

    it("buys the plan pressed, reads the plan again and then offers the store's page", async () => {
      const plus = fakePlus();
      const { queryClient, reads } = await showWired(plus);
      await userEvent.setup().press(screen.getByRole("button", { name: "Buy Flump Plus annual" }));
      expect(plus.purchase).toHaveBeenCalledTimes(1);
      expect(plus.purchase).toHaveBeenCalledWith(annual);
      await screen.findByRole("link", { name: "Manage or cancel your plan in the App Store" });
      expect(reads()).toBeGreaterThan(1);
      expect(queryClient.getQueryData(queryKeys.entitlements())).toEqual(PLUS);
      expect(screen.queryByRole("button", { name: /^Buy/ })).toBeNull();
    });

    it("says the payment was taken when the plan has not changed yet, and Check again reads it", async () => {
      const plus = fakePlus();
      const { reads } = await showWired(plus, () => FREE);
      await userEvent.setup().press(screen.getByRole("button", { name: "Buy Flump Plus monthly" }));
      expect(plus.purchase).toHaveBeenCalledWith(monthly);
      expect(await screen.findByTestId("plan-action-notice")).toHaveTextContent(
        "The store took your payment. Your plan can take a moment to change here.",
      );
      const before = reads();
      expect(before).toBeGreaterThan(1);
      await userEvent.setup().press(screen.getByRole("button", { name: "Check again" }));
      await waitFor(() => expect(reads()).toBeGreaterThan(before));
    });

    it("says a pending payment is waiting on the store, without reading the plan again", async () => {
      const plus = fakePlus({ purchase: jest.fn(async () => ({ kind: "pending" }) as const) });
      const { reads } = await showWired(plus);
      await userEvent.setup().press(screen.getByRole("button", { name: "Buy Flump Plus annual" }));
      expect(await screen.findByTestId("plan-action-notice")).toHaveTextContent(
        "The store is still working on your payment. Your plan changes here once it goes through.",
      );
      expect(screen.queryByTestId("plan-action-problem")).toBeNull();
      // A second buy button now could start a second subscription.
      expect(screen.queryByRole("button", { name: /^Buy/ })).toBeNull();
      expect(reads()).toBe(1);
      await userEvent.setup().press(screen.getByRole("button", { name: "Restore purchases" }));
      await waitFor(() => expect(plus.restorePurchases).toHaveBeenCalled());
      expect(screen.queryByRole("button", { name: /^Buy/ })).toBeNull();
    });

    it("shows nothing new when the person closes the store sheet", async () => {
      const plus = fakePlus({ purchase: jest.fn(async () => ({ kind: "cancelled" }) as const) });
      const { reads } = await showWired(plus);
      await userEvent.setup().press(screen.getByRole("button", { name: "Buy Flump Plus annual" }));
      expect(plus.purchase).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("plan-action-problem")).toBeNull();
      expect(screen.queryByTestId("plan-action-notice")).toBeNull();
      expect(screen.getByRole("button", { name: "Buy Flump Plus annual" })).toBeOnTheScreen();
      expect(reads()).toBe(1);
    });

    it("says a failed purchase did not go through", async () => {
      const plus = fakePlus({ purchase: jest.fn(async () => ({ kind: "failed" }) as const) });
      await showWired(plus);
      await userEvent.setup().press(screen.getByRole("button", { name: "Buy Flump Plus annual" }));
      expect(await screen.findByTestId("plan-action-problem")).toHaveTextContent(
        "The store did not take the payment. Nothing has changed. Try again.",
      );
      expect(screen.queryByTestId("plan-action-notice")).toBeNull();
    });

    it("says the store is not ready when it refuses to buy yet, and clears it on the next try", async () => {
      const purchase = jest
        .fn(async (): Promise<PurchaseOutcome> => ({ kind: "cancelled" }))
        .mockResolvedValueOnce({ kind: "unavailable" });
      const plus = fakePlus({ purchase });
      const { reads } = await showWired(plus);
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "Buy Flump Plus annual" }));
      expect(await screen.findByTestId("plan-action-problem")).toHaveTextContent(
        "The store is not ready. Try again in a moment.",
      );
      expect(screen.queryByTestId("plan-action-notice")).toBeNull();
      expect(reads()).toBe(1);
      await user.press(screen.getByRole("button", { name: "Buy Flump Plus annual" }));
      await waitFor(() => expect(screen.queryByTestId("plan-action-problem")).toBeNull());
      expect(purchase).toHaveBeenCalledTimes(2);
    });

    it("marks the pressed plan busy and holds the others while the store sheet is open", async () => {
      const sheet: OpenStoreSheet = {};
      const purchase = jest.fn(
        () =>
          new Promise<PurchaseOutcome>((resolve) => {
            sheet.finish = resolve;
          }),
      );
      await showWired(fakePlus({ purchase }));
      await userEvent.setup().press(screen.getByRole("button", { name: "Buy Flump Plus annual" }));
      expect(
        screen.getByRole("button", { name: "Buy Flump Plus annual" }).props.accessibilityState,
      ).toMatchObject({ busy: true });
      expect(screen.getByRole("button", { name: "Buy Flump Plus monthly" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Restore purchases" })).toBeDisabled();
      await act(async () => sheet.finish?.({ kind: "cancelled" }));
      expect(screen.getByRole("button", { name: "Buy Flump Plus monthly" })).toBeEnabled();
    });

    it("restores, reads the plan again and then offers the store's page", async () => {
      const plus = fakePlus();
      const { reads } = await showWired(plus);
      await userEvent.setup().press(screen.getByRole("button", { name: "Restore purchases" }));
      expect(plus.restorePurchases).toHaveBeenCalledTimes(1);
      await screen.findByRole("link", { name: "Manage or cancel your plan in the App Store" });
      expect(reads()).toBeGreaterThan(1);
    });

    it("says the restore finished when the plan has not changed", async () => {
      await showWired(fakePlus(), () => FREE);
      await userEvent.setup().press(screen.getByRole("button", { name: "Restore purchases" }));
      expect(await screen.findByTestId("plan-action-notice")).toHaveTextContent(
        "The store restored your purchases. Any Flump Plus bought with this account shows here soon.",
      );
    });

    it("says a failed restore did not go through, without reading the plan again", async () => {
      const plus = fakePlus({ restorePurchases: jest.fn(async () => false) });
      const { reads } = await showWired(plus);
      await userEvent.setup().press(screen.getByRole("button", { name: "Restore purchases" }));
      expect(await screen.findByTestId("plan-action-problem")).toHaveTextContent(
        "We could not restore your purchases. Nothing has changed. Try again.",
      );
      expect(screen.queryByTestId("plan-action-notice")).toBeNull();
      expect(reads()).toBe(1);
    });
  });

  it("offers no store controls in a build without a RevenueCat key, on Flump or store Plus", async () => {
    await show(states.noStore);
    expect(screen.queryByTestId("plan-action")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    await show({ ...states.appStore, store: states.noStore.store });
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByTestId("plan-action-other-store")).toBeNull();
  });

  it.each([
    ["stripe", "You pay for Flump Plus on the website, so you manage or cancel it there."],
    ["manual", "Your Flump Plus is managed on the website."],
  ] as const)(
    "still says Plus from %s is managed on the website without a RevenueCat key",
    async (state, line) => {
      await show({ ...states[state], store: states.noStore.store });
      expect(screen.getByTestId("plan-action-web")).toHaveTextContent(line);
      expect(screen.queryByRole("button")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
    },
  );

  describe("on Flump Plus", () => {
    it.each([
      ["appStore", "Manage or cancel your plan in the App Store", STORE_SUBSCRIPTIONS_URL.ios],
      ["googlePlay", "Manage or cancel your plan in Google Play", STORE_SUBSCRIPTIONS_URL.android],
    ] as const)("from %s on its own phone opens the store's page", async (state, name, url) => {
      const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
      await show(states[state]);
      await userEvent.setup().press(screen.getByRole("link", { name }));
      expect(open).toHaveBeenCalledTimes(1);
      expect(open).toHaveBeenCalledWith(url);
      expect(screen.queryByRole("button")).toBeNull();
    });

    it.each([
      [
        "app_store",
        "android",
        "You bought Flump Plus through the App Store, so you manage it on an iPhone or iPad.",
      ],
      [
        "play",
        "ios",
        "You bought Flump Plus through Google Play, so you manage it on an Android phone or tablet.",
      ],
    ] as const)("from %s on %s says where to manage it, with no link", async (source, os, line) => {
      await show({ ...states.appStore, entitlements: { ...PLUS, source }, os });
      expect(screen.getByTestId("plan-action-other-store")).toHaveTextContent(line);
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    });

    it.each([
      ["stripe", "You pay for Flump Plus on the website, so you manage or cancel it there."],
      ["manual", "Your Flump Plus is managed on the website."],
    ] as const)(
      "from %s says it is managed on the website, with no buy button",
      async (state, line) => {
        await show(states[state]);
        expect(screen.getByTestId("plan-action-web")).toHaveTextContent(line);
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.queryByRole("link")).toBeNull();
      },
    );
  });

  it.each(Object.entries(states).filter(([name]) => name !== "noStore"))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<PlanAction {...props} />);
    },
  );
});

describe("PlanAction: the plan for two", () => {
  it("is not offered while the store has no such plans for this person", async () => {
    await show(states.free);
    expect(screen.queryByTestId("plan-action-people")).toBeNull();
  });

  it("sells it at the store's own prices once chosen", async () => {
    const purchase = jest.fn(async (): Promise<PurchaseOutcome> => ({ kind: "cancelled" }));
    await show({ ...states.forTwoOnSale, store: { ...states.forTwoOnSale.store, purchase } });
    expect(screen.getByTestId("plan-action-monthly-price")).toHaveTextContent("£4.99 a month");
    const user = userEvent.setup();
    await user.press(screen.getByRole("radio", { name: "You and one other person" }));
    expect(screen.getByTestId("plan-action-monthly-price")).toHaveTextContent("£7.49 a month");
    await user.press(screen.getByRole("button", { name: "Buy Flump Plus for two annual" }));
    expect(purchase).toHaveBeenCalledWith(packagesForTwo[1]);
  });

  it("lets somebody whose Plus another person pays for buy their own", async () => {
    await show(states.paidForByOther);
    expect(screen.getByText(/You do not need to pay/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "See plans" })).toBeOnTheScreen();
    expect(screen.queryByText(/managed on the website/)).toBeNull();
  });
});
