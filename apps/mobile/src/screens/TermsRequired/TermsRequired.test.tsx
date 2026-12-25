import { AcceptTermsRequest } from "@flump/api-contract";
import type { TermsStatusResponse } from "@flump/api-contract";
import { TERMS_ERRORS, TERMS_PHONE, TERMS_WAY_OUT_SECTION } from "@flump/copy/terms";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Linking } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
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
const words = (title: string) => ({
  title,
  version: "0.7",
  updated: "25 November 2026",
  reviewNote: "Not reviewed.",
  intro: `The words of ${title}`,
  sections: [],
});
const agreed: FakeRoute = (body) => ({
  ...AcceptTermsRequest.parse(body),
  recorded: true,
});

async function open(read: FakeRoute, write: FakeRoute = agreed) {
  const api = fakeApi({
    [`GET ${ROUTE}`]: read,
    [`POST ${ROUTE}`]: write,
    "GET /user-profile/legal-documents/terms": () => words("Terms of use"),
    "GET /user-profile/legal-documents/privacy": () => words("Privacy notice"),
  });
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
    for (const [row, title] of [
      ["terms-read-terms", "Terms of use"],
      ["terms-read-privacy", "Privacy notice"],
    ] as const) {
      await user.press(screen.getByTestId(row));
      expect(await screen.findByText(`The words of ${title}`)).toBeOnTheScreen();
      await user.press(screen.getByRole("button", { name: "Done" }));
      expect(screen.queryByTestId("legal-reader-done")).toBeNull();
    }
    // Both were read without leaving the app.
    expect(link).not.toHaveBeenCalled();
    expect(screen.getByText(TERMS_WAY_OUT_SECTION.agree.alone ?? "")).toBeOnTheScreen();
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

  it("says when the terms start to someone agreeing before that day, and not after", async () => {
    const terms = { ...page("0.8", "/terms", true), effectiveFrom: "2999-01-12" };
    await open(() => ({ ...FIRST_TIME, firstTime: false, terms }));
    expect(
      await screen.findByText(/you agree to the terms of use\. They apply from 12 January 2999\./),
    ).toBeOnTheScreen();
    await screen.unmount();
    await open(() => FIRST_TIME);
    expect(await screen.findByText(/you agree to the terms of use\./)).toBeOnTheScreen();
    expect(screen.queryByText(/They apply from/)).toBeNull();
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
    expect(await screen.findByText(/Version 0\.8/)).toBeOnTheScreen();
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
    const api = fakeApi({ [`GET ${ROUTE}`]: () => FIRST_TIME });
    await render(
      withApi(<TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} />, api.client).ui,
    );
    expect(await screen.findByTestId("terms-way-out")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });

  it("the way out waits for the form it sits under, so its rows never move, and is there on a failure", async () => {
    const read = Promise.withResolvers<TermsStatusResponse>();
    let reads = 0;
    const { user } = await open(() => (reads++ === 0 ? fail("unavailable") : read.promise));
    await screen.findByTestId("terms-load-failed");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("terms-loading")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    await act(async () => read.resolve(FIRST_TIME));
    expect(await screen.findByTestId("terms-accept")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
  });

  it("holds the page to one column of 560, centred on a tablet", async () => {
    await open(() => FIRST_TIME);
    expect(viewStyle(screen.getByTestId("terms-column").props.style)).toMatchObject({
      maxWidth: 560,
      width: "100%",
      alignSelf: "center",
    });
  });

  it("the agree button fills that column on an iPad", async () => {
    const window = { width: 1080, height: 810, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await open(() => FIRST_TIME);
    expect(viewStyle(screen.getByTestId("terms-accept").props.style).maxWidth).toBeUndefined();
    dimensions.mockRestore();
  });

  it("the way out is three rows: download, delete and sign out, under the words that offer them", async () => {
    const onDeleteAccount = jest.fn();
    const app = fakeApp();
    const api = fakeApi({ [`GET ${ROUTE}`]: () => FIRST_TIME });
    await renderWithSession(
      withApi(
        <TermsRequired
          marketingOrigin={ORIGIN}
          onRetry={() => {}}
          onSignOut={() => {}}
          onDeleteAccount={onDeleteAccount}
        />,
        api.client,
      ).ui,
      app,
    );
    expect(await screen.findByText(TERMS_WAY_OUT_SECTION.agree.body)).toBeOnTheScreen();
    const rows = within(screen.getByTestId("terms-way-out")).getAllByRole("button");
    expect(rows.map((row) => String(row.props.testID))).toEqual([
      "terms-download",
      "delete-account-open",
      "terms-sign-out",
    ]);
    await fireEvent.press(screen.getByRole("button", { name: "Delete your account" }));
    expect(onDeleteAccount).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Download your data" }));
    await fireEvent.press(screen.getByTestId("export-spreadsheet-button"));
    expect(app.accountData.exportData.mock.calls).toEqual([["csv"]]);
    // What happened is said on the sheet, which stays open until it is closed.
    expect(within(screen.getByTestId("download-data-sheet")).getByRole("alert")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("download-data-close"));
    expect(screen.queryByTestId("download-data-sheet")).toBeNull();
  });

  it("a download sheet that is open stays open while the versions are read again", async () => {
    let reads = 0;
    const api = fakeApi({
      [`GET ${ROUTE}`]: () => (reads++ === 0 ? fail("unavailable") : new Promise(() => {})),
    });
    await renderWithSession(
      withApi(
        <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} onDeleteAccount={() => {}} />,
        api.client,
      ).ui,
      fakeApp(),
    );
    const again = await screen.findByRole("button", { name: "Try again" });
    await fireEvent.press(screen.getByRole("button", { name: "Download your data" }));
    await fireEvent.press(again);
    expect(await screen.findByTestId("terms-loading")).toBeOnTheScreen();
    expect(screen.queryByTestId("terms-download")).toBeNull();
    expect(screen.getByTestId("download-data-sheet")).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(
      <TermsRequired marketingOrigin={ORIGIN} onRetry={() => {}} onSignOut={() => {}} />,
    );
  });
});
