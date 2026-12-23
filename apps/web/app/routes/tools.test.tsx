import type { HouseholdChildBenefitChargeResponse, HouseholdResponse } from "@flump/api-contract";
import { expectPageRules } from "@repo/ui/testing";
import { getToolEntry, getToolGuide, TOOL_CATALOGUE, TOOL_SLUGS } from "@repo/ui/tools";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { CSSProperties, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { clearChildcareHandOver, peekChildcareHandOver } from "~/features/budget/childcareHandOver";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { resetRememberedRootUser } from "~/hooks/useRootUser";
import { OutsideUk } from "~/testUtils/outsideUk";
import { loader as slugLoader, meta as slugMeta, ToolDetailPage } from "./tools.$slug";
import ToolsIndex, { meta as indexMeta } from "./tools._index";

const navigate = vi.fn();
const rootData =
  vi.fn<() => { user: unknown; userProfile?: { enabledPages: Array<string> } } | undefined>();
vi.mock("react-router", async (importOriginal) => ({
  redirect: (await importOriginal<typeof import("react-router")>()).redirect,
  useNavigate: () => navigate,
  useLoaderData: vi.fn(),
  // The root data: none (signed out) unless a test says otherwise.
  useRouteLoaderData: () => rootData(),
  Link: ({
    children,
    to,
    style,
    className,
  }: {
    children: ReactNode;
    to: string;
    style?: CSSProperties;
    className?: string;
  }) => (
    <a className={className} href={to} style={style}>
      {children}
    </a>
  ),
}));

/** Signed out unless a test says otherwise; the page reads the session without redirecting. */
const getAuthSession = vi.fn<
  (
    args: unknown,
    options: { ensureSignedIn: boolean },
  ) => Promise<{
    user: { id: string } | null;
    accessToken: string | null;
    headers: undefined;
  }>
>(async () => ({ user: null, accessToken: null, headers: undefined }));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (args: unknown, options: { ensureSignedIn: boolean }) =>
    getAuthSession(args, options),
}));

const backendFetch =
  vi.fn<
    (
      endpoint: string,
      init: { accessToken: string },
    ) => Promise<HouseholdResponse | HouseholdChildBenefitChargeResponse>
  >();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (endpoint: string, init: { accessToken: string }) => backendFetch(endpoint, init),
}));

import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs, Params } from "react-router";
import { BackendError } from "~/services/backend-error";

// The real class: the mock above keeps only what the page uses.
const { RouterContextProvider } =
  await vi.importActual<typeof import("react-router")>("react-router");

/** Loader arguments for a request and its route params; the loader reads only these two. */
const loaderArgs = (request: Request, params: Params): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/tools/:slug",
  params,
  context: new RouterContextProvider(),
});

/** The Response a loader throws; throws when it resolves or throws anything else. */
const thrownBy = async (pending: Promise<unknown>): Promise<Response> => {
  try {
    await pending;
  } catch (error: unknown) {
    if (error instanceof Response) {
      return error;
    }
    throw error;
  }
  throw new Error("expected the loader to throw a Response");
};

async function renderTool(slug: string) {
  const res = await slugLoader(loaderArgs(new Request(`http://localhost/tools/${slug}`), { slug }));
  vi.mocked(useLoaderData).mockReturnValue(res);
  return render(<ToolDetailPage />);
}

const BANNED = [
  /ENGINE/,
  /mathematically/i,
  /guaranteed/i,
  /\bsyncs\b/i,
  /\bmonitors\b/i,
  /tax trap/i,
];

