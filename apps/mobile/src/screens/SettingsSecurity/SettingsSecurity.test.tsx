import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Linking, View } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { SettingsSecurity } from "./SettingsSecurity";

const LINK = { url: "https://app.test.invalid/app/profile?tab=security", exact: true };

describe("SettingsSecurity", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    jest.mocked(Linking.openURL).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows the account email from GET /user-profile/email when profile.email is null, and Change password opens the website", async () => {
    const sampleEmail = ["sam.taylor", "example.com"].join("@");
    const api = fakeApi({
      "GET /user-profile": () => ({ email: null }),
      "GET /user-profile/email": () => ({ email: sampleEmail }),
    });
    const { ui } = withApi(<SettingsSecurity offline={false} changePassword={LINK} />, api.client);
    await render(ui);
    await waitFor(() =>
      expect(screen.getByTestId("settings-email")).toHaveTextContent(sampleEmail),
    );
    // Nothing to type into: the app never takes a password.
    expect(JSON.stringify(screen.toJSON())).not.toContain("TextInput");
    await userEvent.setup().press(screen.getByRole("link", { name: "Change password" }));
    expect(Linking.openURL).toHaveBeenCalledWith(LINK.url);
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
  });

  it("shows a quiet loading state while the email loads without flashing the fallback", async () => {
    const sampleEmail = ["sam.taylor", "example.com"].join("@");
    let resolveEmail!: (value: { email: string }) => void;
    const api = fakeApi({
      "GET /user-profile": () => ({ email: null }),
      "GET /user-profile/email": () =>
        new Promise<{ email: string }>((resolve) => {
          resolveEmail = resolve;
        }),
    });
    const { ui } = withApi(<SettingsSecurity offline={false} changePassword={LINK} />, api.client);
    await render(ui);
    await act(async () => {});
    expect(screen.getByTestId("settings-email")).toHaveTextContent("Loading your email…");
    expect(screen.queryByText("Your email cannot be shown here right now.")).toBeNull();

    await act(async () => {
      resolveEmail({ email: sampleEmail });
    });
    await waitFor(() =>
      expect(screen.getByTestId("settings-email")).toHaveTextContent(sampleEmail),
    );
  });

  it("falls back to profile.email when /user-profile/email answers 404 (older backend)", async () => {
    const sampleEmail = ["older.backend", "example.com"].join("@");
    const api = fakeApi({
      "GET /user-profile": () => ({ email: sampleEmail }),
      "GET /user-profile/email": () => fail("not-found", 404),
    });
    const { ui } = withApi(<SettingsSecurity offline={false} changePassword={LINK} />, api.client);
    await render(ui);
    await waitFor(() =>
      expect(screen.getByTestId("settings-email")).toHaveTextContent(sampleEmail),
    );
  });

  it("shows the fallback sentence when both /user-profile/email (null or 404) and profile have no email", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({ email: null }),
      "GET /user-profile/email": () => ({ email: null }),
    });
    const { ui } = withApi(<SettingsSecurity offline={false} changePassword={LINK} />, api.client);
    await render(ui);
    await waitFor(() =>
      expect(screen.getByTestId("settings-email")).toHaveTextContent(
        "Your email cannot be shown here right now.",
      ),
    );
  });

  it("without the web app's address, the button says where it really goes", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({}),
      "GET /user-profile/email": () => fail("not-found", 404),
    });
    const { ui } = withApi(
      <SettingsSecurity
        offline={false}
        changePassword={{ url: "https://m.test.invalid", exact: false }}
      />,
      api.client,
    );
    await render(ui);
    await waitFor(() =>
      expect(screen.getByTestId("settings-email")).toHaveTextContent(
        "Your email cannot be shown here right now.",
      ),
    );
    expect(screen.getByRole("link", { name: /^Open the Flump website\. ./ })).toBeOnTheScreen();
    // The line says where a password is changed whatever the link can say.
    expect(
      screen.getByText("You change your password on the Flump website, which emails you a link."),
    ).toBeOnTheScreen();
  });

  it("restored offline: no request, the button disabled with one line saying why", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({ email: "sam.taylor@example.com" }),
      "GET /user-profile/email": () => ({ email: "sam.taylor@example.com" }),
    });
    const { ui } = withApi(<SettingsSecurity offline changePassword={LINK} />, api.client);
    await render(ui);
    await act(async () => {});
    expect(screen.getByText("Changing your password needs a connection.")).toBeOnTheScreen();
    expect(screen.queryByTestId("settings-email")).toBeNull();
    const button = screen.getByRole("link", { name: "Change password" });
    expect(button.props.accessibilityState.disabled).toBe(true);
    await userEvent.setup().press(button);
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(api.request).not.toHaveBeenCalled();
  });

  it("has no Connect AI row: Connect AI is its own Settings page, as on web", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({ email: null }),
      "GET /user-profile/email": () => ({ email: null }),
    });
    const { ui } = withApi(<SettingsSecurity offline={false} changePassword={LINK} />, api.client);
    await render(ui);
    // The email read settles first, so the page is checked as it ends up.
    await waitFor(() =>
      expect(screen.getByTestId("settings-email")).toHaveTextContent(
        "Your email cannot be shown here right now.",
      ),
    );
    expect(screen.getByRole("link", { name: "Change password" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Connect AI" })).toBeNull();
    expect(screen.queryByTestId("settings-row-connect-ai")).toBeNull();
  });

  describe("Your plan (Flump Plus)", () => {
    const NO_EMAIL = {
      "GET /user-profile": () => ({ email: null }),
      "GET /user-profile/email": () => ({ email: null }),
    };

    it("shows the plan from GET /me/entitlements after How you sign in while plus is open", async () => {
      const api = fakeApi({
        ...NO_EMAIL,
        "GET /features": () => ({ features: ["plus"] }),
        "GET /me/entitlements": () => ({
          plus: true,
          until: "2027-01-16T10:00:00.000Z",
          source: "stripe",
          shared: false,
        }),
      });
      const { ui } = withApi(
        <SettingsSecurity offline={false} changePassword={LINK} />,
        api.client,
      );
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
        ...NO_EMAIL,
        "GET /features": () => ({ features: ["plus"] }),
        "GET /me/entitlements": () => ({ plus: false, until: null, source: null, shared: false }),
      });
      const { ui } = withApi(
        <SettingsSecurity
          offline={false}
          changePassword={LINK}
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
        ...NO_EMAIL,
        "GET /features": () => ({ features: ["plus"] }),
        // An older backend with no plan route: not retried, so the line shows at once.
        "GET /me/entitlements": () => fail("not-found", 404),
      });
      const { ui } = withApi(
        <SettingsSecurity offline={false} changePassword={LINK} />,
        api.client,
      );
      await render(ui);
      await waitFor(() =>
        expect(screen.getByTestId("settings-plan-unavailable")).toBeOnTheScreen(),
      );
    });

    it("leaves the plan out, and never reads it, while the plus area is closed", async () => {
      const api = fakeApi({
        ...NO_EMAIL,
        "GET /features": () => ({ features: [] }),
        "GET /me/entitlements": () => ({ plus: false, until: null, source: null, shared: false }),
      });
      const { ui } = withApi(
        <SettingsSecurity offline={false} changePassword={LINK} />,
        api.client,
      );
      await render(ui);
      await waitFor(() => expect(api.calls.some((c) => c.path === "/features")).toBe(true));
      // The email read settles too, so the page is checked as it ends up.
      await waitFor(() =>
        expect(screen.getByTestId("settings-email")).toHaveTextContent(
          "Your email cannot be shown here right now.",
        ),
      );
      await act(async () => {});
      expect(screen.queryByTestId("settings-plan")).toBeNull();
      expect(api.calls.some((c) => c.path === "/me/entitlements")).toBe(false);
    });

    it("offline says the plan needs a connection and reads nothing", async () => {
      const api = fakeApi(NO_EMAIL);
      const { ui } = withApi(<SettingsSecurity offline changePassword={LINK} />, api.client);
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
      "GET /user-profile": () => ({ email: null }),
      "GET /user-profile/email": () => ({ email: null }),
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
    const { ui } = withApi(<SettingsSecurity offline={false} changePassword={LINK} />, api.client);
    await render(ui);
    expect(await screen.findByRole("button", { name: "Leave their plan" })).toBeOnTheScreen();
    expect(screen.getByTestId("settings-plan-status")).toHaveTextContent(
      "Somebody else pays for it",
    );

    const offline = fakeApi({});
    await render(withApi(<SettingsSecurity offline changePassword={LINK} />, offline.client).ui);
    expect(offline.calls).toEqual([]);
  });

  it.each([
    ["to somebody whose Plus is from one", ["plus"], true, true],
    ["while it is on sale", ["plus", "plusForTwo"], false, true],
    ["to nobody else", ["plus"], false, false],
  ])("says a plan for two could not be loaded %s", async (_who, features, shared, said) => {
    const api = fakeApi({
      "GET /user-profile": () => ({ email: null }),
      "GET /user-profile/email": () => ({ email: null }),
      "GET /features": () => ({ features }),
      "GET /me/entitlements": () => ({ plus: shared, until: null, source: null, shared }),
      "GET /plus-sharing": () => fail("client", 400),
    });
    await render(
      withApi(<SettingsSecurity offline={false} changePassword={LINK} />, api.client).ui,
    );
    await screen.findByTestId("settings-plan-name");
    expect(api.calls.some((c) => c.path === "/plus-sharing")).toBe(true);
    await waitFor(() =>
      expect(screen.queryByTestId("plus-for-two-unavailable") !== null).toBe(said),
    );
  });
});
