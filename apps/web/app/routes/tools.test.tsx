import { expectPageRules } from "@repo/ui/testing";
import { getToolEntry, getToolGuide, TOOL_CATALOGUE, TOOL_SLUGS } from "@repo/ui/tools";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { CSSProperties, ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { loader as slugLoader, meta as slugMeta, ToolDetailPage } from "./tools.$slug";
import ToolsIndex, { meta as indexMeta } from "./tools._index";

vi.mock("react-router", async (importOriginal) => ({
  redirect: (await importOriginal<typeof import("react-router")>()).redirect,
  useNavigate: () => vi.fn(),
  useLoaderData: vi.fn(),
  // The signed-out footer reads the beta mode from the root data; none here.
  useRouteLoaderData: () => undefined,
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

import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs, Params } from "react-router";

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

    // Exactly one notice, and it is the calculator's own.
    const notes = container.querySelectorAll('[role="note"]');
    expect(notes).toHaveLength(1);
    expect(calculator.contains(notes[0] as Node)).toBe(true);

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
      "Pension contributions and income above £100,000",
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

  it("404s an unknown slug with the plain not-found line", async () => {
    const thrown = await thrownBy(
      slugLoader(
        loaderArgs(new Request("http://localhost/tools/unknown-calc"), { slug: "unknown-calc" }),
      ),
    );
    expect(thrown.status).toBe(404);
    expect(await thrown.text()).toBe("We cannot find that calculator.");
  });
});
