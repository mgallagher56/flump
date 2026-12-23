import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import { termsLines, termsScreenWords, termsStart } from "@flump/copy/terms";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { TermsStatus } from "~/features/legal/terms";
import { DELETE_ACCOUNT_CONFIRMATION, DELETE_ACCOUNT_INTENT } from "~/features/settings/account";
import { TermsAcceptanceScreen } from "./TermsAcceptanceScreen";
import type { TermsAcceptanceScreenProps } from "./TermsAcceptanceScreen";

// The global test setup stubs parts of react-router; the form and fetcher need the real ones.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const page = (version: string, path: string, changed = false) => ({
  version,
  updated: "25 November 2026",
  effectiveFrom: "2026-11-25",
  path,
  changed,
});

const TODAY = "2026-12-25";
const firstTime: TermsStatus = {
  required: true,
  agreed: false,
  firstTime: true,
  terms: page("0.1", "/terms"),
  privacyNotice: page("0.2", "/privacy"),
};

/** The props the next render uses; set by setup() before each render. */
let screenProps: Partial<TermsAcceptanceScreenProps> = {};
const download = vi.fn(async () => undefined);

function Screen() {
  return (
    <TermsAcceptanceScreen
      status={firstTime}
      words={termsScreenWords(screenProps.status ?? firstTime, TODAY)}
      marketingOrigin="https://flump.example/"
      next="/app"
      download={download}
      {...screenProps}
    />
  );
}

function setup(props: Partial<TermsAcceptanceScreenProps> = {}) {
  screenProps = props;
  download.mockClear();
  const posted: Array<Record<string, FormDataEntryValue>> = [];
  const deletes: Array<Record<string, FormDataEntryValue>> = [];
  const Stub = createRoutesStub([
    {
      path: "/terms-acceptance",
      Component: Screen,
      action: async ({ request }) => {
        posted.push(Object.fromEntries(await request.formData()));
        return null;
      },
    },
    {
      path: "/app/settings",
      action: async ({ request }) => {
        deletes.push(Object.fromEntries(await request.formData()));
        return { outcome: "recent_login_required" };
      },
    },
  ]);
  render(<Stub initialEntries={["/terms-acceptance"]} />);
  return { posted, deletes, download };
}

/** The page's words, without the note each link adds for screen readers. */
const said = () =>
  screen.getByTestId("terms-acceptance").textContent?.replaceAll(" (opens in a new tab)", "");