describe("Tools Routes", () => {
  it("renders ToolsIndex with every catalogue title in catalogue order", () => {
    render(<ToolsIndex />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Calculators",
      }),
    ).toBeDefined();
    const titles = within(screen.getByRole("list", { name: "Calculators" }))
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(titles).toEqual(TOOL_CATALOGUE.map((t) => t.title));
  });

  it("puts no notice on the index and drops the saved-data claim", () => {
    const { container } = render(<ToolsIndex />);
    expect(container.querySelectorAll('[role="note"]')).toHaveLength(0);
    expectPageRules(container, { projectionNotices: 0 });
    expect(container.textContent).not.toMatch(/nothing you enter is saved/i);
    for (const pattern of BANNED) {
      expect(container.textContent).not.toMatch(pattern);
    }
  });

  it("titles the index by the feature's one name, with the beta wording in its description", () => {
    const tags = indexMeta({} as any);
    expect(tags).toContainEqual({ title: "Calculators | Flump" });
    expect(tags).toContainEqual({
      name: "description",
      content:
        "Free during the beta, for UK debt, mortgages, student loans and tax. No account needed.",
    });
  });

  it("leads the index with debt and lists the income above £100,000 tool last", () => {
    render(<ToolsIndex />);
    const hrefs = within(screen.getByRole("list", { name: "Calculators" }))
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"))
      .filter((h) => h?.startsWith("/tools/"));
    expect(hrefs[0]).toBe("/tools/uk-debt-snowball-vs-avalanche-calculator");
    expect(hrefs.at(-1)).toBe("/tools/uk-100k-tax-trap-calculator");
  });

  it.each(TOOL_SLUGS)("%s: signed in, offers no waitlist and no second footer", async (slug) => {
    rootData.mockReturnValue({ user: { id: "user_1" } });
    try {
      await renderTool(slug);
      const calculator = screen.getByRole("region", { name: "Calculator" });
      expect(
        within(calculator).queryByRole("button", { name: /waitlist|save|sign up/i }),
      ).toBeNull();
      expect(screen.queryByRole("contentinfo")).toBeNull();
    } finally {
      rootData.mockReturnValue(undefined);
      resetRememberedRootUser();
    }
  });

  it.each(TOOL_SLUGS)("%s: breadcrumb, h1 and one line, then the tool", async (slug) => {
    const { container } = await renderTool(slug);
    const entry = getToolEntry(slug);

    expect(screen.getByRole("heading", { level: 1, name: entry.title })).toBeDefined();
    const calculator = screen.getByRole("region", { name: "Calculator" });
    // The one line sits above the tool, and the embedded calculator repeats neither it nor a title.
    expect(screen.getAllByText(entry.description)).toHaveLength(1);
    expect(calculator.contains(screen.getByText(entry.description))).toBe(false);
    expect(within(calculator).queryAllByRole("heading", { level: 1 })).toHaveLength(0);
    // The tool's one button is the marketing site's one call to action, Join the waitlist (owner,
    // 20 Dec 2026), and nothing asks for an invite.
    expect(within(calculator).getByRole("button", { name: /Join the waitlist/ })).toBeDefined();
    expect(within(calculator).queryByText(/request an invite/i)).toBeNull();
    expect(calculator.hasAttribute("aria-describedby")).toBe(false);

    // Exactly one notice, and it is the calculator's own. Splitting a bill is a sum with no
    // projection in it, so that page alone has none (copy guide: one notice per projection surface).
    const notes = Array.from(container.querySelectorAll('[role="note"]'));
    expect(notes).toHaveLength(slug === "split-a-bill-calculator" ? 0 : 1);
    expect(notes.every((note) => calculator.contains(note))).toBe(true);

    // Before the tool: only the breadcrumb and the page header (h1 and description).
    const before = Array.from(container.querySelectorAll("nav, h1, p, [role='note'], img, span"))
      .filter((el) => el.compareDocumentPosition(calculator) & Node.DOCUMENT_POSITION_FOLLOWING)
      .filter((el) => !calculator.contains(el));
    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    for (const el of before) {
      const allowed =
        breadcrumb.contains(el) ||
        el.closest("h1") !== null ||
        el.closest("p")?.textContent === entry.description;
      expect(allowed, `unexpected ${el.tagName} "${el.textContent}" above the tool`).toBe(true);
    }

    // Guide and FAQ are closed native details, with their text in the markup.
    const details = Array.from(container.querySelectorAll("[data-tool-guide] details"));
    expect(details).toHaveLength(2);
    for (const d of details) {
      expect(d.hasAttribute("open")).toBe(false);
    }
    expect(container.textContent).toContain(getToolGuide(slug).faqs[0]?.a ?? "");
    expect(container.textContent).not.toMatch(/illustration only/i);
    for (const pattern of BANNED) {
      expect(container.textContent).not.toMatch(pattern);
    }
  });

  it("breadcrumb has no category crumb", async () => {
    await renderTool("uk-100k-tax-trap-calculator");
    const crumbs = within(screen.getByRole("navigation", { name: "Breadcrumb" })).getAllByRole(
      "listitem",
    );
    expect(crumbs.map((c) => c.textContent?.trim())).toEqual([
      "All calculators",
      "Pensions and income above £100,000",
    ]);
  });

  it("opens the guide for the income above £100,000 tool", async () => {
    await renderTool("uk-100k-tax-trap-calculator");
    fireEvent.click(document.querySelector("[data-tool-guide] summary"));
    expect(screen.getByRole("heading", { name: "What changes above £100,000" })).toBeDefined();
  });

  it("slug loader returns the requested tool or throws 404", async () => {
    const res = await slugLoader(
      loaderArgs(new Request("http://localhost/tools/uk-100k-tax-trap-calculator"), {
        slug: "uk-100k-tax-trap-calculator",
      }),
    );

    expect(res.tool).toBeDefined();
    expect(res.tool.slug).toBe("uk-100k-tax-trap-calculator");
    // The button goes to the waitlist on the sign-in page, not an invite request or the dropped
    // interactive preview.
    expect(res).not.toHaveProperty("previewHref");
    expect(res).not.toHaveProperty("inviteHref");

    await expect(
      slugLoader(
        loaderArgs(new Request("http://localhost/tools/unknown-calc"), { slug: "unknown-calc" }),
      ),
    ).rejects.toThrow();
  });

  it.each([
    ["mortgage-overpay-vs-isa", "mortgage-overpayment-vs-isa-calculator"],
    ["section-24-landlord-calculator", "section-24-landlord-tax-calculator"],
    ["overdraft-interest-calculator", "overdraft-cost-and-payoff-calculator"],
  ])("slug loader redirects %s to /tools/%s with a 301", async (from, to) => {
    const thrown = await thrownBy(
      slugLoader(loaderArgs(new Request(`http://localhost/tools/${from}`), { slug: from })),
    );
    expect(thrown).toBeInstanceOf(Response);
    expect(thrown.status).toBe(301);
    expect(thrown.headers.get("Location")).toBe(`/tools/${to}`);
  });

  it("keeps the query string when redirecting an alias", async () => {
    const thrown = await thrownBy(
      slugLoader(
        loaderArgs(new Request("http://localhost/tools/mortgage-overpay-vs-isa?utm_source=x&a=1"), {
          slug: "mortgage-overpay-vs-isa",
        }),
      ),
    );
    expect(thrown.status).toBe(301);
    expect(thrown.headers.get("Location")).toBe(
      "/tools/mortgage-overpayment-vs-isa-calculator?utm_source=x&a=1",
    );
  });

  it.each([
    ["UK-100k-Tax-Trap-Calculator", "uk-100k-tax-trap-calculator"],
    ["Mortgage-Overpay-VS-ISA", "mortgage-overpayment-vs-isa-calculator"],
  ])("matches %s case-insensitively and redirects to /tools/%s", async (from, to) => {
    const thrown = await thrownBy(
      slugLoader(loaderArgs(new Request(`http://localhost/tools/${from}?ref=1`), { slug: from })),
    );
    expect(thrown).toBeInstanceOf(Response);
    expect(thrown.status).toBe(301);
    expect(thrown.headers.get("Location")).toBe(`/tools/${to}?ref=1`);
  });

  it("slugMeta returns the catalogue meta title and description", () => {
    const tool = getToolEntry("uk-pay-rise-take-home-calculator");
    expect(slugMeta({ loaderData: { tool } } as any)).toEqual([
      { title: `${tool.metaTitle} | Flump` },
      { name: "description", content: tool.description },
    ]);
    expect(slugMeta({ loaderData: null } as any)).toEqual([
      { title: "Calculator not found | Flump" },
    ]);
  });

  it.each([
    ["an unknown slug", "unknown-calc"],
    ["a calculator that is not open yet", "student-loan-or-pension-calculator"],
  ])("404s %s with the plain not-found line", async (_name, slug) => {
    const thrown = await thrownBy(
      slugLoader(loaderArgs(new Request(`http://localhost/tools/${slug}`), { slug })),
    );
    expect(thrown.status).toBe(404);
    expect(await thrown.text()).toBe("We cannot find that calculator.");
  });
});

