import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { clearSceneSettled } from "../../hooks/useSceneSettle";
import { OrbAreaProvider } from "../OrbGroup/OrbGroup";
import { EmptyState } from "./EmptyState";

describe("EmptyState Pattern", () => {
  it("renders the title as an h2 by default", () => {
    render(<EmptyState title="No debts yet" />);
    expect(screen.getByRole("heading", { level: 2, name: "No debts yet" })).toBeDefined();
  });

  it("renders an h1 when it stands in for the page heading", () => {
    render(<EmptyState headingLevel="h1" title="We couldn't sign you in" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "We couldn't sign you in" }),
    ).toBeDefined();
  });

  it("renders the title at the requested heading level", () => {
    render(<EmptyState headingLevel="h3" title="No debts yet" />);
    expect(screen.getByRole("heading", { level: 3, name: "No debts yet" })).toBeDefined();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });

  it("renders the description, icon and action", () => {
    const onAdd = vi.fn();
    render(
      <EmptyState
        action={
          <button onClick={onAdd} type="button">
            Add debt
          </button>
        }
        description="Add your credit cards and loans."
        icon={<span>icon-glyph</span>}
        title="No debts yet"
      />,
    );
    expect(screen.getByText("Add your credit cards and loans.")).toBeDefined();
    expect(screen.getByText("icon-glyph")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Add debt" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("omits the description, icon and action elements when absent", () => {
    const { container } = render(<EmptyState title="No debts yet" />);
    expect(container.querySelector("p")).toBeNull();
    expect(container.querySelector("#empty-state-description")).toBeNull();
    expect(container.querySelector("#empty-state-icon")).toBeNull();
    expect(container.querySelector("#empty-state-action")).toBeNull();
  });

  it("pairs id and data-testid and honours a custom id", () => {
    const { container } = render(<EmptyState id="debt-empty" title="No debts yet" />);
    const root = container.querySelector("#debt-empty");
    expect(root).not.toBeNull();
    expect(root?.getAttribute("data-testid")).toBe("debt-empty");
    expect(container.querySelector("#debt-empty-title")?.getAttribute("data-testid")).toBe(
      "debt-empty-title",
    );
  });

  it("renders a decorative illustration hidden from assistive technology", () => {
    const { container } = render(
      <EmptyState illustration={<svg data-testid="art" />} title="No debts yet" />,
    );
    const wrapper = container.querySelector("#empty-state-illustration");
    expect(wrapper?.getAttribute("aria-hidden")).toBe("true");
    expect(wrapper?.getAttribute("data-testid")).toBe("empty-state-illustration");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("omits the illustration wrapper when absent", () => {
    const { container } = render(<EmptyState title="No debts yet" />);
    expect(container.querySelector("#empty-state-illustration")).toBeNull();
  });

  it("renders a secondary action beside the primary action", () => {
    const onLater = vi.fn();
    const { container } = render(
      <EmptyState
        action={<button type="button">Add debt</button>}
        secondaryAction={
          <button onClick={onLater} type="button">
            Import from a file
          </button>
        }
        title="No debts yet"
      />,
    );
    const buttons = container.querySelectorAll("button");
    expect(Array.from(buttons).map((b) => b.textContent)).toEqual([
      "Add debt",
      "Import from a file",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Import from a file" }));
    expect(onLater).toHaveBeenCalledTimes(1);
    expect(container.querySelector("#empty-state-secondary-action")).not.toBeNull();
  });

  it("renders the action container for a secondary action alone", () => {
    const { container } = render(
      <EmptyState secondaryAction={<button type="button">Learn more</button>} title="No data" />,
    );
    expect(container.querySelector("#empty-state-action")).not.toBeNull();
  });

  it("supports tone and size variants without changing structure", () => {
    const { container } = render(<EmptyState size="sm" title="No data" tone="muted" />);
    expect(container.querySelector("section")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "No data" })).toBeDefined();
  });
});

describe("EmptyState card tone (R2-8)", () => {
  it("sits on the card surface with a hairline border, and default stays sunken", () => {
    const { container, rerender } = render(<EmptyState title="Turn it on" tone="card" />);
    const root = container.querySelector("section") as HTMLElement;
    expect(root.className).toContain("bg-c_surface.card");
    expect(root.className).toContain("bd-c_border.subtle");
    // Flat in dark: the canvas behind it and no shadow, so it does not read as a raised slab.
    expect(root.className).toContain("dark:bg-c_surface.canvas");
    expect(root.className).toContain("dark:bx-sh_none");
    rerender(<EmptyState title="Turn it on" />);
    expect((container.querySelector("section") as HTMLElement).className).toContain(
      "bg-c_surface.sunken",
    );
  });
});

describe("EmptyState title spacing (R2-2)", () => {
  it.each(["md", "sm"] as const)("resets letter-spacing to normal at size %s", (size) => {
    render(<EmptyState size={size} title="Add your first account" />);
    const title = screen.getByRole("heading", { name: "Add your first account" });
    expect(title.className).toContain("ls_normal");
    expect(title.className).toContain(`textStyle_heading.${size}`);
  });
});

describe("EmptyState area document pictures and quiet corner orbs (A11)", () => {
  beforeEach(() => {
    clearSceneSettled();
    document.documentElement.removeAttribute("data-motion");
  });

  afterEach(() => {
    clearSceneSettled();
    document.documentElement.removeAttribute("data-motion");
  });

  it.each([
    ["home", "empty-goals"],
    ["accounts", "empty-accounts"],
    ["savings", "empty-savings"],
    ["debt", "empty-debt"],
    ["pension", "empty-pension"],
    ["budget", "feature-budget"],
  ] as const)(
    "renders the %s area document picture %s when inside OrbAreaProvider",
    (area, scene) => {
      const { container } = render(
        <OrbAreaProvider value={area}>
          <EmptyState title="Nothing yet" />
        </OrbAreaProvider>,
      );
      const wrapper = container.querySelector("#empty-state-illustration");
      expect(wrapper?.getAttribute("aria-hidden")).toBe("true");
      const svg = wrapper?.querySelector('svg[data-variant="document"]');
      expect(svg?.getAttribute("data-scene")).toBe(scene);
      expect(svg?.getAttribute("aria-hidden")).toBe("true");
    },
  );

  it.each(["pay", "mortgage", "settings", "onboarding", "other"] as const)(
    "renders no automatic picture or orbs for %s without a dedicated picture",
    (area) => {
      const { container } = render(
        <OrbAreaProvider value={area}>
          <EmptyState title="Nothing yet" />
        </OrbAreaProvider>,
      );
      expect(container.querySelector("#empty-state-illustration")).toBeNull();
      expect(container.querySelectorAll("[data-orb-emphasis]")).toHaveLength(0);
    },
  );

  it("omits automatic pictures and corner orbs at size sm", () => {
    const { container, rerender } = render(
      <OrbAreaProvider value="debt">
        <EmptyState size="sm" title="Nothing yet" />
      </OrbAreaProvider>,
    );
    expect(container.querySelector("#empty-state-illustration")).toBeNull();
    expect(container.querySelectorAll("[data-orb-emphasis]")).toHaveLength(0);

    rerender(
      <OrbAreaProvider value="debt">
        <EmptyState scene="empty-accounts" size="sm" title="Nothing yet" />
      </OrbAreaProvider>,
    );
    expect(container.querySelector('svg[data-scene="empty-accounts"]')).not.toBeNull();
    expect(container.querySelectorAll("[data-orb-emphasis]")).toHaveLength(0);
  });

  it("keys settle by area so pages sharing a scene settle independently", () => {
    const first = render(
      <OrbAreaProvider value="accounts">
        <EmptyState scene="empty-accounts" title="Accounts" />
      </OrbAreaProvider>,
    );
    expect(
      first.container
        .querySelector('svg[data-scene="empty-accounts"]')
        ?.getAttribute("data-scene-settle"),
    ).toBe("");
    first.unmount();

    const second = render(
      <OrbAreaProvider value="pay">
        <EmptyState scene="empty-accounts" title="Pay" />
      </OrbAreaProvider>,
    );
    expect(
      second.container
        .querySelector('svg[data-scene="empty-accounts"]')
        ?.getAttribute("data-scene-settle"),
    ).toBe("");
    second.unmount();

    const repeat = render(
      <OrbAreaProvider value="pay">
        <EmptyState scene="empty-accounts" title="Pay" />
      </OrbAreaProvider>,
    );
    expect(
      repeat.container
        .querySelector('svg[data-scene="empty-accounts"]')
        ?.hasAttribute("data-scene-settle"),
    ).toBe(false);
  });

  it("settles the document picture once per visit and stays still on repeat or reduced motion", () => {
    const { container, unmount } = render(
      <OrbAreaProvider value="debt">
        <EmptyState title="No debts added" />
      </OrbAreaProvider>,
    );
    expect(
      container.querySelector('svg[data-scene="empty-debt"]')?.getAttribute("data-scene-settle"),
    ).toBe("");
    unmount();

    const second = render(
      <OrbAreaProvider value="debt">
        <EmptyState title="No debts added" />
      </OrbAreaProvider>,
    );
    expect(
      second.container
        .querySelector('svg[data-scene="empty-debt"]')
        ?.hasAttribute("data-scene-settle"),
    ).toBe(false);
    second.unmount();

    clearSceneSettled();
    document.documentElement.setAttribute("data-motion", "reduce");
    const reduced = render(
      <OrbAreaProvider value="debt">
        <EmptyState title="No debts added" />
      </OrbAreaProvider>,
    );
    expect(
      reduced.container
        .querySelector('svg[data-scene="empty-debt"]')
        ?.hasAttribute("data-scene-settle"),
    ).toBe(false);
  });

  it("renders two quiet corner orbs when showing the area picture and omits them with an icon", () => {
    const { container, rerender } = render(
      <OrbAreaProvider value="savings">
        <EmptyState title="No savings accounts yet" />
      </OrbAreaProvider>,
    );
    const orbs = [...container.querySelectorAll('[data-orb-emphasis="quiet"]')];
    expect(orbs).toHaveLength(2);
    expect(orbs.map((el) => el.getAttribute("data-orb-tone"))).toEqual(["sky", "violet"]);
    for (const orb of orbs) {
      expect(orb.getAttribute("aria-hidden")).toBe("true");
      expect(orb.querySelector("a, button, input, [tabindex]")).toBeNull();
    }

    rerender(
      <OrbAreaProvider value="savings">
        <EmptyState icon={<span>icon</span>} title="No savings accounts yet" />
      </OrbAreaProvider>,
    );
    expect(container.querySelectorAll('[data-orb-emphasis="quiet"]')).toHaveLength(0);
    expect(container.querySelector('svg[data-variant="document"]')).toBeNull();
  });
});
