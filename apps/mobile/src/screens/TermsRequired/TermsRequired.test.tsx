import { AcceptTermsRequest } from "@flump/api-contract";
import type { TermsStatusResponse } from "@flump/api-contract";
import { TERMS_ERRORS, TERMS_PHONE, TERMS_WAY_OUT } from "@flump/copy/terms";
import { act, render, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TermsRequired } from "./TermsRequired";

const ORIGIN = "https://m.test.invalid";
const ROUTE = "/user-profile/terms-acceptance";

const page = (version: string, path: string, changed = false) => ({
  version,
  updated: "25 November 2026",
  effectiveFrom: "2026-11-25",
  path,
  changed,
});
const FIRST_TIME: TermsStatusResponse = {
  required: true,
  agreed: false,
  firstTime: true,
  terms: page("0.7", "/terms"),
  privacyNotice: page("0.15", "/privacy"),
};
const agreed: FakeRoute = (body) => ({
  ...AcceptTermsRequest.parse(body),
  recorded: true,
});

async function open(read: FakeRoute, write: FakeRoute = agreed) {
  const api = fakeApi({ [`GET ${ROUTE}`]: read, [`POST ${ROUTE}`]: write });
  const onRetry = jest.fn();
  const onSignOut = jest.fn();
  await render(
    withApi(
      <TermsRequired marketingOrigin={ORIGIN} onRetry={onRetry} onSignOut={onSignOut} />,
      api.client,
    ).ui,
  );
  const sent = () => api.calls.filter((call) => call.method === "POST").map((call) => call.body);
  return { onRetry, onSignOut, sent, user: userEvent.setup() };
}

