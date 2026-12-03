import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Calculator,
  Calendar,
  Check,
  CheckCircle,
  ChevronDown,
  Clock,
  CreditCard,
  Home,
  Info,
  Landmark,
  Lock,
  Percent,
  PieChart,
  PiggyBank,
  Plus,
  Shield,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { css } from "../../../styled-system/css";
import { Icon } from "./Icon";

const GALLERY: ReadonlyArray<readonly [string, LucideIcon]> = [
  ["AlertTriangle", AlertTriangle],
  ["ArrowRight", ArrowRight],
  ["Banknote", Banknote],
  ["Calculator", Calculator],
  ["Calendar", Calendar],
  ["Check", Check],
  ["CheckCircle", CheckCircle],
  ["ChevronDown", ChevronDown],
  ["Clock", Clock],
  ["CreditCard", CreditCard],
  ["Home", Home],
  ["Info", Info],
  ["Landmark", Landmark],
  ["Lock", Lock],
  ["Percent", Percent],
  ["PieChart", PieChart],
  ["PiggyBank", PiggyBank],
  ["Plus", Plus],
  ["Shield", Shield],
  ["SlidersHorizontal", SlidersHorizontal],
  ["Trash2", Trash2],
  ["TrendingDown", TrendingDown],
  ["TrendingUp", TrendingUp],
  ["X", X],
];

const IconGallery = () => (
  <div
    className={css({
      p: "24px",
      backgroundColor: "surface.canvas",
      color: "text.primary",
      display: "grid",
      gap: "24px",
    })}
  >
    <h1 className={css({ textStyle: "heading.lg" })}>Icons (Lucide)</h1>
    <ul
      className={css({
        display: "grid",
        gridTemplateColumns: { base: "repeat(2, 1fr)", md: "repeat(4, 1fr)", lg: "repeat(6, 1fr)" },
        gap: "16px",
      })}
    >
      {GALLERY.map(([name, icon]) => (
        <li
          key={name}
          className={css({
            display: "flex",
            alignItems: "center",
            gap: "8px",
            p: "12px",
            borderWidth: "1px",
            borderStyle: "solid",
            borderColor: "border.subtle",
            borderRadius: "md",
            backgroundColor: "surface.card",
            textStyle: "body.sm",
          })}
        >
          <Icon icon={icon} size="sm" />
          <Icon icon={icon} size="md" />
          <Icon icon={icon} size="lg" />
          <span>{name}</span>
        </li>
      ))}
    </ul>
    <section aria-labelledby="icon-accessibility" className={css({ display: "grid", gap: "8px" })}>
      <h2 id="icon-accessibility" className={css({ textStyle: "heading.sm" })}>
        Accessibility
      </h2>
      <p className={css({ textStyle: "body.sm", color: "text.secondary" })}>
        Decorative icons are hidden from assistive technology. An icon that carries meaning on its
        own takes a label.
      </p>
      <div className={css({ display: "flex", gap: "16px", alignItems: "center" })}>
        <span className={css({ display: "inline-flex", gap: "8px", alignItems: "center" })}>
          <Icon icon={TrendingUp} />
          Net worth up
        </span>
        <Icon icon={AlertTriangle} label="Warning" />
      </div>
    </section>
  </div>
);

const meta: Meta<typeof Icon> = {
  title: "2. Primitives/Icon",
  component: Icon,
  parameters: { layout: "fullscreen" },
  render: () => <IconGallery />,
};

export default meta;
type Story = StoryObj<typeof Icon>;

export const Gallery: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const labelled = canvas.getByRole("img", { name: "Warning" });
    await expect(labelled).toBeInTheDocument();
    // Only the one labelled icon is exposed; the other 72 gallery icons are decorative.
    await expect(canvas.getAllByRole("img")).toHaveLength(1);
    const hidden = canvasElement.querySelectorAll('svg[aria-hidden="true"]');
    await expect(hidden.length).toBeGreaterThan(70);
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

const STAMPED: ReadonlyArray<readonly [string, LucideIcon]> = [
  ["Info", Info],
  ["AlertTriangle", AlertTriangle],
  ["Plus", Plus],
  ["Trash2", Trash2],
  ["SlidersHorizontal", SlidersHorizontal],
  ["Lock", Lock],
  // Direction glyphs: asked for the stamp, drawn plain (spec 3.5).
  ["ChevronDown", ChevronDown],
  ["ArrowRight", ArrowRight],
  ["X", X],
  ["Check", Check],
];

const StampRow = () => (
  <div
    className={css({
      p: "24px",
      backgroundColor: "surface.card",
      color: "text.primary",
      display: "flex",
      flexWrap: "wrap",
      gap: "16px",
      alignItems: "center",
    })}
  >
    {STAMPED.map(([name, icon]) => (
      <span
        className={css({ display: "inline-flex", gap: "8px", alignItems: "center" })}
        key={name}
      >
        <Icon icon={icon} size="sm" stamp="small" />
        <span className={css({ textStyle: "body.sm" })}>{name}</span>
      </span>
    ))}
  </div>
);

const stampPlay: Story["play"] = async ({ canvasElement }) => {
  // All ten ask for the stamp; app-look.css skips the direction glyphs by their Lucide class, so
  // six draw the disc and the four direction glyphs stay plain.
  const asked = [...canvasElement.querySelectorAll<SVGSVGElement>('svg[data-stamp="small"]')];
  await expect(asked).toHaveLength(10);
  const discs = asked.filter((svg) => getComputedStyle(svg).backgroundImage !== "none");
  const plain = asked.filter((svg) => getComputedStyle(svg).backgroundImage === "none");
  await expect(discs).toHaveLength(6);
  await expect(plain).toHaveLength(4);
  // A 22px disc (16px glyph and 3px padding); its -3px margin keeps the layout at 16px.
  for (const svg of discs) {
    await expect(svg.getBoundingClientRect().width).toBe(22);
  }
  // A plain direction glyph keeps its 16px box.
  for (const svg of plain) {
    await expect(svg.getBoundingClientRect().width).toBe(16);
  }
};

/** The small stamp (`stamp="small"`): a paper disc, no ring. Direction glyphs stay plain. */
export const SmallStamp: Story = {
  globals: { theme: "light" },
  render: () => <StampRow />,
  play: stampPlay,
};

export const SmallStampDark: Story = {
  globals: { theme: "dark" },
  render: () => <StampRow />,
  play: stampPlay,
};
