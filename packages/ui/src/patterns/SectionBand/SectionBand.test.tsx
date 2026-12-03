import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { APP_LOOK_CSS } from "../../testing/appLookRules";
import { SectionBand } from "./SectionBand";
import type { SectionBandTone } from "./SectionBand";
import { sectionBandRecipe } from "./SectionBand.styles";

describe("SectionBand", () => {
  it("labels a marketing band with its h2 and marks its tone", () => {
    render(
      <SectionBand id="example" subtitle="One line." title="A section" tone="teal">
        <p>Body</p>
      </SectionBand>,
    );
    const section = screen.getByRole("region", { name: "A section" });
    expect(section.getAttribute("id")).toBe("example");
    expect(section.getAttribute("data-tone-band")).toBe("teal");
    expect(screen.getByRole("heading", { level: 2, name: "A section" })).toBeDefined();
    expect(screen.getByText("One line.")).toBeDefined();
    expect(screen.getByText("Body")).toBeDefined();
  });

  it.each<SectionBandTone>(["canvas", "card", "teal", "hero", "contrast"])(
    "renders the %s tone",
    (tone) => {
      render(
        <SectionBand id={`band-${tone}`} title={`Band ${tone}`} tone={tone}>
          <p>Body</p>
        </SectionBand>,
      );
      expect(
        screen.getByRole("region", { name: `Band ${tone}` }).getAttribute("data-tone-band"),
      ).toBe(tone);
    },
  );

  it("gives the charcoal contrast band a border.section top edge in dark only", () => {
    render(
      <SectionBand id="band-edge" title="Band edge" tone="contrast">
        <p>Body</p>
      </SectionBand>,
    );
    const band = screen.getByRole("region", { name: "Band edge" });
    expect(band.className).toContain("bd-t-c_border.section");
    expect(band.className).toContain("dark:bd-t-w_1px");
    expect(band.className).toContain("bd-t-w_0");
  });

  it("uses a heading inside the children as the label when there is no title", () => {
    render(
      <SectionBand id="plain" labelledBy="inner">
        <h2 id="inner">Inner heading</h2>
      </SectionBand>,
    );
    expect(screen.getByRole("region", { name: "Inner heading" })).toBeDefined();
  });

  it("app variant renders a left-aligned labelled section with a muted description", () => {
    render(
      <SectionBand
        id="stand"
        subtitle="Your figures this month."
        title="Where you stand"
        variant="app"
      >
        <div>Body</div>
      </SectionBand>,
    );
    const section = screen.getByRole("region", { name: "Where you stand" });
    expect(section.hasAttribute("data-tone-band")).toBe(false);
    expect(screen.getByRole("heading", { level: 2, name: "Where you stand" })).toBeDefined();
    expect(screen.getByText("Your figures this month.")).toBeDefined();
  });
});

describe("SectionBand app variant headings", () => {
  it("shows a title given without a subtitle", () => {
    render(<SectionBand id="sb" title="Your accounts" variant="app" />);
    expect(screen.getByRole("heading", { level: 2, name: "Your accounts" })).toBeDefined();
  });
});

describe("SectionBand carries no grain (the marketing band is unchanged by the app look)", () => {
  it("draws no grain attribute and app-look.css has no band rule", () => {
    expect(
      (sectionBandRecipe.raw({ tone: "card" }) as { backgroundImage?: string }).backgroundImage,
    ).toBeUndefined();
    render(<SectionBand data-testid="b" title="Plain" tone="hero" />);
    expect(screen.getByTestId("b").hasAttribute("data-grain")).toBe(false);
    expect(APP_LOOK_CSS).not.toContain("data-tone-band");
  });
});
