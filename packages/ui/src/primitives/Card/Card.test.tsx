import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { appLookRule } from "../../testing/appLookRules";
import { materialGradients } from "../../tokens";
import { Card } from "./Card";
import { cardRecipe } from "./Card.styles";

/** The value, or a clear failure when the test expected one. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

describe("Card Primitive", () => {
  it("renders children with surface styling", () => {
    render(<Card>Portfolio Summary Content</Card>);
    expect(screen.getByText("Portfolio Summary Content")).toBeDefined();
  });
});

describe("Card as and surface", () => {
  it("renders a div by default", () => {
    const { container } = render(<Card>Body</Card>);
    expect(container.firstElementChild?.tagName).toBe("DIV");
  });

  it.each(["section", "article", "aside"] as const)("renders a %s", (as) => {
    const { container } = render(<Card as={as}>Body</Card>);
    expect(container.firstElementChild?.tagName).toBe(as.toUpperCase());
  });

  it("changes classes for subtle and sunken surfaces", () => {
    const { container } = render(
      <>
        <Card>a</Card>
        <Card surface="subtle">b</Card>
        <Card surface="sunken">c</Card>
      </>,
    );
    const classes = Array.from(container.children).map((el) => el.className);
    expect(new Set(classes).size).toBe(3);
  });
});

describe("Card material", () => {
  it("defaults to plain, which renders the same classes as before materials existed", () => {
    const { container } = render(
      <>
        <Card>a</Card>
        <Card material="plain">b</Card>
        <Card elevation="interactive">c</Card>
        <Card elevation="interactive" material="plain">
          d
        </Card>
      </>,
    );
    const [a, b, c, d] = Array.from(container.children).map((el) => el.className);
    expect(b).toBe(a);
    expect(d).toBe(c);
    expect(cardRecipe.raw({})).toEqual(cardRecipe.raw({ material: "plain" }));
    expect(cardRecipe.raw({}).backgroundColor).toBe("surface.card");
  });

  it("gives glass and paper their own fill, border and sheen or rule", () => {
    const glass = cardRecipe.raw({ material: "glass" });
    expect(glass.backgroundColor).toBe("material.glass.fill");
    expect(glass.borderColor).toBe("material.glass.border");
    expect(glass.backgroundImage).toContain("token(colors.material.glass.sheen)");
    const paper = cardRecipe.raw({ material: "paper" });
    expect(paper.backgroundColor).toBe("material.paper.fill");
    expect(paper.borderColor).toBe("material.paper.edge");
    expect(paper.backgroundImage).toContain("token(colors.material.paper.rule)");
  });

  it("wins over a surface variant", () => {
    expect(cardRecipe.raw({ material: "glass", surface: "sunken" }).backgroundColor).toBe(
      "material.glass.fill",
    );
    const { container } = render(
      <>
        <Card material="glass">a</Card>
        <Card material="glass" surface="sunken">
          b
        </Card>
      </>,
    );
    const [a, b] = Array.from(container.children).map((el) => el.className);
    expect(b).toBe(a);
  });

  // Literal variants keep Panda's static extraction happy (no dynamic `raw` calls).
  it.each([
    ["glass", "resting", cardRecipe.raw({ material: "glass", elevation: "resting" }), "glass"],
    [
      "glass",
      "interactive",
      cardRecipe.raw({ material: "glass", elevation: "interactive" }),
      "glass",
    ],
    ["glass", "floating", cardRecipe.raw({ material: "glass", elevation: "floating" }), "glass"],
    ["glass", "none", cardRecipe.raw({ material: "glass", elevation: "none" }), "none"],
    ["paper", "resting", cardRecipe.raw({ material: "paper", elevation: "resting" }), "paper"],
    ["paper", "floating", cardRecipe.raw({ material: "paper", elevation: "floating" }), "paper"],
    ["paper", "none", cardRecipe.raw({ material: "paper", elevation: "none" }), "none"],
    ["plain", "floating", cardRecipe.raw({ material: "plain", elevation: "floating" }), "floating"],
  ] as const)("%s with %s elevation casts the right shadow", (_m, _e, style, shadow) => {
    expect(style.boxShadow).toBe(shadow);
  });

  it("gives interactive glass a still hover light and the whole-border hover cue", () => {
    const style = cardRecipe.raw({ material: "glass", elevation: "interactive" }) as Record<
      string,
      any
    >;
    expect(style._hover).toEqual({ borderColor: "border.strong", boxShadow: "cardHover" });
    expect(style._before.opacity).toBe("0");
    expect(style._before.backgroundImage).toContain("token(colors.material.glass.light)");
    expect(style["@media (hover: hover)"]._hover._before).toEqual({ opacity: "1" });
    // The light's transition runs only when motion is allowed, from the motion tokens.
    expect(style._before.transitionProperty).toBeUndefined();
    expect(style._before._motionSafe).toEqual({
      transitionProperty: "opacity",
      transitionDuration: "base",
      transitionTimingFunction: "standard",
    });
  });

  it.each([
    ["glass", cardRecipe.raw({ material: "glass", elevation: "interactive" })],
    ["paper", cardRecipe.raw({ material: "paper", elevation: "interactive" })],
  ] as const)("never adds a top-only border or a transform on %s hover", (_m, raw) => {
    const style = raw as Record<string, any>;
    const hoverRules = JSON.stringify([style._hover, style["@media (hover: hover)"] ?? {}]);
    expect(hoverRules).not.toMatch(/borderTop|borderBlockStart|transform|rotate|translate/);
  });

  it("keeps paper's border on hover", () => {
    const style = cardRecipe.raw({ material: "paper", elevation: "interactive" }) as Record<
      string,
      any
    >;
    expect(style._hover.borderColor).toBe(style.borderColor);
  });

  it("gives paper no hover light", () => {
    const style = cardRecipe.raw({ material: "paper", elevation: "interactive" }) as Record<
      string,
      any
    >;
    expect(style._before).toBeUndefined();
    expect(style._hover).toEqual({ borderColor: "material.paper.edge", boxShadow: "paper" });
  });

  it("renders different classes for each material", () => {
    const { container } = render(
      <>
        <Card>a</Card>
        <Card material="glass">b</Card>
        <Card material="paper">c</Card>
      </>,
    );
    const classes = Array.from(container.children).map((el) => el.className);
    expect(new Set(classes).size).toBe(3);
  });
});

describe("Card radius", () => {
  const radiusClasses = (el: Element) =>
    el.className.split(" ").filter((name) => name.startsWith("bdr_"));

  it("keeps the base card at the card radius (16px) for every app card, whatever its material", () => {
    const { container } = render(
      <>
        <Card>a</Card>
        <Card material="glass">b</Card>
        <Card elevation="interactive" material="paper">
          c
        </Card>
      </>,
    );
    for (const card of Array.from(container.children)) {
      expect(radiusClasses(card)).toEqual(["bdr_card"]);
    }
    expect(cardRecipe.raw({}).borderRadius).toBe("card");
  });

  it("takes another step of the radius scale in place of the card radius, never beside it", () => {
    const { container } = render(
      <>
        <Card radius="panel">a</Card>
        <Card radius="tray">b</Card>
        <Card radius="showcase">c</Card>
      </>,
    );
    const [a, b, c] = Array.from(container.children).map(radiusClasses);
    expect(a).toEqual(["bdr_panel"]);
    expect(b).toEqual(["bdr_tray"]);
    expect(c).toEqual(["bdr_showcase"]);
  });
});

describe("Card grain (G1; app redesign 2.1)", () => {
  const CARD = ":is(div, section, article, aside, li)[data-card]";

  it("defaults to none, which renders the same card as before grain existed", () => {
    const { container } = render(
      <>
        <Card>a</Card>
        <Card grain="none">b</Card>
      </>,
    );
    const a = defined(container.children[0]);
    const b = defined(container.children[1]);
    expect(b.className).toBe(a.className);
    expect(a.getAttribute("data-grain")).toBeNull();
    expect(a.hasAttribute("data-card")).toBe(false);
  });

  it("names its resolved variants when grained, for app-look.css to read", () => {
    render(
      <Card data-testid="g" elevation="interactive" grain="standard" material="glass">
        g
      </Card>,
    );
    const card = screen.getByTestId("g");
    expect(card.getAttribute("data-grain")).toBe("standard");
    expect(card.getAttribute("data-material")).toBe("glass");
    expect(card.getAttribute("data-elevation")).toBe("interactive");
    expect(card.getAttribute("data-surface")).toBe("default");
    expect(card.getAttribute("data-radius")).toBe("card");
  });

  it.each([
    ["standard", "var(--grain-standard, none)"],
    ["figure", "var(--grain-figure, none)"],
  ] as const)(
    "%s: the figure and control card (radius 20, Midnight overlay, medium depth)",
    (grain, tile) => {
      // The tile is the top layer, over the 160deg sheen: 5% off-white in light, 2% in Midnight.
      expect(
        appLookRule(`${CARD}:where([data-grain="${grain}"][data-material="plain"]) {`),
      ).toEqual({ "background-image": `${tile}, var(--gradients-sheen)` });
      expect(materialGradients.sheen.value).toEqual({
        base: "linear-gradient(160deg, color-mix(in oklab, {colors.text.onContrast} 5%, transparent), transparent 50%)",
        _dark:
          "linear-gradient(160deg, color-mix(in oklab, {colors.text.onContrast} 2%, transparent), transparent 50%)",
      });
    },
  );

  it("lifts to the overlay in Midnight, keeps the card colour in a dialog, depth and 20px", () => {
    const plainDefault = '[data-material="plain"][data-surface="default"]) {';
    expect(
      appLookRule(`:where(.dark, [data-theme="dark"]) ${CARD}:where([data-grain]${plainDefault}`),
    ).toEqual({
      "background-color": "var(--colors-surface-overlay)",
    });
    expect(
      appLookRule(`:where([role="dialog"]) ${CARD}:where([data-grain]${plainDefault}`),
    ).toEqual({
      "background-color": "var(--colors-surface-card)",
    });
    expect(
      appLookRule(
        `${CARD}:where([data-grain][data-material="plain"]):where([data-elevation="resting"]`,
      ),
    ).toEqual({ "box-shadow": "var(--shadows-depth)" });
    expect(appLookRule(`${CARD}:where([data-grain][data-radius="card"]) {`)).toEqual({
      "border-radius": "var(--radii-panel)",
    });
    // Midnight lift (spec 6): secondary text on a grained card reads text.onCard.secondary.
    expect(appLookRule(`${CARD}:where([data-grain]) {`)).toEqual({
      "--colors-text-secondary": "var(--colors-text-on-card-secondary)",
    });
  });

  it("a glass card keeps its sheen with the tile on top; paper keeps its ruled lines", () => {
    expect(appLookRule(`${CARD}:where([data-grain="standard"][data-material="glass"]) {`)).toEqual({
      "background-image":
        "var(--grain-standard, none), linear-gradient(155deg, var(--colors-material-glass-sheen), transparent 42%)",
    });
    expect(appLookRule(`${CARD}:where([data-grain="figure"][data-material="paper"]) {`)).toEqual({
      "background-image":
        "var(--grain-figure, none), repeating-linear-gradient(0deg, var(--colors-material-paper-rule) 0 1px, transparent 1px 4px)",
    });
  });

  it("marks the element with its strength", () => {
    render(
      <>
        <Card data-testid="s" grain="standard">
          s
        </Card>
        <Card data-testid="f" grain="figure">
          f
        </Card>
      </>,
    );
    expect(screen.getByTestId("s").getAttribute("data-grain")).toBe("standard");
    expect(screen.getByTestId("f").getAttribute("data-grain")).toBe("figure");
  });

  it("drops every background layer under forced colours and in print", () => {
    for (const media of ["@media (forced-colors: active)", "@media print"]) {
      expect(appLookRule(`${CARD}:where([data-grain]) {`, media)).toEqual({
        "background-image": "none",
      });
    }
  });
});
