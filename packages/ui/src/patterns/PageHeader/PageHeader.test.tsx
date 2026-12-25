import { Plus } from "@flump/icons/web";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { domAs } from "../../testing";
import { sharedConditions } from "../../tokens/breakpoints";
import { OrbAreaProvider } from "../OrbGroup/OrbGroup";
import { PageActionsProvider, useRegisteredPageActions } from "../PageActions/PageActions";
import { PageHeader } from "./PageHeader";
import { SHORT_VIEWPORT } from "./PageHeader.styles";

/** Lists the page actions the header registered with the app shell's provider. */
const Registered = () => (
  <ul>
    {useRegisteredPageActions().map((a) => (
      <li key={a.id}>{a.label}</li>
    ))}
  </ul>
);

const title = () => screen.getByRole("heading", { level: 1 });

describe("PageHeader Pattern", () => {
  it("marks the title gap only on a header that had a page icon, and draws no icon", () => {
    const { container, rerender } = render(
      <PageHeader illustration="empty-savings" title="Savings" />,
    );
    const header = container.querySelector("header");
    expect(header?.hasAttribute("data-title-gap")).toBe(true);
    expect(container.querySelector("svg")).toBeNull();
    rerender(<PageHeader title="Net worth history" />);
    expect(container.querySelector("header")?.hasAttribute("data-title-gap")).toBe(false);
  });

  it("puts a title aside after the h1, outside it, and adds no row without one", () => {
    const { container, rerender } = render(
      <PageHeader title="Budget" titleAside={<button type="button">How this page works</button>} />,
    );
    const heading = screen.getByRole("heading", { level: 1, name: "Budget" });
    const help = screen.getByRole("button", { name: "How this page works" });
    expect(heading.contains(help)).toBe(false);
    const row = heading.parentElement;
    expect(row?.contains(help)).toBe(true);
    expect(row?.firstElementChild).toBe(heading);
    rerender(<PageHeader title="Budget" />);
    expect(container.querySelector("h1")?.parentElement?.tagName).toBe("DIV");
    expect(container.querySelector("h1")?.parentElement?.children).toHaveLength(1);
  });

  it("renders title, subtitle, and action slot", () => {
    render(
      <PageHeader
        actions={<button type="button">Connect Bank</button>}
        subtitle="Track cash ISAs and workplace pensions"
        title="Accounts & Balances"
      />,
    );
    expect(screen.getByText("Accounts & Balances")).toBeDefined();
    expect(screen.getByText("Track cash ISAs and workplace pensions")).toBeDefined();
    expect(screen.getByRole("button", { name: "Connect Bank" })).toBeDefined();
  });

  it("renders the title as the page h1", () => {
    render(<PageHeader title="Home" />);
    expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeDefined();
  });

  it("prefers description over the deprecated subtitle", () => {
    render(<PageHeader description="Where you stand this month." subtitle="Old" title="Home" />);
    expect(screen.getByText("Where you stand this month.")).toBeDefined();
    expect(screen.queryByText("Old")).toBeNull();
  });

  it("renders a string badge as a pill and passes nodes through", () => {
    const { rerender } = render(<PageHeader badge="Sample data" title="Home" />);
    expect(screen.getByText("Sample data")).toBeDefined();
    rerender(<PageHeader badge={<span>Custom badge</span>} title="Home" />);
    expect(screen.getByText("Custom badge")).toBeDefined();
  });

  it("below md, wraps: h1, then the description, then the actions on their own row", () => {
    const { container } = render(
      <PageHeader
        actions={<button type="button">Edit</button>}
        description="About"
        title="Budget"
      />,
    );
    const header = domAs(container.querySelector("header"), HTMLElement);
    // A wrapping flex row, not a grid whose min-content column lets the action overlap the h1.
    expect(header.className).toContain("d_flex");
    expect(header.className).toContain("flex-wrap_wrap");
    expect(header.className).not.toContain("d_grid");
    const h1 = screen.getByRole("heading", { level: 1 }).className;
    // The h1 asks for its one-line width and may shrink to the screen, never past it.
    expect(h1).toContain("flex_1_1_auto");
    expect(h1).toContain("min-w_0");
    expect(h1).toContain("ov-wrap_break-word");
    // Order: h1, then the description on a row of its own, then the actions (phone sweep 4), so
    // wrapped actions never sit between the h1 and its description. From md they sit beside.
    expect(h1).toContain("order_1");
    const about = screen.getByText("About").className;
    expect(about).toContain("order_5");
    expect(about).toContain("flex-b_100%");
    const aside = domAs(
      screen.getByRole("button", { name: "Edit" }).parentElement,
      HTMLElement,
    ).className;
    expect(aside).toContain("order_6");
    expect(aside).toContain("md:order_2");
    expect(aside).toContain("flex-b_100%");
    expect(aside).toContain("max-w_100%");
  });

  it("with no description, keeps the actions beside the h1 (order 2) on a phone", () => {
    render(<PageHeader actions={<button type="button">Add</button>} title="Debt" />);
    const aside = domAs(
      screen.getByRole("button", { name: "Add" }).parentElement,
      HTMLElement,
    ).className;
    expect(aside).toContain("order_2");
    expect(aside).not.toContain("order_6");
    // Full width only from md, where every header drops its actions under the text.
    expect(aside).not.toMatch(/(^| )flex-b_100%/);
    expect(aside).toContain("md:flex-b_100%");
  });

  it("draws no page icon, even when a page still passes one (G10: the page icon goes)", () => {
    const { container } = render(
      <PageHeader description="Pots" illustration="empty-savings" title="Your savings" />,
    );
    expect(screen.queryByTestId("page-header-illustration")).toBeNull();
    expect(container.querySelector("[data-scene]")).toBeNull();
    expect(container.querySelector("svg")).toBeNull();
  });

  it("shows the orbs for the area the app shell provides, first in the header", () => {
    const { container } = render(
      <OrbAreaProvider value="debt">
        <PageHeader description="What you owe" title="Debt" />
      </OrbAreaProvider>,
    );
    const header = domAs(container.querySelector("header"), HTMLElement);
    const group = domAs(header.firstElementChild, HTMLElement);
    expect(group.hasAttribute("data-orb-group")).toBe(true);
    expect(group.getAttribute("data-area")).toBe("debt");
    expect(group.getAttribute("aria-hidden")).toBe("true");
    expect(header.getAttribute("data-orbs")).toBe("debt");
  });

  it("lets the orbs prop name the area, over the shell's", () => {
    const { container } = render(
      <OrbAreaProvider value="debt">
        <PageHeader orbs="pension" title="Your pension" />
      </OrbAreaProvider>,
    );
    expect(container.querySelector("[data-orb-group]")?.getAttribute("data-area")).toBe("pension");
  });

  it("shows Settings' orbs, whichever way the area arrives", () => {
    const { container, rerender } = render(
      <OrbAreaProvider value="settings">
        <PageHeader title="Settings" />
      </OrbAreaProvider>,
    );
    const shown = () => container.querySelector("[data-orb-group]")?.getAttribute("data-area");
    expect(shown()).toBe("settings");
    expect(container.querySelector("header")?.getAttribute("data-orbs")).toBe("settings");
    rerender(<PageHeader orbs="settings" title="Settings" />);
    expect(shown()).toBe("settings");
  });

  it("shows no orbs outside the app (no area given)", () => {
    const { container } = render(<PageHeader title="Home" />);
    expect(container.querySelector("[data-orb-group]")).toBeNull();
  });

  it("keeps the title the only h1 and the only heading, with orbs or without", () => {
    const { container } = render(
      <OrbAreaProvider value="accounts">
        <PageHeader
          actions={<button type="button">Add</button>}
          description="All"
          title="Accounts"
        />
      </OrbAreaProvider>,
    );
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Accounts");
  });

  it("makes room for the orbs: the h1 stops 112px short on a phone, the header 132px from md", () => {
    const { container } = render(<PageHeader orbs="budget" title="Budget" />);
    const header = domAs(container.querySelector("header"), HTMLElement).className;
    expect(header).toContain("md:pr_132px");
    expect(header).toContain("md:min-h_72px");
    const h1 = screen.getByRole("heading", { level: 1 }).className;
    expect(h1).toContain("pr_112px");
    expect(h1).toContain("md:pr_0");
  });

  it("holds the title 60px tall under md, so the description starts below the 56px orbs", () => {
    const { rerender } = render(
      <PageHeader description="What comes in." orbs="budget" title="Budget" />,
    );
    expect(title().className).toContain("min-h_60px");
    expect(title().className).toContain("md:min-h_0");
    rerender(
      <PageHeader
        description="What comes in."
        orbs="budget"
        title="Budget"
        titleAside={<button type="button">Help</button>}
      />,
    );
    expect(title().parentElement?.className).toContain("min-h_60px");
    // The row alone holds the height, so the control stays level with the title.
    expect(title().parentElement?.className).toContain("[&_>_h1]:min-h_0");
    rerender(<PageHeader description="What comes in." title="Budget" />);
    expect(title().className).not.toContain("min-h_60px");
  });

  it("without orbs keeps no clearance, and is as tall as its words from md", () => {
    const { container } = render(<PageHeader title="Settings" />);
    const header = domAs(container.querySelector("header"), HTMLElement).className;
    expect(header).not.toContain("md:min-h_");
    expect(header).not.toContain("md:pr_");
    expect(screen.getByRole("heading", { level: 1 }).className).not.toContain("pr_112px");
  });

  it("sets the title at the page title size and the lead at 18px on 1.6, 44ch wide", () => {
    render(<PageHeader description="Lead" title="Budget" />);
    const h1 = screen.getByRole("heading", { level: 1 }).className;
    expect(h1).toContain("textStyle_pageTitle");
    expect(h1).toContain("tw_balance");
    const lead = screen.getByText("Lead").className;
    expect(lead).toContain("textStyle_body.lg");
    expect(lead).toContain("max-w_44ch");
  });

  it("from md drops the actions under the lead, so the orbs sit beside text only", () => {
    render(<PageHeader actions={<button type="button">Add</button>} orbs="debt" title="Debt" />);
    const aside = domAs(
      screen.getByRole("button", { name: "Add" }).parentElement,
      HTMLElement,
    ).className;
    expect(aside).toContain("md:flex-b_100%");
    expect(aside).toContain("jc_flex-start");
    expect(aside).not.toContain("jc_flex-end");
  });

  describe("the page's main action (button placement option B, phone quick actions)", () => {
    const pageActions = [
      { id: "check-in", label: "Start monthly check-in", variant: "outline" as const },
      { id: "add", label: "Add account", icon: Plus, quickAction: "addAccount" },
    ];

    it("draws no button for it at any width, and keeps no aside", () => {
      const { container } = render(
        <PageHeader description="Lead" pageActions={pageActions} title="Your accounts" />,
      );
      expect(screen.queryByRole("button")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
      expect(container.querySelector("header")?.children.length).toBe(1);
    });

    it("registers the actions, in order, with the app shell's provider while mounted", () => {
      const { rerender } = render(
        <PageActionsProvider>
          <PageHeader pageActions={pageActions} title="Your accounts" />
          <Registered />
        </PageActionsProvider>,
      );
      expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
        "Start monthly check-in",
        "Add account",
      ]);
      rerender(
        <PageActionsProvider>
          <Registered />
        </PageActionsProvider>,
      );
      expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    });

    it("keeps the header's own actions, which stay at every width", () => {
      render(
        <PageHeader
          actions={<a href="/app/mortgage/estimates">Mortgage estimates</a>}
          pageActions={pageActions}
          title="Your mortgage"
        />,
      );
      expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["Mortgage estimates"]);
    });
  });

  it("omits the aside when there is no badge or action", () => {
    const { container } = render(<PageHeader title="Home" />);
    expect(container.querySelector("header")?.children.length).toBe(1);
  });

  it("goes compact on a short landscape touch screen only, not a short desktop window (P78)", () => {
    // The query needs a coarse pointer, so a short desktop window keeps the full header.
    expect(SHORT_VIEWPORT).toBe("_shortViewport");
    expect(sharedConditions.shortViewport).toBe(
      "@media screen and (max-height: 479.98px) and (orientation: landscape) and (pointer: coarse)",
    );
    render(
      <PageHeader
        actions={<button type="button">Add</button>}
        description="See everything you own and owe in one place."
        title="Your accounts"
      />,
    );
    const q = "shortViewport";
    // The description leaves sight but stays in the accessibility tree (visually hidden, not
    // display none), so a screen reader still hears it.
    const description = screen.getByText("See everything you own and owe in one place.");
    expect(description.className).not.toContain(`${q}:d_none`);
    expect(description.className).toContain(`${q}:pos_absolute`);
    expect(description.className).toContain(`${q}:w_1px`);
    expect(description.className).toContain(`${q}:h_1px`);
    expect(description.className).toContain(`${q}:ov_hidden`);
    expect(screen.getByRole("banner").contains(description)).toBe(true);
    expect(screen.getByRole("heading", { level: 1 }).className).toContain(
      `${q}:textStyle_heading.lg`,
    );
  });
});
