import { UpdateProfileRequest } from "@flump/api-contract";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, ScrollView, StyleSheet } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import {
  fail,
  fakeApi,
  SessionData,
  sessionCache,
  testQueryClient,
  withApi,
} from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import type { ChosenPicture } from "../../device/choosePicture";
import { household, routes } from "../../features/check-in/checkInTestData";
import { stringProp } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import type { SettingsProfileProps } from "./SettingsProfile";
import { SettingsProfile } from "./SettingsProfile";

const OWNER = [
  { name: "Home", type: "Property", balance: 310_000, oct: 309_500 },
  { name: "Mortgage", type: "Mortgage", balance: -186_000, oct: -186_550 },
  { name: "Current account", type: "Current", balance: 3400, oct: 3360 },
] as const;

const props = (over: Partial<SettingsProfileProps> = {}): SettingsProfileProps => ({
  offline: false,
  onRetry: jest.fn(),
  onSignOut: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  onEditPayDetails: jest.fn(),
  onChangeEmail: jest.fn(),
  onOpenSecurity: jest.fn(),
  ...over,
});

async function profilePage(
  api: ReturnType<typeof fakeApi>,
  over: Partial<SettingsProfileProps> = {},
) {
  const handlers = props(over);
  const { ui, queryClient } = withApi(<SettingsProfile {...handlers} />, api.client);
  await render(ui);
  return { queryClient, ...handlers };
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const patches = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method === "PATCH");

const profileWithYear = (
  birthYear: number | null,
  patch: FakeRoute = (body) => ({ birthYear, ...UpdateProfileRequest.parse(body) }),
) => {
  const h = household(OWNER);
  return fakeApi(
    routes(h, {
      "GET /user-profile": () => ({ ...h.profile, birthYear }),
      "PATCH /user-profile": patch,
    }),
  );
};
const yearField = () => screen.getByTestId("settings-birthYear");

beforeAll(async () => {
  await profilePage(fakeApi(routes(household(OWNER))));
  screen.unmount();
}, 30_000);

const SAVED = "data:image/jpeg;base64,c2F2ZWQ=";

const CHOSEN = "data:image/jpeg;base64,Y2hvc2Vu";

const image = () => screen.queryByTestId("profile-picture-image");

const chooseButton = () => screen.getByTestId("settings-picture-choose");

async function picturePage(
  avatarUrl: string | null,
  chosen: ChosenPicture | Promise<ChosenPicture>,
  patch: FakeRoute = (body) => ({ avatarUrl, ...UpdateProfileRequest.parse(body) }),
  over: Partial<SettingsProfileProps> = {},
) {
  const h = household(OWNER);
  const api = fakeApi(
    routes(h, {
      "GET /user-profile": () => ({ ...h.profile, avatarUrl }),
      "PATCH /user-profile": patch,
    }),
  );
  const choose = jest.fn(async () => chosen);
  const { ui, queryClient } = withApi(
    <SettingsProfile {...props(over)} />,
    api.client,
    undefined,
    null,
    null,
    { choose },
  );
  await render(ui);
  await settle();
  return { api, choose, queryClient };
}

