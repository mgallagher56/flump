import { LifeBuoy } from "@flump/icons/web";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { orbGroupGlobalCss } from "../OrbGroup/OrbGroup.styles";
import { PageSection, PageSectionsBeside } from "./PageSection";

const sectionsASettingsBubbleRulePicks = (
  container: HTMLElement,
  rule: string,
): Array<string | null> => {
  const selector = Object.keys(orbGroupGlobalCss).find(
    (key) => key.startsWith("#settings-page") && key.includes(rule) && key.endsWith("::before"),
  );
  return [...container.querySelectorAll(selector?.replace("::before", "") ?? "missing")].map(
    (part) => part.textContent,
  );
};

describe("PageSection", () => {
  it("on Settings, has bubbles behind the first card, the second and every third after it", () => {
    const { container } = render(
      <div id="settings-page">
        <PageSectionsBeside>
          {["1", "2", "3", "4", "5"].map((name) => (
            <PageSection icon={LifeBuoy} key={name} title={`Section ${name}`}>
              {name}
            </PageSection>
          ))}
        </PageSectionsBeside>
      </div>,
    );
    expect(sectionsASettingsBubbleRulePicks(container, ":first-child")).toEqual(["1"]);
    expect(sectionsASettingsBubbleRulePicks(container, ":nth-child")).toEqual(["2", "5"]);
  });

  it("on Settings, has no bubble behind a plain section, such as one that deletes something", () => {
    const { container } = render(
      <div id="settings-page">
        <PageSectionsBeside>
          {["1", "2", "3", "4", "5"].map((name) => (
            <PageSection
              icon={LifeBuoy}
              key={name}
              title={`Section ${name}`}
              tone={["1", "5"].includes(name) ? "neutral" : "teal"}
            >
              {name}
            </PageSection>
          ))}
        </PageSectionsBeside>
      </div>,
    );
    expect(sectionsASettingsBubbleRulePicks(container, ":first-child")).toEqual([]);
    expect(sectionsASettingsBubbleRulePicks(container, ":nth-child")).toEqual(["2"]);
  });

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

  it("drops the header rule and sits the header beside its content inside PageSectionsBeside", () => {
    render(
      <PageSectionsBeside>
        <PageSection icon={LifeBuoy} id="motion" title="Motion">
          x
        </PageSection>
      </PageSectionsBeside>,
    );
    expect(screen.getByTestId("motion").className).toContain("lg:d_grid");
    expect(screen.getByTestId("motion-header").className).not.toContain("bd-b-w_2px");
  });

  it("keeps the header rule elsewhere", () => {
    render(
      <PageSection icon={LifeBuoy} id="motion" title="Motion">
        x
      </PageSection>,
    );
    expect(screen.getByTestId("motion-header").className).toContain("bd-b-w_2px");
  });
});
