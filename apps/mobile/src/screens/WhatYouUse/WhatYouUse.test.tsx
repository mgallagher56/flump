import { FEATURE_KEYS, UserProfileResponse } from "@flump/api-contract";
import { SECTION_SWITCH_COPY } from "@flump/copy/intro";
import { nowOffNote, SAVE, WHAT_YOU_USE } from "@flump/copy/settings";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { household, routes } from "../../features/check-in/checkInTestData";
import { stringProp } from "../../testing/hostTree";
import { WhatYouUse } from "./WhatYouUse";

const OWNER = [
  { name: "Home", type: "Property", balance: 310_000, oct: 309_500 },
  { name: "Mortgage", type: "Mortgage", balance: -186_000, oct: -186_550 },
] as const;

const page = (offline = false) => (
  <WhatYouUse
    offline={offline}
    onRetry={jest.fn()}
    onSignOut={jest.fn()}
    marketingOrigin="https://m.test.invalid"
  />
);

/** The flags read answers after the profile's: lets both arrive. */
const arrive = () => act(async () => jest.advanceTimersByTimeAsync(1000));

type Household = ReturnType<typeof household>;

/** The page open over a profile whose saves work, with these areas open. */
async function open(
  h: Household,
  features: ReadonlyArray<string> = FEATURE_KEYS,
  patch: FakeRoute = (body) => {
    h.profile = UserProfileResponse.parse(Object.assign({}, h.profile, body));
    return h.profile;
  },
) {
  const api = fakeApi(
    routes(h, {
      "GET /features": () => ({ features: [...features] }),
      "GET /user-profile": () => h.profile,
      "PATCH /user-profile": patch,
    }),
  );
  const { ui, queryClient } = withApi(page(), api.client);
  const { rerender } = await render(ui);
  await arrive();
  return { api, rerender, queryClient };
}

const press = async (label: string) => {
  await userEvent
    .setup({ advanceTimers: jest.advanceTimersByTime })
    .press(screen.getByRole("switch", { name: label }));
  await arrive();
};
const bodies = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.method === "PATCH").map((c) => c.body);
const labelsIn = (group: string) =>
  within(screen.getByTestId(`what-you-use-${group}`))
    .getAllByRole("switch")
    .map((node) => stringProp(node, "accessibilityLabel"));
const switchFor = (label: string) => screen.getByRole("switch", { name: label });

it("says that a business's date reminders stop too", () => {
  expect(nowOffNote("business", "phone")).toContain(WHAT_YOU_USE.remindersStop.phone);
  expect(nowOffNote("pension", "phone")).not.toContain(WHAT_YOU_USE.remindersStop.phone);
});

