import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { Heading } from "../Heading/Heading";
import { Card } from "./Card";

/** The value, or a clear failure when the story expected one. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

const row = css({ display: "flex", gap: "4", flexWrap: "wrap" });

const meta: Meta<typeof Card> = {
  title: "2. Primitives/Card",
  component: Card,
  parameters: {
    layout: "centered",
  },
  args: {
    children: "SIPP & Workplace Pension Overview",
  },
};

export default meta;
type Story = StoryObj<typeof Card>;

export const Resting: Story = {
  args: {
    elevation: "resting",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("SIPP & Workplace Pension Overview").length).toBeGreaterThan(
      0,
    );
  },
};

export const Interactive: Story = {
  args: {
    elevation: "interactive",
  },
};

export const Floating: Story = {
  args: {
    elevation: "floating",
  },
};

const Surfaces = () => (
  <div className={row}>
    <Card as="section" surface="default">
      Default card
    </Card>
    <Card as="section" surface="subtle">
      Subtle card
    </Card>
    <Card as="section" surface="sunken">
      Sunken card
    </Card>
  </div>
);

const surfacesPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Sunken card").tagName).toBe("SECTION");
};

export const Light: Story = {
  globals: { theme: "light" },
  render: () => <Surfaces />,
  play: surfacesPlay,
};

export const Dark: Story = {
  globals: { theme: "dark" },
  render: () => <Surfaces />,
  play: surfacesPlay,
};

export const Padding: Story = {
  render: () => (
    <div className={row}>
      {(["sm", "md", "lg"] as const).map((padding) => (
        <Card key={padding} padding={padding}>
          Padding {padding}
        </Card>
      ))}
    </div>
  ),
};

const materialBody = css({
  display: "flex",
  flexDirection: "column",
  gap: "2",
  maxWidth: "280px",
});
const materialText = css({ textStyle: "body.sm", color: "text.secondary" });

const Materials = () => (
  <div className={row}>
    <Card as="article" className={materialBody} material="plain">
      <Heading as="h2" size="sm">
        Plain
      </Heading>
      <p className={materialText}>The everyday card.</p>
    </Card>
    <Card as="article" className={materialBody} material="glass">
      <Heading as="h2" size="sm">
        Glass
      </Heading>
      <p className={materialText}>A soft border, a faint inner light and a faint sheen.</p>
    </Card>
    <Card as="article" className={materialBody} material="paper">
      <Heading as="h2" size="sm">
        Paper
      </Heading>
      <p className={materialText}>Paper with faint ruled lines and a soft edge.</p>
    </Card>
  </div>
);

const materialsPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByRole("article")).toHaveLength(3);
  await expect(canvas.getByRole("heading", { name: "Glass" })).toBeInTheDocument();
};

const phone375 = {
  viewports: {
    phone375: {
      name: "Phone 375",
      styles: { width: "375px", height: "812px" },
      type: "mobile",
    },
  },
};
const desktop1280 = {
  viewports: {
    desktop1280: {
      name: "Desktop 1280",
      styles: { width: "1280px", height: "800px" },
      type: "desktop",
    },
  },
};

/** The three materials at rest. Glass is for cards holding no figure in the apps (AT3). */
export const MaterialsLight: Story = {
  globals: { theme: "light" },
  render: () => <Materials />,
  play: materialsPlay,
};

export const MaterialsDark: Story = {
  globals: { theme: "dark" },
  render: () => <Materials />,
  play: materialsPlay,
};

export const MaterialsLight375: Story = {
  ...MaterialsLight,
  parameters: { viewport: phone375 },
  globals: { ...MaterialsLight.globals, viewport: { value: "phone375" } },
};
export const MaterialsDark375: Story = {
  ...MaterialsDark,
  parameters: { viewport: phone375 },
  globals: { ...MaterialsDark.globals, viewport: { value: "phone375" } },
};
export const MaterialsLight1280: Story = {
  ...MaterialsLight,
  globals: { ...MaterialsLight.globals, viewport: { value: "desktop1280" } },
  parameters: { viewport: desktop1280 },
};
export const MaterialsDark1280: Story = {
  ...MaterialsDark,
  parameters: { viewport: desktop1280 },
  globals: { ...MaterialsDark.globals, viewport: { value: "desktop1280" } },
};