describe("<TermsAcceptanceScreen />", () => {
  it("asks a new person to agree to the terms and only to read the privacy notice", async () => {
    setup();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Please read and agree to our terms" }),
    ).toBeTruthy();
    const termsLinks = screen.getAllByRole("link", { name: "terms of use (opens in a new tab)" });
    expect(termsLinks).toHaveLength(2);
    for (const link of termsLinks) {
      expect(link.getAttribute("href")).toBe("https://flump.example/terms");
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
    expect(
      screen
        .getByRole("link", { name: "privacy notice (opens in a new tab)" })
        .getAttribute("href"),
    ).toBe("https://flump.example/privacy");
    expect(screen.getByText(/You do not need to agree to it\./)).toBeTruthy();
    expect(
      screen.getByText(/By selecting Agree and continue, you agree to the/, { selector: "p" }),
    ).toBeTruthy();
    // No checkbox to tick while the news list is not open.
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(document.body.textContent).not.toMatch(/consent|marketing/i);
  });

  it("offers news in a group of its own, unticked, and agreeing works either way", async () => {
    const { posted } = setup({ offerNews: true });
    const box = await screen.findByRole<HTMLInputElement>("checkbox", {
      name: NEWS_EMAIL_CONSENT.label,
    });
    expect(box.checked).toBe(false);
    expect(box.required).toBe(false);
    expect(within(screen.getByRole("group", { name: "Optional" })).getByRole("checkbox")).toBe(box);
    expect(screen.getByText(NEWS_EMAIL_CONSENT.hint)).toBeTruthy();
    const agree = screen.getByRole("button", { name: "Agree and continue" });
    fireEvent.click(agree);
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).not.toHaveProperty("news");
    fireEvent.click(box);
    fireEvent.click(agree);
    await waitFor(() => expect(posted).toHaveLength(2));
    expect(posted[1]).toMatchObject({
      news: "yes",
      newsConsentVersion: NEWS_EMAIL_CONSENT.version,
    });
  });

  it("never offers news to a person asked again after a change", async () => {
    setup({ offerNews: true, status: { ...firstTime, firstTime: false } });
    await screen.findByTestId("terms-acceptance");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("says the shared sentences word for word, with its links inside them", async () => {
    const privacyChanged = {
      ...firstTime,
      firstTime: false,
      privacyNotice: page("0.3", "/privacy", true),
    };
    for (const status of [firstTime, privacyChanged]) {
      setup({ status });
      await screen.findByTestId("terms-acceptance");
      const { terms, privacy, button } = termsLines(status);
      for (const line of [terms, privacy, button]) {
        expect(said()).toContain(line ?? "");
      }
      cleanup();
    }
  });

  it("says when the terms start to someone who must agree before that day", async () => {
    const terms = { ...page("0.8", "/terms", true), effectiveFrom: "2027-01-12" };
    const status = { ...firstTime, firstTime: false, terms };
    setup({ status });
    await screen.findByTestId("terms-acceptance");
    expect(said()).toContain(
      `${termsLines(status).button} ${termsStart(status, TODAY) ?? "missing"}`,
    );
    cleanup();
    setup({ status, words: termsScreenWords(status, "2027-01-12") });
    await screen.findByTestId("terms-acceptance");
    expect(said()).not.toContain("They apply from");
  });

  it("posts the versions it showed and where to go next", async () => {
    const { posted } = setup({ next: "/app/budget" });
    fireEvent.click(await screen.findByRole("button", { name: "Agree and continue" }));
    await waitFor(() =>
      expect(posted).toEqual([
        { termsVersion: "0.1", privacyNoticeVersion: "0.2", next: "/app/budget" },
      ]),
    );
  });

  it("says the terms changed, with the same agreement", async () => {
    setup({
      status: {
        ...firstTime,
        firstTime: false,
        terms: page("0.2", "/terms", true),
        privacyNotice: page("0.2", "/privacy"),
      },
    });
    expect(await screen.findByRole("heading", { name: "Our terms have changed" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Agree and continue" })).toBeTruthy();
  });

  it("names both pages when both changed", async () => {
    setup({
      status: {
        ...firstTime,
        firstTime: false,
        terms: page("0.2", "/terms", true),
        privacyNotice: page("0.3", "/privacy", true),
      },
    });
    expect(
      await screen.findByRole("heading", { name: "Our terms and privacy notice have changed" }),
    ).toBeTruthy();
  });

  it("asks only to read a changed privacy notice, never to agree to it", async () => {
    setup({
      status: { ...firstTime, firstTime: false, privacyNotice: page("0.3", "/privacy", true) },
    });
    expect(
      await screen.findByRole("heading", { name: "Our privacy notice has changed" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agree and continue" })).toBeNull();
    expect(screen.queryByRole("link", { name: /terms of use/ })).toBeNull();
    expect(screen.queryByText(/If you do not agree/)).toBeNull();
    expect(
      screen.getByText(
        "If you would rather not continue, you can still download your data or delete your account.",
      ),
    ).toBeTruthy();
  });

  // 11 December 2026: privacy notice 0.7 applies at once, terms 0.2 only from 25 December. The
  // backend lists the terms this person already agreed to (0.1), as those still stand.
  const privacyOnly: TermsStatus = {
    required: true,
    agreed: false,
    firstTime: false,
    terms: page("0.1", "/terms"),
    privacyNotice: {
      ...page("0.7", "/privacy", true),
      updated: "11 December 2026",
      effectiveFrom: "2026-12-11",
    },
  };

  it("on a privacy notice change alone, asks to read it and carry on under the terms they agreed to", async () => {
    const { posted } = setup({ status: privacyOnly, next: "/app" });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Our privacy notice has changed" }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "privacy notice (opens in a new tab)" })
        .getAttribute("href"),
    ).toBe("https://flump.example/privacy");
    expect(
      screen.getByText(
        "By selecting Continue, you carry on under the terms of use you agreed to before (version 0.1).",
      ),
    ).toBeTruthy();
    // Nothing about agreeing to new terms, no date for a change, and no "Not now".
    expect(screen.queryByText(/If you do not agree/)).toBeNull();
    expect(screen.queryByText(/apply from/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Not now" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(posted).toEqual([{ termsVersion: "0.1", privacyNoticeVersion: "0.7", next: "/app" }]),
    );
  });

  it("after that, offers terms 0.2 early with its date and a way to carry on", async () => {
    const { posted } = setup({
      status: {
        required: false,
        agreed: false,
        firstTime: false,
        terms: {
          ...page("0.2", "/terms", true),
          updated: "11 December 2026",
          effectiveFrom: "2026-12-25",
        },
        privacyNotice: { ...privacyOnly.privacyNotice, changed: false },
      },
      next: "/app",
    });
    expect(await screen.findByRole("heading", { name: "Our terms have changed" })).toBeTruthy();
    expect(
      screen.getByText("These changes apply from 25 December 2026. You can carry on until then."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Not now" }).getAttribute("href")).toBe("/app");
    fireEvent.click(screen.getByRole("button", { name: "Agree and continue" }));
    await waitFor(() =>
      expect(posted).toEqual([{ termsVersion: "0.2", privacyNoticeVersion: "0.7", next: "/app" }]),
    );
  });

  it("on 25 December, asks to agree to terms 0.2 with no way to put it off", async () => {
    setup({
      status: {
        required: true,
        agreed: false,
        firstTime: false,
        terms: {
          ...page("0.2", "/terms", true),
          updated: "11 December 2026",
          effectiveFrom: "2026-12-25",
        },
        privacyNotice: { ...privacyOnly.privacyNotice, changed: false },
      },
    });
    expect(await screen.findByRole("heading", { name: "Our terms have changed" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Agree and continue" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Not now" })).toBeNull();
    expect(screen.getByText(/^If you do not agree, you cannot use Flump\./)).toBeTruthy();
  });

  it("offers a coming change early, with a way to carry on and no data actions", async () => {
    setup({
      status: {
        ...firstTime,
        required: false,
        firstTime: false,
        terms: { ...page("0.2", "/terms", true), effectiveFrom: "2026-12-09" },
      },
      next: "/app",
    });
    expect(
      await screen.findByText(
        "These changes apply from 9 December 2026. You can carry on until then.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Not now" }).getAttribute("href")).toBe("/app");
    expect(screen.queryByTestId("terms-data-actions")).toBeNull();
  });

  it("explains a version that changed while reading", async () => {
    setup({ words: termsScreenWords(firstTime, TODAY, "changed") });
    expect((await screen.findByRole("alert")).textContent).toContain(
      "The terms or privacy notice changed while you were reading. Read the new versions.",
    );
  });

  it("lets a person who does not agree download their data", async () => {
    const { download } = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Download your data" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
  });

  it("with nothing to download, offers only deletion and the line under the button says so", async () => {
    setup({ offerDownload: false });
    expect(
      await screen.findByText(
        "If you do not agree, you cannot use Flump. You can still delete your account.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download your data" })).toBeNull();
    expect(screen.queryByText(/download your data first/)).toBeNull();
    expect(screen.getByText("This deletes your Flump account.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Delete account/ })).toBeTruthy();
  });

  it("with data to download, the line names both", async () => {
    setup({ offerDownload: true });
    expect(
      await screen.findByText(
        "If you do not agree, you cannot use Flump. You can still download your data or delete your account.",
      ),
    ).toBeTruthy();
  });

  it("lets a person who does not agree delete their account, coming back here to sign in again", async () => {
    const { deletes } = setup();
    fireEvent.click(await screen.findByTestId("delete-account-trigger"));
    fireEvent.change(screen.getByLabelText(/to confirm/i), {
      target: { value: DELETE_ACCOUNT_CONFIRMATION },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    await waitFor(() =>
      expect(deletes).toEqual([
        { intent: DELETE_ACCOUNT_INTENT, confirmation: DELETE_ACCOUNT_CONFIRMATION },
      ]),
    );
    expect(await screen.findByRole("button", { name: /sign in again/i })).toBeTruthy();
  });

  it("lets a person who does not agree sign out", async () => {
    setup();
    const actions = await screen.findByTestId("terms-acceptance");
    const signOut = within(actions).getByRole("button", { name: "Sign out" });
    const form = signOut.closest("form");
    expect(form?.getAttribute("action")).toBe("/logout");
    expect(form?.getAttribute("method")).toBe("post");
  });

  it("renders a welcome panel for first-time users with decorative art hidden and the terms card tree unchanged", async () => {
    setup({ next: "/app/budget" });
    await screen.findByTestId("terms-acceptance");
    const welcome = screen.getByTestId("terms-welcome-panel");
    expect(welcome.getAttribute("aria-hidden")).toBeNull();
    // The welcome title and lead are exposed text: no aria-hidden on them or any ancestor, and
    // each is a paragraph, not a heading.
    const title = within(welcome).getByText("Welcome to Flump");
    const lead = within(welcome).getByText(
      "Your money, in one clear picture. First the agreement, then four short steps.",
    );
    for (const text of [title, lead]) {
      expect(text.closest('[aria-hidden="true"]')).toBeNull();
      expect(text.tagName).toBe("P");
    }
    expect(within(welcome).queryAllByRole("heading")).toHaveLength(0);
    expect(welcome.querySelectorAll("h1, h2, h3, h4, h5, h6, [role='heading']")).toHaveLength(0);
    expect(
      welcome.querySelectorAll(
        'a[href], button, input, select, textarea, summary, [contenteditable="true"], [tabindex]:not([tabindex="-1"])',
      ),
    ).toHaveLength(0);
    // The terms h1 is the only h1 on the screen and the first heading read.
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(screen.getAllByRole("heading")[0]).toBe(h1s[0]);
    expect(h1s[0]?.textContent).toBe("Please read and agree to our terms");
    const svg = welcome.querySelector('svg[data-variant="document"][data-scene="onboarding"]');
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.closest('[aria-hidden="true"]')).not.toBeNull();
    const orbs = [...welcome.querySelectorAll("[data-orb-tone]")];
    expect(orbs.map((el) => el.getAttribute("data-orb-tone"))).toEqual([
      "sky",
      "violet",
      "teal",
      "rose",
    ]);
    for (const orb of orbs) {
      expect(orb.getAttribute("aria-hidden")).toBe("true");
      expect(orb.closest('[aria-hidden="true"]')).not.toBeNull();
    }
    expect(welcome.querySelector("[data-orb-group]")).toBeNull();

    const termsCard = document.querySelector<HTMLElement>(
      'section[aria-labelledby="terms-acceptance-heading"]',
    );
    expect(termsCard).not.toBeNull();
    expect([...termsCard.children].map((el) => el.tagName)).toEqual(["H1", "P", "P", "FORM", "P"]);
    expect(
      Boolean(termsCard.compareDocumentPosition(welcome) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(
      within(termsCard)
        .getAllByRole("link")
        .map((link) => ({
          name: link.textContent,
          href: link.getAttribute("href"),
          target: link.getAttribute("target"),
          rel: link.getAttribute("rel"),
        })),
    ).toEqual([
      {
        name: "terms of use (opens in a new tab)",
        href: "https://flump.example/terms",
        target: "_blank",
        rel: "noopener noreferrer",
      },
      {
        name: "privacy notice (opens in a new tab)",
        href: "https://flump.example/privacy",
        target: "_blank",
        rel: "noopener noreferrer",
      },
      {
        name: "terms of use (opens in a new tab)",
        href: "https://flump.example/terms",
        target: "_blank",
        rel: "noopener noreferrer",
      },
    ]);
    expect([...termsCard.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      "Read our terms of use (opens in a new tab) (version 0.1, 25 November 2026). They are the agreement between you and Flump.",
      "Please also read our privacy notice (opens in a new tab) (version 0.2). It explains what we hold about you and why. You do not need to agree to it.",
      "By selecting Agree and continue, you agree to the terms of use (opens in a new tab).",
      "If you do not agree, you cannot use Flump. You can still download your data or delete your account.",
    ]);
    const form = termsCard.querySelector("form");
    expect(form.getAttribute("method")?.toLowerCase()).toBe("post");
    expect(form.getAttribute("action")).toBe("/terms-acceptance");
    expect(
      [...form.querySelectorAll("input")].map((input) => ({
        type: input.type,
        name: input.name,
        value: input.value,
      })),
    ).toEqual([
      { type: "hidden", name: "termsVersion", value: "0.1" },
      { type: "hidden", name: "privacyNoticeVersion", value: "0.2" },
      { type: "hidden", name: "next", value: "/app/budget" },
    ]);
    expect(
      within(termsCard)
        .getAllByRole<HTMLButtonElement>("button")
        .map((btn) => ({
          type: btn.type,
          name: btn.textContent,
        })),
    ).toEqual([{ type: "submit", name: "Agree and continue" }]);
    expect(within(termsCard).queryByRole("checkbox")).toBeNull();
  });

  it.each([
    ["terms changed", { ...firstTime, firstTime: false, terms: page("0.2", "/terms", true) }],
    [
      "privacy notice changed",
      { ...firstTime, firstTime: false, privacyNotice: page("0.3", "/privacy", true) },
    ],
    [
      "upcoming change",
      {
        ...firstTime,
        required: false,
        firstTime: false,
        terms: { ...page("0.2", "/terms", true), effectiveFrom: "2026-12-09" },
      },
    ],
  ])("omits the welcome panel for returning users (%s)", async (_label, status) => {
    setup({ status });
    expect(await screen.findByTestId("terms-acceptance")).toBeTruthy();
    expect(screen.queryByTestId("terms-welcome-panel")).toBeNull();
    expect(screen.queryByText("Welcome to Flump")).toBeNull();
  });
});