describe("WhatYouUse", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("lists every switch in its group, the default ones on and Group expenses marked New", async () => {
    await open(household(OWNER));
    expect(screen.getAllByRole("header").map((node) => stringProp(node, "children"))).toEqual(
      Object.values(WHAT_YOU_USE.groups),
    );
    expect(labelsIn("money")).toEqual([
      "Cards and loans",
      "Home and mortgage",
      "Pension and retirement",
    ]);
    expect(labelsIn("work")).toEqual([
      "Self Assessment",
      "Work log and invoicing",
      "Landlord and buy to let",
      "Business",
    ]);
    expect(labelsIn("people")).toEqual(["Group expenses", "Partner mode"]);
    expect(
      screen
        .getAllByRole("switch", { checked: true })
        .map((node) => stringProp(node, "accessibilityLabel")),
    ).toEqual(["Cards and loans", "Home and mortgage", "Pension and retirement"]);
    expect(within(screen.getByTestId("what-you-use-people")).getByText("New")).toBeOnTheScreen();
    expect(screen.getAllByText("New")).toHaveLength(1);
    expect(screen.getByText(WHAT_YOU_USE.always)).toBeOnTheScreen();
  });

  it("a page switched on goes on the menu and on Home, keeping the default pages", async () => {
    const h = household(OWNER);
    h.profile.dashboardWidgets = ["budget"];
    const { api } = await open(h);
    await press("Self Assessment");
    const defaults = ["accounts", "budget", "debt", "savings", "pension", "mortgage"];
    expect(bodies(api)).toEqual([
      { enabledPages: [...defaults, "tax"], dashboardWidgets: ["budget", "tax"] },
    ]);
    expect(switchFor("Self Assessment")).toBeChecked();
    expect(screen.queryByText(/^Now /)).toBeNull();
  });

  it("a switch that is not a page changes the page list only", async () => {
    const { api } = await open(household(OWNER));
    await press(SECTION_SWITCH_COPY.splitCosts.label);
    expect(bodies(api)).toEqual([
      {
        enabledPages: [
          "accounts",
          "budget",
          "debt",
          "savings",
          "pension",
          "mortgage",
          "splitCosts",
        ],
      },
    ]);
  });

  it("switched off, it says what is kept, until another switch changes", async () => {
    const h = household(OWNER);
    h.profile.dashboardWidgets = ["budget", "mortgage"];
    const { api } = await open(h);
    await press("Home and mortgage");
    expect(bodies(api)).toEqual([
      {
        enabledPages: ["accounts", "budget", "debt", "savings", "pension"],
        dashboardWidgets: ["budget"],
      },
    ]);
    expect(screen.getByText(nowOffNote("mortgage", "phone"))).toBeOnTheScreen();
    await press("Pension and retirement");
    expect(screen.queryByText(nowOffNote("mortgage", "phone"))).toBeNull();
    expect(screen.getByText(nowOffNote("pension", "phone"))).toBeOnTheScreen();
  });

  it("says nothing of reminders while they are not open to the person", async () => {
    await open(
      household(OWNER),
      FEATURE_KEYS.filter((key) => key !== "dateReminders"),
    );
    await press("Home and mortgage");
    expect(screen.getByText(WHAT_YOU_USE.nowOff.mortgage)).toBeOnTheScreen();
  });

  it("Partner mode saves its own field", async () => {
    const { api } = await open(household(OWNER));
    await press("Partner mode");
    expect(bodies(api)).toEqual([{ partnerMode: true }]);
    expect(switchFor("Partner mode")).toBeChecked();
  });

  it("a refused save names the switch in its group and puts it back", async () => {
    await open(household(OWNER), FEATURE_KEYS, () => fail("server", 500));
    await press("Landlord and buy to let");
    expect(
      within(screen.getByTestId("what-you-use-work")).getByText(SAVE.sectionFailed.landlord),
    ).toBeOnTheScreen();
    expect(screen.getAllByTestId("what-you-use-error")).toHaveLength(1);
    expect(switchFor("Landlord and buy to let")).not.toBeChecked();
  });

  it("leaves out each switch whose area is closed, and a group with none", async () => {
    await open(household(OWNER), ["debt"]);
    expect(labelsIn("money")).toEqual(["Cards and loans"]);
    expect(screen.queryByTestId("what-you-use-work")).toBeNull();
    expect(labelsIn("people")).toEqual(["Partner mode"]);
  });

  it("open when the connection drops: the switches are off limits and it says so", async () => {
    const { api, rerender, queryClient } = await open(household(OWNER));
    await act(async () => {
      await rerender(withApi(page(true), api.client, queryClient).ui);
    });
    expect(screen.getByTestId("what-you-use-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
    expect(
      screen.getByRole("switch", { name: "Self Assessment" }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    await press("Self Assessment");
    expect(bodies(api)).toEqual([]);
  });

  it("an older backend (no lists) still saves the default pages with the new one", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({ onboardingCompleted: true }),
      "PATCH /user-profile": () => ({}),
    });
    await render(withApi(page(), api.client).ui);
    await arrive();
    await press("Self Assessment");
    expect(bodies(api)).toEqual([
      { enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"] },
    ]);
  });

  it("with no profile yet, the way to set up", async () => {
    const h = household(OWNER);
    h.profile = { ...h.profile, onboardingCompleted: false };
    await open(h);
    expect(screen.getByTestId("not-set-up-open")).toBeOnTheScreen();
  });
});