// This app's tests find test ids by `id`; the explorer marks its line with `data-testid`.
const householdLine = () =>
  document.querySelector('[data-testid="explorer-household-child-benefit"]');
const signedIn = () =>
  getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: "tok", headers: undefined });

describe("Pay rise calculator: the household's Child Benefit answer (E34 C6)", () => {
  const PAY_RISE = "uk-pay-rise-take-home-calculator";
  const load = (slug = PAY_RISE) =>
    slugLoader(loaderArgs(new Request(`http://localhost/tools/${slug}`), { slug }));
  const MEMBER: HouseholdResponse = {
    household: {
      sharesJointSummary: false,
      withName: "Sam",
      sharesRetirementEstimate: false,
      sharesIncomeComparison: true,
      currenciesDiffer: false,
      sharedAccountIds: null,
    },
    invitation: null,
  };

  beforeEach(() => {
    getAuthSession.mockReset();
    getAuthSession.mockResolvedValue({ user: null, accessToken: null, headers: undefined });
    backendFetch.mockReset();
  });

  it("signed out: reads the session without redirecting, asks no household, same data", async () => {
    const res = await load();
    expect(getAuthSession).toHaveBeenCalledTimes(1);
    expect(getAuthSession.mock.calls[0]?.[1]).toEqual({ ensureSignedIn: false });
    expect(backendFetch).not.toHaveBeenCalled();
    expect(res).toEqual({ tool: getToolEntry(PAY_RISE) });
  });

  it("other tools never read the session", async () => {
    signedIn();
    const res = await load("uk-100k-tax-trap-calculator");
    expect(getAuthSession).not.toHaveBeenCalled();
    expect(backendFetch).not.toHaveBeenCalled();
    expect(res).toEqual({ tool: getToolEntry("uk-100k-tax-trap-calculator") });
  });

  it("signed in, household switch off (404): the same data as signed out", async () => {
    signedIn();
    backendFetch.mockRejectedValueOnce(new BackendError("not-found", "/household", 404));
    const res = await load();
    expect(backendFetch.mock.calls.map((c) => c[0])).toEqual(["/household"]);
    expect(backendFetch.mock.calls[0]?.[1].accessToken).toBe("tok");
    expect(res).toEqual({ tool: getToolEntry(PAY_RISE) });
  });

  it("signed in, no answer yet (null): the same data as signed out", async () => {
    signedIn();
    backendFetch
      .mockResolvedValueOnce(MEMBER)
      .mockResolvedValueOnce({ higherIncome: null, taxYear: "2026/27" });
    expect(await load()).toEqual({ tool: getToolEntry(PAY_RISE) });
  });

  it("signed in with an answer: passes it to the calculator", async () => {
    signedIn();
    backendFetch
      .mockResolvedValueOnce(MEMBER)
      .mockResolvedValueOnce({ higherIncome: "other", taxYear: "2026/27" });
    const res = await load();
    expect(res).toEqual({ tool: getToolEntry(PAY_RISE), householdHigherIncome: "other" });

    vi.mocked(useLoaderData).mockReturnValue(res);
    render(<ToolDetailPage />);
    fireEvent.click(screen.getByRole("button", { name: "Salary and deduction options" }));
    fireEvent.click(screen.getByRole("switch", { name: "Include Child Benefit" }));
    expect(householdLine()?.textContent).toContain(
      "the Child Benefit charge falls on the other member, so it is not included.",
    );
  });

  it("signed out render shows no household line", async () => {
    vi.mocked(useLoaderData).mockReturnValue(await load());
    render(<ToolDetailPage />);
    fireEvent.click(screen.getByRole("button", { name: "Salary and deduction options" }));
    fireEvent.click(screen.getByRole("switch", { name: "Include Child Benefit" }));
    expect(householdLine()).toBeNull();
  });
});