describe("TermsRequired", () => {
  it("shows both documents, takes the agreement in the app and carries on", async () => {
    const link = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { onRetry, onSignOut, sent, user } = await open(() => FIRST_TIME);
    expect(
      await screen.findByRole("header", { name: "Please read and agree to our terms" }),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId("terms-read-terms"));
    await user.press(screen.getByTestId("terms-read-privacy"));
    expect(link.mock.calls).toEqual([[`${ORIGIN}/terms?app=1`], [`${ORIGIN}/privacy?app=1`]]);
    expect(screen.getByText(TERMS_WAY_OUT.agree)).toBeOnTheScreen();
    expect(sent()).toEqual([]);
    expect(onRetry).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Agree and continue" }));
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    // Exactly the versions the person was shown.
    expect(sent()).toEqual([{ termsVersion: "0.7", privacyNoticeVersion: "0.15" }]);
    await user.press(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    link.mockRestore();
  });

  it("on a privacy notice change alone, asks only to read it and never to agree", async () => {
    await open(() => ({
      ...FIRST_TIME,
      firstTime: false,
      privacyNotice: page("0.16", "/privacy", true),
    }));
    expect(
      await screen.findByRole("header", { name: "Our privacy notice has changed" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Continue" })).toBeOnTheScreen();
    expect(screen.queryByTestId("terms-read-terms")).toBeNull();
    expect(screen.queryByText(/you agree to the terms/)).toBeNull();
  });

  it("a version that changed while reading: records nothing, says so and shows the new one", async () => {
    let reads = 0;
    const { onRetry, sent, user } = await open(
      () => (reads++ === 0 ? FIRST_TIME : { ...FIRST_TIME, terms: page("0.8", "/terms") }),
      (body) =>
        AcceptTermsRequest.parse(body).termsVersion === "0.7" ? fail("client", 409) : agreed(body),
    );
    await user.press(await screen.findByTestId("terms-accept"));
    expect(await screen.findByText(/version 0\.8/)).toBeOnTheScreen();
    expect(screen.getByTestId("terms-error")).toHaveTextContent(TERMS_ERRORS.changed);
    expect(onRetry).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("terms-accept"));
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    expect(sent().at(-1)).toMatchObject({ termsVersion: "0.8" });
  });

  it("agreed meanwhile elsewhere: carries on and never says that anything changed", async () => {
    const { onRetry, sent } = await open(() => ({
      ...FIRST_TIME,
      required: false,
      agreed: true,
      firstTime: false,
    }));
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/has changed|have changed/)).toBeNull();
    expect(screen.queryByTestId("terms-accept")).toBeNull();
    expect(sent()).toEqual([]);
  });

  it("an answer that comes after the person left the screen takes them nowhere", async () => {
    const saved = Promise.withResolvers<void>();
    const { onRetry, sent, user } = await open(
      () => FIRST_TIME,
      async (body) => {
        await saved.promise;
        return agreed(body);
      },
    );
    await user.press(await screen.findByTestId("terms-accept"));
    await waitFor(() => expect(sent()).toHaveLength(1));
    await screen.unmount();
    await act(async () => saved.resolve());
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("tells a screen reader of the wait, then takes it to the heading that came", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const focused = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => {});
    // React Native's own test double, which keeps what the tests above it did.
    focused.mockClear();
    await open(() => FIRST_TIME);
    await screen.findByTestId("terms-accept");
    expect(announce).toHaveBeenCalledWith(TERMS_PHONE.loading);
    expect(focused).toHaveBeenCalledTimes(1);
    expect(focused).toHaveBeenCalledWith(
      expect.objectContaining({
        props: expect.objectContaining({ children: "Please read and agree to our terms" }),
      }),
      "focus",
    );
    jest.restoreAllMocks();
  });

  it("a save that fails says so and can be tried again", async () => {
    let writes = 0;
    const { onRetry, user } = await open(
      () => FIRST_TIME,
      (body) => (writes++ === 0 ? fail("server", 500) : agreed(body)),
    );
    await user.press(await screen.findByTestId("terms-accept"));
    expect(await screen.findByTestId("terms-error")).toHaveTextContent(TERMS_ERRORS.failed);
    expect(onRetry).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("terms-accept"));
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("terms-error")).toBeNull();
  });

  it("documents that cannot be read: no agreement is offered, only Try again", async () => {
    let reads = 0;
    const { user } = await open(() => (reads++ === 0 ? fail("unavailable") : FIRST_TIME));
    expect(await screen.findByTestId("terms-load-failed")).toHaveTextContent(
      TERMS_PHONE.loadFailed,
    );
    expect(screen.queryByTestId("terms-accept")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("terms-accept")).toBeOnTheScreen();
  });

  it("without onSignOut, offers no Sign out", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });

  it("a decorative welcome panel above the card, hidden from screen readers and without words (A6)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} />
      </ThemeProvider>,
    );
    const panel = screen.getByTestId("terms-welcome-panel", { includeHiddenElements: true });
    expect(panel.props.accessibilityElementsHidden).toBe(true);
    expect(panel.props.importantForAccessibility).toBe("no-hide-descendants");
    // The picture alone: no heading or words of the panel's own.
    expect(
      within(panel).getByTestId("terms-welcome-picture", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(within(panel).queryAllByRole("header", { includeHiddenElements: true })).toHaveLength(0);
    // The card heads with its words alone: no logo under the panel.
    expect(JSON.stringify(screen.toJSON())).not.toContain("RNSVGRadialGradient");
  });

  it("the welcome panel is the card's column, centred: never stretched left of a tablet's centre", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} />
      </ThemeProvider>,
    );
    const panel = screen.getByTestId("terms-welcome-panel", { includeHiddenElements: true });
    const style = viewStyle(panel.props.style);
    // Stretched and held to 560, it started at the left edge of a 720 column, off the card.
    expect(style.maxWidth).toBe(560);
    expect(style.width).toBe("100%");
    expect(style.alignSelf).toBeUndefined();
  });

  it("the data rights sit under the card as quiet rows, with Sign out, not in it (A6)", async () => {
    await renderWithSession(
      <TermsRequired
        marketingOrigin={ORIGIN}
        onRetry={() => {}}
        onSignOut={() => {}}
        onDeleteAccount={() => {}}
      />,
      fakeApp(),
    );
    const card = within(screen.getByTestId("status-card"));
    expect(card.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
    expect(card.queryByTestId("account-data-actions")).toBeNull();
    expect(card.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.getByTestId("account-data-actions")).toBeOnTheScreen();
    // Quiet: no divider over the delete row.
    expect(
      viewStyle(screen.getByTestId("account-data-delete").props.style).borderTopWidth,
    ).toBeUndefined();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(
      <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} onSignOut={() => {}} />,
    );
  });
});
