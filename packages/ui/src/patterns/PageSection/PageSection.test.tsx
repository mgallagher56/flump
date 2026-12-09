import { LifeBuoy } from "@flump/icons/web";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { setOptionalStorageOff } from "../../hooks/optionalStorage";
import { SECTION_OPEN_STORAGE_KEY } from "../../hooks/useRememberedOpen";
import { PageSection } from "./PageSection";

describe("PageSection", () => {
  it("is a region named by its section header", () => {
    render(
      <PageSection
        description="How long your savings would cover the essentials."
        icon={LifeBuoy}
        title="Breathing room"
        tone="accent"
      >
        <p>Content</p>
      </PageSection>,
    );
    const region = screen.getByRole("region", { name: "Breathing room" });
    expect(region.textContent).toContain("Content");
    expect(screen.getByRole("heading", { level: 2, name: "Breathing room" })).toBeDefined();
  });

  it("pairs id and data-testid, and derives the header id", () => {
    render(
      <PageSection icon={LifeBuoy} id="breathing-room" title="Breathing room">
        x
      </PageSection>,
    );
    expect(screen.getByTestId("breathing-room").id).toBe("breathing-room");
    expect(screen.getByTestId("breathing-room-header").id).toBe("breathing-room-header");
  });

  it("passes the heading level and the action through to the header", () => {
    render(
      <PageSection
        action={<button type="button">Edit</button>}
        as="h3"
        icon={LifeBuoy}
        title="Your details"
      />,
    );
    expect(screen.getByRole("heading", { level: 3, name: "Your details" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Edit" })).toBeDefined();
  });

  it("takes a heading id, and the heading can take focus from script", () => {
    render(<PageSection headingId="debts-heading" icon={LifeBuoy} title="Your debts" />);
    const heading = screen.getByRole("heading", { name: "Your debts" });
    expect(heading.id).toBe("debts-heading");
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByRole("region", { name: "Your debts" })).toBeDefined();
  });
});

const renderCollapsible = (props: Partial<Parameters<typeof PageSection>[0]> = {}) =>
  render(
    <PageSection
      collapsible
      description="How long your savings would cover the essentials."
      icon={LifeBuoy}
      id="money-lasts"
      summary="4 months"
      title="How long your money lasts"
      {...props}
    >
      <label>
        Months
        <input defaultValue="" />
      </label>
    </PageSection>,
  );

describe("PageSection, collapsible", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.location.hash = "";
  });
  afterEach(() => {
    window.localStorage.clear();
    window.location.hash = "";
  });

  it("starts closed, keeps its heading, and shows the summary in place of the description", () => {
    renderCollapsible();
    const button = screen.getByRole("button", { name: /^How long your money lasts/ });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.closest("h2")).not.toBeNull();
    expect(button.textContent).toContain("4 months");
    expect(screen.queryByText("How long your savings would cover the essentials.")).toBeNull();
    const content = document.getElementById(button.getAttribute("aria-controls") ?? "");
    expect(content?.hidden).toBe(true);
  });

  it("opens and closes on press, keeping what was typed", () => {
    renderCollapsible();
    const button = screen.getByRole("button", { name: /^How long your money lasts/ });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("How long your savings would cover the essentials.")).toBeDefined();
    const input = screen.getByLabelText("Months");
    fireEvent.change(input, { target: { value: "6" } });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.getByLabelText<HTMLInputElement>("Months").value).toBe("6");
  });

  it("can start open", () => {
    renderCollapsible({ defaultOpen: true });
    expect(
      screen
        .getByRole("button", { name: /^How long your money lasts/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("remembers the reader's choice under its key, and only a change from the default", () => {
    const { unmount } = renderCollapsible({ persistKey: "budget.money-lasts" });
    fireEvent.click(screen.getByRole("button", { name: /^How long your money lasts/ }));
    expect(JSON.parse(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY) ?? "{}")).toEqual({
      "budget.money-lasts": true,
    });
    unmount();
    renderCollapsible({ persistKey: "budget.money-lasts" });
    const button = screen.getByRole("button", { name: /^How long your money lasts/ });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(button);
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
  });

  it("remembers nothing when optional storage is switched off", () => {
    setOptionalStorageOff(true);
    renderCollapsible({ persistKey: "budget.money-lasts" });
    fireEvent.click(screen.getByRole("button", { name: /^How long your money lasts/ }));
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
    setOptionalStorageOff(false);
  });

  it("opens when the page is linked to the section, without remembering it", () => {
    window.location.hash = "#money-lasts";
    renderCollapsible({ persistKey: "budget.money-lasts" });
    expect(
      screen
        .getByRole("button", { name: /^How long your money lasts/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
  });

  it("is not a button when not collapsible", () => {
    render(<PageSection icon={LifeBuoy} summary="4 months" title="Breathing room" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("4 months")).toBeNull();
  });
});