const withBudget = (enabledPages = ["accounts", "budget"]) =>
  rootData.mockReturnValue({ user: { id: "u1" }, userProfile: { enabledPages } });
const addButton = () => screen.queryByRole("button", { name: "Add to budget" });

describe("Childcare calculator: Add to budget", () => {
  const CHILDCARE = "childcare-cost-calculator";

  beforeEach(() => {
    navigate.mockClear();
    resetRememberedRootUser();
    clearChildcareHandOver();
  });
  afterEach(() => {
    rootData.mockReset();
  });

  it("signed in, hands the shown cost a month to Budget and saves nothing itself", async () => {
    withBudget();
    await renderTool(CHILDCARE);
    expect(screen.queryByRole("button", { name: "Join the waitlist" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add to budget" }));
    expect(navigate.mock.calls).toEqual([["/app/budget?add=1"]]);
    expect(peekChildcareHandOver()).toBe(401);
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("offers nothing to add while there is no cost", async () => {
    withBudget();
    await renderTool(CHILDCARE);
    fireEvent.change(screen.getByRole("slider", { name: "Hours of childcare a week" }), {
      target: { value: "0" },
    });
    expect(addButton()).toBeNull();
  });

  it("signed out keeps Join the waitlist; with Budget switched off there is no button", async () => {
    const { unmount } = await renderTool(CHILDCARE);
    expect(addButton()).toBeNull();
    expect(screen.getByRole("button", { name: "Join the waitlist" })).toBeDefined();
    unmount();
    withBudget(["accounts"]);
    await renderTool(CHILDCARE);
    expect(addButton()).toBeNull();
    expect(screen.queryByRole("button", { name: "Join the waitlist" })).toBeNull();
  });

  it("with Budget not open yet, or outside the UK, it is not offered", async () => {
    withBudget();
    const loaderData = await slugLoader(
      loaderArgs(new Request(`http://localhost/tools/${CHILDCARE}`), { slug: CHILDCARE }),
    );
    vi.mocked(useLoaderData).mockReturnValue(loaderData);
    const { unmount } = render(
      <RolloutFeaturesContext.Provider value={["pay"]}>
        <ToolDetailPage />
      </RolloutFeaturesContext.Provider>,
    );
    expect(addButton()).toBeNull();
    unmount();
    render(<ToolDetailPage />, { wrapper: OutsideUk });
    expect(addButton()).toBeNull();
  });

  it("no other calculator offers it", async () => {
    withBudget();
    await renderTool("overdraft-cost-and-payoff-calculator");
    expect(addButton()).toBeNull();
  });
});