describe("SettingsProfile", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("shows details and money basics, and sends nobody to the website", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => ({
          ...h.profile,
          annualSalary: 48_000,
          taxRegion: "SCOTLAND",
          birthYear: 1984,
          partnerMode: true,
        }),
      }),
    );
    const { onEditPayDetails } = await profilePage(api);
    await settle();

    expect(screen.getAllByRole("header").map((hNode) => stringProp(hNode, "children"))).toEqual([
      "Your details",
      "Your money basics",
    ]);
    expect(screen.getByLabelText("First name").props.value).toBe("Sam");
    expect(screen.getByLabelText("Last name").props.value).toBe("Taylor");

    expect(screen.getByLabelText("Pay, £48,000 a year")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tax region, Scotland")).toBeOnTheScreen();
    expect(screen.getByLabelText("Year of birth").props.value).toBe("1984");
    expect(screen.getByLabelText("Partner mode, On")).toBeOnTheScreen();

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const editPay = screen.getByRole("link", { name: "Edit pay details" });
    // It moves to Pay, whose sheet also changes the tax region: the hint says both.
    expect(editPay.props.accessibilityHint).toBe(
      "Opens Income, where you can change your pay and tax region.",
    );
    await user.press(editPay);
    expect(onEditPayDetails).toHaveBeenCalledTimes(1);

    expect(screen.queryByText(/website/i)).toBeNull();
  });

  it("saves a name or a year still being typed when the page is left", async () => {
    const api = profileWithYear(1984);
    await profilePage(api);
    await settle();
    await fireEvent.changeText(screen.getByLabelText("First name"), "Zed");
    await fireEvent.changeText(yearField(), "1985");
    expect(patches(api)).toHaveLength(0);
    await screen.unmount();
    await settle();
    expect(patches(api).map((call) => call.body)).toEqual([
      expect.objectContaining({ firstName: "Zed" }),
      expect.objectContaining({ birthYear: 1985 }),
    ]);
  });

  it("sends nothing typed by a person who signs out with a field still open", async () => {
    const api = profileWithYear(1984);
    const seen = sessionCache();
    const app = (signedIn: boolean) => (
      <ThemeProvider scheme="light">
        <SessionData signedIn={signedIn} client={api.client} seen={seen}>
          {signedIn ? <SettingsProfile {...props()} /> : null}
        </SessionData>
      </ThemeProvider>
    );
    await render(app(true));
    await settle();
    const queryClient = seen.current;
    await fireEvent.changeText(screen.getByLabelText("First name"), "Zed");
    await screen.rerender(app(false));
    await settle();
    expect(patches(api)).toHaveLength(0);
    expect(queryClient.getQueryData(queryKeys.userProfile())).toBeUndefined();
    expect(seen.current.getQueryData(queryKeys.userProfile())).toBeUndefined();
  });

  it("sends nothing on leaving the page once a field has saved, or with a year out of range", async () => {
    const api = profileWithYear(1984);
    await profilePage(api);
    await settle();
    await fireEvent.changeText(screen.getByLabelText("First name"), "Zed");
    await fireEvent(screen.getByLabelText("First name"), "blur");
    await settle();
    await fireEvent.changeText(yearField(), "19");
    await screen.unmount();
    await settle();
    expect(patches(api)).toHaveLength(1);
  });

  it("shows the email from GET /user-profile/email under the names, as text", async () => {
    const h = household(OWNER);
    const email = ["person", "example.com"].join("@");
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => ({ ...h.profile, email: null }),
        "GET /user-profile/email": () => ({ email }),
      }),
    );
    const { onChangeEmail } = await profilePage(api);
    await settle();
    // The email is read once the profile has answered.
    await settle();
    expect(screen.getByText("Account email")).toBeOnTheScreen();
    expect(screen.getByTestId("settings-profile-email")).toHaveTextContent(email);

    await fireEvent.press(screen.getByRole("link", { name: "Change email" }));
    expect(onChangeEmail).toHaveBeenCalledTimes(1);
  });

  it("says the email cannot be shown when neither read has one", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => ({ ...h.profile, email: null }),
        "GET /user-profile/email": () => ({ email: null }),
      }),
    );
    await profilePage(api);
    await settle();
    // The email is read once the profile has answered.
    await settle();
    expect(screen.getByTestId("settings-profile-email")).toHaveTextContent(
      "Your email cannot be shown here right now.",
    );
  });

  it("shows monthly take-home when no salary is saved, and Not set / Off for missing basics", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => ({
          ...h.profile,
          annualSalary: null,
          monthlyTakeHome: 2700,
          taxRegion: null,
          birthYear: null,
          partnerMode: false,
        }),
      }),
    );
    await profilePage(api);
    await settle();

    expect(screen.getByLabelText("Pay, £2,700 take-home a month")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tax region, Not set")).toBeOnTheScreen();
    expect(screen.getByLabelText("Year of birth").props.value).toBe("");
    expect(screen.queryByText(/You turn/)).toBeNull();
    expect(screen.getByLabelText("Partner mode, Off")).toBeOnTheScreen();
  });

  it("partner mode reads Not set, not Off, when the answer leaves it out", async () => {
    const h = household(OWNER);
    const { partnerMode: _omitted, ...withoutPartner } = h.profile;
    await profilePage(fakeApi(routes(h, { "GET /user-profile": () => withoutPartner })));
    await settle();

    expect(screen.getByLabelText("Partner mode, Not set")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Partner mode, Off")).toBeNull();
  });

  it("a name saves when the field is left, only when it changed, trimmed", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) => ({ ...h.profile, ...(body as object) }),
      }),
    );
    await profilePage(api);
    await settle();
    const first = screen.getByLabelText("First name");
    await fireEvent(first, "focus");
    await fireEvent(first, "blur");
    await settle();
    expect(patches(api)).toEqual([]);
    await fireEvent.changeText(first, "  Samira ");
    await fireEvent(first, "blur");
    await settle();
    expect(patches(api).map((c) => c.body)).toEqual([{ firstName: "Samira" }]);
    expect(screen.getByLabelText("First name").props.value).toBe("Samira");
  });

  it("a name submitted with the keyboard, then left, saves once", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) => ({ ...h.profile, ...(body as object) }),
      }),
    );
    await profilePage(api);
    await settle();
    const first = screen.getByLabelText("First name");
    await fireEvent.changeText(first, "Samira");
    await fireEvent(first, "submitEditing");
    await fireEvent(first, "blur");
    await settle();
    expect(patches(api).map((c) => c.body)).toEqual([{ firstName: "Samira" }]);
    await fireEvent.changeText(screen.getByLabelText("First name"), "Sam");
    await fireEvent(screen.getByLabelText("First name"), "blur");
    await settle();
    expect(patches(api).map((c) => c.body)).toEqual([
      { firstName: "Samira" },
      { firstName: "Sam" },
    ]);
  });

  it("a name that fails to save shows the saved name again", async () => {
    const api = fakeApi(
      routes(household(OWNER), { "PATCH /user-profile": () => fail("unavailable") }),
    );
    await profilePage(api);
    await settle();
    const last = screen.getByLabelText("Last name");
    await fireEvent.changeText(last, "Jones");
    await fireEvent(last, "blur");
    await settle();
    expect(screen.getByLabelText("Last name").props.value).toBe("Taylor");
    expect(screen.getByTestId("settings-details-error")).toHaveTextContent(
      "We could not save that change. Nothing has changed. Try again.",
    );
  });

  describe("picture", () => {
    it("with none, shows the initials and offers to add one, which saves at once", async () => {
      const { api } = await picturePage(null, { kind: "chosen", dataUrl: CHOSEN });
      expect(screen.getByText("ST")).toBeOnTheScreen();
      expect(
        screen.getByText("Your initials are shown until you add a picture."),
      ).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "Delete picture" })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Upload picture" }));
      await settle();
      expect(patches(api).map((c) => c.body)).toEqual([{ avatarUrl: CHOSEN }]);
      expect(image()?.props.source).toEqual({ uri: CHOSEN });
      expect(screen.getByText("Your picture is shown across Flump.")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Change picture" })).toBeOnTheScreen();
      expect(screen.getByTestId("settings-saved")).toHaveTextContent("Saved");
    });

    it("deletes the saved picture at once and says so", async () => {
      const { api } = await picturePage(SAVED, { kind: "cancelled" });
      expect(image()?.props.source).toEqual({ uri: SAVED });
      await fireEvent.press(screen.getByRole("button", { name: "Delete picture" }));
      await settle();
      expect(patches(api).map((c) => c.body)).toEqual([{ avatarUrl: null }]);
      expect(image()).toBeNull();
      expect(screen.getByTestId("settings-saved")).toHaveTextContent("Picture deleted");
    });

    it("while a picture is made ready says Processing, and neither button acts", async () => {
      const { api, choose } = await picturePage(SAVED, new Promise(() => {}));
      await fireEvent.press(chooseButton());
      expect(chooseButton()).toHaveTextContent("Processing");
      await fireEvent.press(chooseButton());
      await fireEvent.press(screen.getByTestId("settings-picture-delete"));
      await settle();
      expect(choose).toHaveBeenCalledTimes(1);
      expect(patches(api)).toEqual([]);
    });

    it("closing the photos changes nothing", async () => {
      const { api } = await picturePage(SAVED, { kind: "cancelled" });
      await fireEvent.press(chooseButton());
      await settle();
      expect(patches(api)).toEqual([]);
      expect(image()?.props.source).toEqual({ uri: SAVED });
      expect(chooseButton()).toHaveTextContent("Change picture");
      expect(screen.queryByTestId("settings-picture-error")).toBeNull();
    });

    it("a picture that cannot be used says why and keeps the saved one", async () => {
      const { api } = await picturePage(SAVED, {
        kind: "refused",
        error: "Image size must be less than 5MB.",
      });
      await fireEvent.press(chooseButton());
      await settle();
      expect(screen.getByTestId("settings-picture-error")).toHaveTextContent(
        "Image size must be less than 5MB.",
      );
      expect(patches(api)).toEqual([]);
      expect(image()?.props.source).toEqual({ uri: SAVED });
    });

    it.each([
      ["choosing", "settings-picture-choose", "We could not save your picture. Try again."],
      [
        "deleting",
        "settings-picture-delete",
        "We could not delete your profile picture. It is still in use. Try again.",
      ],
    ])("%s that fails to save shows the saved picture again", async (_name, button, words) => {
      await picturePage(SAVED, { kind: "chosen", dataUrl: CHOSEN }, () => fail("server", 503));
      await fireEvent.press(screen.getByTestId(button));
      await settle();
      expect(image()?.props.source).toEqual({ uri: SAVED });
      expect(screen.getByTestId("settings-picture-error")).toHaveTextContent(words);
    });

    it("offline on a phone that keeps changes: the picture shows with no way to change it", async () => {
      const h = household(OWNER);
      const queryClient = testQueryClient();
      queryClient.setQueryData(queryKeys.userProfile(), { ...h.profile, avatarUrl: SAVED });
      const { ui } = withApi(
        <OutboxProvider
          device={memoryOutboxDevice().device}
          api={null}
          queryClient={queryClient}
          offline
        >
          <SettingsProfile {...props({ offline: true })} />
        </OutboxProvider>,
        null,
        queryClient,
        null,
        null,
        { choose: jest.fn() },
      );
      await render(ui);
      await settle();
      expect(image()?.props.source).toEqual({ uri: SAVED });
      expect(screen.queryByTestId("settings-picture-choose")).toBeNull();
      expect(screen.queryByTestId("settings-picture-delete")).toBeNull();
    });
  });

  describe("year of birth", () => {
    beforeEach(() => jest.setSystemTime(new Date("2026-06-15T12:00:00Z")));

    it("saves when the field is left, once, and shows the age it gives this year", async () => {
      const api = profileWithYear(1986);
      await profilePage(api);
      await settle();
      expect(screen.getByText("You turn 40 this year.")).toBeOnTheScreen();
      await fireEvent(yearField(), "blur");
      await fireEvent.changeText(yearField(), "1990");
      expect(screen.getByText("You turn 36 this year.")).toBeOnTheScreen();
      expect(patches(api)).toEqual([]);
      await fireEvent(yearField(), "submitEditing");
      await fireEvent(yearField(), "blur");
      await settle();
      expect(patches(api).map((c) => c.body)).toEqual([{ birthYear: 1990 }]);
      expect(yearField().props.value).toBe("1990");
      expect(screen.getByTestId("settings-saved")).toHaveTextContent("Saved");
    });

    it("a year it cannot be takes the last Saved away", async () => {
      await profilePage(profileWithYear(1986));
      await settle();
      await fireEvent.changeText(yearField(), "1990");
      await fireEvent(yearField(), "blur");
      await settle();
      expect(screen.getByTestId("settings-saved")).toBeOnTheScreen();
      await fireEvent.changeText(yearField(), "3000");
      await fireEvent(yearField(), "blur");
      expect(screen.queryByTestId("settings-saved")).toBeNull();
    });

    it("typed back to the saved year sends nothing", async () => {
      const api = profileWithYear(1986);
      await profilePage(api);
      await settle();
      await fireEvent.changeText(yearField(), "198");
      await fireEvent.changeText(yearField(), "1986");
      await fireEvent(yearField(), "blur");
      await settle();
      expect(patches(api)).toEqual([]);
    });

    it("emptied, the saved year is cleared", async () => {
      const api = profileWithYear(1986);
      await profilePage(api);
      await settle();
      await fireEvent.changeText(yearField(), "");
      await fireEvent(yearField(), "blur");
      await settle();
      expect(patches(api).map((c) => c.body)).toEqual([{ birthYear: null }]);
      expect(yearField().props.value).toBe("");
    });

    it.each(["1899", "2027", "86"])("%s is not saved, and the line says what is", async (typed) => {
      const api = profileWithYear(1986);
      await profilePage(api);
      await settle();
      await fireEvent.changeText(yearField(), typed);
      await fireEvent(yearField(), "blur");
      await settle();
      expect(screen.getByText("Enter a year between 1900 and 2026.")).toBeOnTheScreen();
      expect(yearField().props.value).toBe(typed);
      expect(patches(api)).toEqual([]);
      await fireEvent.changeText(yearField(), "1990");
      expect(screen.queryByText("Enter a year between 1900 and 2026.")).toBeNull();
      await fireEvent(yearField(), "blur");
      await settle();
      expect(patches(api).map((c) => c.body)).toEqual([{ birthYear: 1990 }]);
    });

    it("a save that fails shows the saved year again and says so under it", async () => {
      const api = profileWithYear(1986, () => fail("server", 503));
      await profilePage(api);
      await settle();
      await fireEvent.changeText(yearField(), "1990");
      await fireEvent(yearField(), "blur");
      await settle();
      expect(yearField().props.value).toBe("1986");
      expect(screen.getByTestId("settings-basics-error")).toHaveTextContent(
        "We could not save that change. Nothing has changed. Try again.",
      );
    });

    it("the connection dropped: the typed year stays, unsent, and saves once back", async () => {
      const api = profileWithYear(1986);
      const { ui, queryClient } = withApi(<SettingsProfile {...props()} />, api.client);
      const { rerender } = await render(ui);
      await settle();
      const at = (offline: boolean) =>
        withApi(<SettingsProfile {...props({ offline })} />, api.client, queryClient).ui;
      await fireEvent.changeText(yearField(), "1990");
      await act(async () => rerender(at(true)));
      await fireEvent(yearField(), "blur");
      await settle();
      expect(yearField().props.value).toBe("1990");
      expect(patches(api)).toEqual([]);
      await act(async () => rerender(at(false)));
      await fireEvent(yearField(), "blur");
      await settle();
      expect(patches(api).map((c) => c.body)).toEqual([{ birthYear: 1990 }]);
    });

    it.each([
      ["asked for", "birthYear" as const, [[{ y: 640, animated: false }]]],
      ["not asked for", undefined, []],
    ])("%s: scrolls to it %#", async (_name, focus, scrolls) => {
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      scrollTo.mockClear();
      await profilePage(profileWithYear(null), { focus });
      await settle();
      const layout = { nativeEvent: { layout: { x: 0, y: 640, width: 320, height: 200 } } };
      await fireEvent(screen.getByTestId("profile-money-basics"), "layout", layout);
      await fireEvent(screen.getByTestId("profile-money-basics"), "layout", layout);
      expect(scrollTo.mock.calls).toEqual(scrolls);
    });
  });

  it("restored offline: says so and sends no request", async () => {
    const api = fakeApi(routes(household(OWNER)));
    await profilePage(api, { offline: true });
    await settle();
    expect(screen.getByText("Try again")).toBeOnTheScreen();
    expect(api.request).not.toHaveBeenCalled();
  });

  it.each([
    ["restored offline", { offline: true }, {}],
    [
      "when the profile could not be loaded",
      {},
      {
        "GET /user-profile": () => {
          throw new Error("down");
        },
      },
    ],
    ["before setting up", {}, { "GET /user-profile": () => null }],
  ])("%s: Security still opens, as the app lock needs no profile", async (_, over, answers) => {
    const onOpenSecurity = jest.fn();
    const api = fakeApi(routes(household(OWNER), answers));
    await profilePage(api, { ...over, onOpenSecurity });
    await fireEvent.press(await screen.findByTestId("settings-row-security"));
    expect(onOpenSecurity).toHaveBeenCalledTimes(1);
  });

  it("open when the connection drops: a typed name stays, nothing is sent, saved once back", async () => {
    const h = household(OWNER);
    const patch = jest.fn((body: unknown) => ({ ...h.profile, ...(body as object) }));
    const api = fakeApi(routes(h, { "PATCH /user-profile": patch }));
    const { ui, queryClient } = withApi(<SettingsProfile {...props()} />, api.client);
    const { rerender } = await render(ui);
    await settle();
    const at = (offline: boolean) =>
      withApi(<SettingsProfile {...props({ offline })} />, api.client, queryClient).ui;
    await fireEvent.changeText(screen.getByTestId("settings-firstName"), "Robin");
    await act(async () => rerender(at(true)));
    expect(screen.getByTestId("settings-profile-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
    expect(screen.queryByTestId("settings-profile-change-email")).toBeNull();
    expect(screen.queryByTestId("profile-edit-pay")).toBeNull();
    await fireEvent(screen.getByTestId("settings-firstName"), "blur");
    await settle();
    expect(screen.getByTestId("settings-firstName").props.value).toBe("Robin");
    expect(patch).not.toHaveBeenCalled();
    await act(async () => rerender(at(false)));
    expect(screen.queryByTestId("settings-profile-offline")).toBeNull();
    await fireEvent(screen.getByTestId("settings-firstName"), "blur");
    await settle();
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({ firstName: "Robin" }));
  });

  it("restored offline on a phone that keeps changes: the saved profile shows and a new name is kept here, unsent", async () => {
    const h = household(OWNER);
    // Never called: offline, the change stays on the phone.
    const patch = jest.fn(() => h.profile);
    const api = fakeApi(routes(h, { "PATCH /user-profile": patch }));
    const phone = memoryOutboxDevice();
    const queryClient = testQueryClient();
    // As the sealed cache restores it: the profile held, nothing read.
    queryClient.setQueryData(queryKeys.userProfile(), h.profile);
    const { ui } = withApi(
      <OutboxProvider device={phone.device} api={null} queryClient={queryClient} offline>
        <SettingsProfile {...props({ offline: true })} />
      </OutboxProvider>,
      api.client,
      queryClient,
    );
    await render(ui);
    await settle();
    expect(screen.getByTestId("settings-profile-later")).toHaveTextContent(OFFLINE_EDITS.formNote);
    expect(screen.getByTestId("profile-edit-pay")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("settings-firstName"), "Robin");
    await fireEvent(screen.getByTestId("settings-firstName"), "blur");
    await settle();
    expect(patch).not.toHaveBeenCalled();
    expect(screen.getByTestId("settings-saved")).toHaveTextContent(OFFLINE_EDITS.kept);
    expect(screen.getByTestId("settings-firstName").props.value).toBe("Robin");
    expect(phone.saved()).toEqual([
      expect.objectContaining({
        kind: "profile.update",
        body: { firstName: "Robin" },
        base: { firstName: h.profile.firstName ?? null },
        version: h.profile.updatedAt,
      }),
    ]);
  });

  it("online when Flump cannot be reached (device check, 16 December 2026): a new name is kept here, and the toast says so, never Saved", async () => {
    const h = household(OWNER);
    const patch = jest.fn(() => fail("unavailable"));
    const api = fakeApi(routes(h, { "PATCH /user-profile": patch }));
    const phone = memoryOutboxDevice();
    const queryClient = testQueryClient();
    // The network is up: the page is online, and only the save finds Flump out of reach.
    const { ui } = withApi(
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={false}
      >
        <SettingsProfile {...props({ offline: false })} />
      </OutboxProvider>,
      api.client,
      queryClient,
    );
    await render(ui);
    await settle();
    await fireEvent.changeText(screen.getByTestId("settings-firstName"), "Robin");
    await fireEvent(screen.getByTestId("settings-firstName"), "blur");
    await settle();
    expect(patch).toHaveBeenCalledTimes(1);
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("settings-saved")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it("with no profile yet, the way to set up", async () => {
    const h = household(OWNER);
    await profilePage(fakeApi(routes(h, { "GET /user-profile": () => undefined })));
    await settle();
    expect(screen.getByTestId("not-set-up-open")).toBeOnTheScreen();
  });

  it("terms changed: the terms screen in the page", async () => {
    const h = household(OWNER);
    await profilePage(
      fakeApi(
        routes(h, { "GET /user-profile": () => fail("forbidden", 403, "terms_not_accepted") }),
      ),
    );
    await settle();
    expect(screen.getByTestId("terms-required")).toBeOnTheScreen();
  });

  it("a failed read says so with Try again, which reads again", async () => {
    const h = household(OWNER);
    let down = true;
    const api = fakeApi(
      routes(h, { "GET /user-profile": () => (down ? fail("server", 503) : h.profile) }),
    );
    await profilePage(api);
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByTestId("settings-profile-error")).toBeOnTheScreen();
    down = false;
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByTestId("settings-profile-retry"));
    await settle();
    expect(screen.getByLabelText("First name").props.value).toBe("Sam");
  });

  it("an answer it cannot read is out of step, never the connection", async () => {
    const h = household(OWNER);
    await profilePage(fakeApi(routes(h, { "GET /user-profile": () => ({ enabledPages: "tax" }) })));
    await settle();
    expect(screen.getByTestId("settings-profile-error")).toBeOnTheScreen();
    expect(screen.queryByText(/connection/i)).toBeNull();
  });

  it("loading: nothing for 200 ms, then a placeholder", async () => {
    const h = household(OWNER);
    await profilePage(fakeApi(routes(h, { "GET /user-profile": () => new Promise(() => {}) })));
    await act(async () => jest.advanceTimersByTimeAsync(150));
    expect(screen.queryByTestId("settings-profile-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(100));
    expect(screen.getByTestId("settings-profile-loading")).toBeOnTheScreen();
  });

  it("a newer backend (fields it does not know) still shows the page", async () => {
    const h = household(OWNER);
    await profilePage(
      fakeApi(
        routes(h, { "GET /user-profile": () => ({ ...h.profile, fieldFromALaterBackend: "x" }) }),
      ),
    );
    await settle();
    expect(screen.getByLabelText("First name").props.value).toBe("Sam");
  });

  it("saving shows Saved in an absolute overlay outside the scroll view without shifting or scrolling content", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) => ({
          ...h.profile,
          ...(body as object),
          updatedAt: "2026-11-20T12:05:00.000Z",
        }),
      }),
    );
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    scrollTo.mockClear();
    await profilePage(api);
    await settle();

    const root = screen.getByTestId("settings-profile");
    const scrollView = root.children[0] as {
      type: string;
      children: Array<{ children: Array<unknown> }>;
    };
    expect(scrollView.type).toBe("RCTScrollView");
    const contentChildCountBefore = (scrollView.children[0]?.children ?? []).length;
    expect(screen.queryByTestId("settings-profile-overlay")).toBeNull();

    await fireEvent.changeText(screen.getByLabelText("First name"), "Samira");
    await fireEvent(screen.getByLabelText("First name"), "blur");
    await settle();

    const scrollViewAfter = screen.getByTestId("settings-profile").children[0] as {
      type: string;
      children: Array<{ children: Array<unknown> }>;
    };
    const contentChildCountAfter = (scrollViewAfter.children[0]?.children ?? []).length;
    expect(contentChildCountAfter).toBe(contentChildCountBefore);
    expect(within(scrollViewAfter as never).queryByTestId("settings-saved")).toBeNull();

    const overlay = screen.getByTestId("settings-profile-overlay");
    expect(StyleSheet.flatten(overlay.props.style)).toMatchObject({ position: "absolute" });
    expect(within(overlay).getByTestId("settings-saved")).toHaveTextContent("Saved");
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("SettingsProfile outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("shows the typed take-home, not a UK salary saved before, and no tax region", async () => {
    const h = household(OWNER);
    await profilePage(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => ({
            ...h.profile,
            country: "IE",
            annualSalary: 48_000,
            monthlyTakeHome: 2700,
            taxRegion: "SCOTLAND",
          }),
        }),
      ),
    );
    await settle();
    expect(screen.getByLabelText("Pay, £2,700 take-home a month")).toBeOnTheScreen();
    expect(screen.queryByText(/tax region/i)).toBeNull();
  });
});