const GlassInteractive = () => (
  <Card
    as="article"
    className={materialBody}
    data-testid="glass-card"
    elevation="interactive"
    id="glass-card"
    material="glass"
  >
    <Heading as="h2" size="sm">
      Your next steps
    </Heading>
    <p className={materialText}>
      On hover the whole border darkens and the shadow deepens. In dark theme a soft light also
      rises behind the content; in light theme that light is barely visible. Nothing moves.
    </p>
  </Card>
);

/**
 * Hovering darkens the whole border evenly and brightens a soft light behind the content. No
 * top-only border, no tilt, no movement.
 */
const glassHoverPlay: Story["play"] = async ({ canvasElement }) => {
  const card = within(canvasElement).getByTestId("glass-card");
  const borderBefore = getComputedStyle(card).borderTopColor;
  await userEvent.hover(card);
  // Synthetic pointer events do not set :hover, so mark the hovered state the recipe also reads.
  card.setAttribute("data-hover", "");
  await waitFor(() => expect(getComputedStyle(card, "::before").opacity).toBe("1"));
  await waitFor(() => {
    const style = getComputedStyle(card);
    expect(style.borderTopColor).not.toBe(borderBefore);
    expect(style.borderBottomColor).toBe(style.borderTopColor);
    expect(style.borderLeftColor).toBe(style.borderTopColor);
    expect(style.borderRightColor).toBe(style.borderTopColor);
  });
  await expect(getComputedStyle(card).transform).toBe("none");
};

export const GlassHoverLight: Story = {
  globals: { theme: "light" },
  render: () => <GlassInteractive />,
  play: glassHoverPlay,
};

export const GlassHoverDark: Story = {
  globals: { theme: "dark" },
  render: () => <GlassInteractive />,
  play: glassHoverPlay,
};

/**
 * Grain (G1; app redesign 2.1). The figure card takes the fainter tile; the control card and the
 * glass list card the standard one. Each tile follows the theme.
 */
const Grained = () => (
  <div className={row}>
    <Card as="article" className={materialBody} grain="figure">
      <Heading as="h2" size="sm">
        Figure card
      </Heading>
      <p className={materialText}>Holds a headline figure, so the speckle is fainter.</p>
    </Card>
    <Card as="article" className={materialBody} grain="standard">
      <Heading as="h2" size="sm">
        Control card
      </Heading>
      <p className={materialText}>Holds controls or a table, lifted in Midnight.</p>
    </Card>
    <Card as="article" className={materialBody} grain="standard" material="glass">
      <Heading as="h2" size="sm">
        Glass list card
      </Heading>
      <p className={materialText}>A list with no headline figure stays glass.</p>
    </Card>
  </div>
);

const grainPlay =
  (theme: "light" | "dark"): Story["play"] =>
  async ({ canvasElement }) => {
    const cards = within(canvasElement).getAllByRole("article");
    await expect(cards.map((c) => c.getAttribute("data-grain"))).toEqual([
      "figure",
      "standard",
      "standard",
    ]);
    const styles = cards.map((c) => getComputedStyle(c));
    const figure = defined(styles[0]);
    const control = defined(styles[1]);
    const glass = defined(styles[2]);
    await expect(figure.backgroundImage).toContain(`grain-figure-${theme}`);
    await expect(control.backgroundImage).toContain(`grain-standard-${theme}`);
    await expect(glass.backgroundImage).toContain(`grain-standard-${theme}`);
    // 20px corners, and the lit top edge inside the medium depth shadow.
    await expect(control.borderTopLeftRadius).toBe("20px");
    await expect(control.boxShadow).toContain("inset");
  };

export const GrainLight: Story = {
  globals: { theme: "light" },
  render: () => <Grained />,
  play: grainPlay("light"),
};

export const GrainDark: Story = {
  globals: { theme: "dark" },
  render: () => <Grained />,
  play: grainPlay("dark"),
};

/**
 * Under forced colours (Windows contrast themes; DevTools > Rendering > Emulate CSS
 * forced-colors) and in print the grain and the sheens are gone: the card is its system colours
 * and border only. The check follows whichever mode the story is viewed in.
 */
export const GrainForcedColours: Story = {
  globals: { theme: "light" },
  render: () => <Grained />,
  play: async ({ canvasElement }) => {
    const forced = window.matchMedia("(forced-colors: active)").matches;
    for (const card of within(canvasElement).getAllByRole("article")) {
      const image = getComputedStyle(card).backgroundImage;
      if (forced) {
        await expect(image).toBe("none");
      } else {
        await expect(image).toContain("grain-");
      }
    }
  },
};
