import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { Button } from "../../primitives/Button/Button";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { KpiStrip } from "./KpiStrip";

const phoneWidth = css({ width: "100%", maxWidth: "343px" });

const meta: Meta<typeof KpiStrip> = {
  title: "3. Patterns/KpiStrip",
  component: KpiStrip,
  parameters: {
    layout: "padded",
  },
};

export default meta;
type Story = StoryObj<typeof KpiStrip>;

const FourUp = () => (
  <KpiStrip columns={4}>
    <KpiCard
      delta={{ direction: "down", text: "-£240 a month", polarity: "liability" }}
      label="Monthly payments"
      subtext="Minimum payments on all your debts"
      value="£315"
    />
    <KpiCard label="Debt-free date" subtext="Paying the highest rate first" value="Aug 2026" />
    <KpiCard label="Interest saved" subtext="Compared with minimum payments" value="£2,140" />
    <KpiCard label="Credit cards and overdraft" subtext="Your highest-rate debts" value="£4,200" />
  </KpiStrip>
);

const fourPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Monthly payments")).toBeInTheDocument();
  await expect(canvas.getByText("Debt-free date")).toBeInTheDocument();
};

export const FourColumns: Story = {
  render: () => <FourUp />,
  globals: { theme: "light" },
  play: fourPlay,
};

export const FourColumnsDark: Story = {
  render: () => <FourUp />,
  globals: { theme: "dark" },
  play: fourPlay,
};

/**
 * Round 4: two cards split the full width into equal halves, so the strip lines up with the hero,
 * and each carries a one-line caption so neither reads as empty. View at 1280 and on a phone.
 */
const TwoUp = () => (
  <KpiStrip
    items={[
      <KpiCard
        key="in"
        label="Money in each month"
        subtext="After tax"
        value={2085}
        valueFormat={{ fractionDigits: 0 }}
      />,
      <KpiCard
        key="out"
        label="Going out each month"
        subtext="Bills, spending and savings"
        value={1960}
        valueFormat={{ fractionDigits: 0 }}
      />,
    ]}
  />
);

const twoPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByText("Money in each month")[0]).toBeInTheDocument();
  await expect(canvas.getAllByText("Going out each month")[0]).toBeInTheDocument();
};

export const TwoUpHalves: Story = {
  render: () => <TwoUp />,
  globals: { theme: "light" },
  parameters: { viewport: { defaultViewport: "desktop" } },
  play: twoPlay,
};

export const TwoUpHalvesDark: Story = {
  render: () => <TwoUp />,
  globals: { theme: "dark" },
  play: twoPlay,
};

/** Round 4: on a phone the two cards sit side by side, so the next section stays in view. */
export const TwoUpPhone: Story = {
  render: () => <TwoUp />,
  globals: { theme: "light" },
  parameters: { viewport: { defaultViewport: "mobile1" } },
  play: twoPlay,
};

/**
 * R2-2: a money value with a unit, a date, a plain number and a percentage share one value size,
 * and the cards stay level although only one has a caption.
 */
const MixedUnits = () => (
  <KpiStrip columns={4}>
    <KpiCard label="Monthly payment" value={305} valueFormat={{ fractionDigits: 0 }} />
    <KpiCard label="Debt-free date" value="December 2029" />
    <KpiCard label="Debts" value="3" />
    <KpiCard label="Interest rate" subtext="Average across your debts" value="19.9%" />
  </KpiStrip>
);

const mixedPlay: Story["play"] = async ({ canvasElement }) => {
  const values = [...canvasElement.querySelectorAll("[data-kpi-value]")];
  await expect(values).toHaveLength(4);
  const sizes = new Set(values.map((v) => getComputedStyle(v).fontSize));
  await expect(sizes.size).toBe(1);
  const heights = new Set(
    [...canvasElement.querySelectorAll("[data-kpi-value]")].map(
      (v) => v.closest<HTMLElement>("[data-density] > *")?.offsetHeight,
    ),
  );
  await expect(heights.size).toBe(1);
};

export const MixedUnitStrip: Story = {
  render: () => <MixedUnits />,
  globals: { theme: "light" },
  play: mixedPlay,
};

export const MixedUnitStripDark: Story = {
  render: () => <MixedUnits />,
  globals: { theme: "dark" },
  play: mixedPlay,
};

export const MixedUnitStripPhone: Story = {
  render: () => (
    <div className={phoneWidth}>
      <MixedUnits />
    </div>
  ),
  globals: { theme: "light" },
};

/** Three cards is the default (E16 P1.5): no `columns` prop needed. */
export const ThreeColumns: Story = {
  render: () => (
    <KpiStrip>
      <KpiCard label="Gross annual salary" value="£65,000" />
      <KpiCard
        deltaText="Salary sacrifice"
        deltaVariant="brand"
        label="Pension contribution"
        value="8.0%"
      />
      <KpiCard
        deltaText="England and NI"
        deltaVariant="neutral"
        label="Tax region"
        value="UK PAYE"
      />
    </KpiStrip>
  ),
  globals: { theme: "light" },
};

/**
 * Phone audit P20, P21, P22: on a phone three cards sit as two columns with the third full width,
 * the two figures on the first row share a line although one label wraps, and every figure has
 * the same size.
 */
const ThreeOnPhoneStrip = () => (
  <KpiStrip>
    <KpiCard label="Monthly payment" value={1150} />
    <KpiCard label="Interest you pay over the whole term" value={98_400} />
    <KpiCard label="Mortgage-free date" value="March 2051" />
  </KpiStrip>
);

const threeOnPhonePlay: Story["play"] = async ({ canvasElement }) => {
  const values = Array.from(canvasElement.querySelectorAll<HTMLElement>("[data-kpi-value]"));
  await expect(values).toHaveLength(3);
  const [first, second, third] = values.map((v) => v.getBoundingClientRect());
  if (!first || !second || !third) {
    return;
  }
  // First row: side by side, figures on one line whatever the labels do.
  await expect(Math.abs(first.top - second.top)).toBeLessThanOrEqual(1);
  // Third card: under them, full width (below `sm`, 40em).
  if (window.innerWidth < 640) {
    await expect(third.top).toBeGreaterThan(first.bottom);
  }
  const [a, , c] = values.map((v) => getComputedStyle(v).fontSize);
  await expect(c).toBe(a);
};

export const ThreeOnPhone: Story = {
  render: () => <ThreeOnPhoneStrip />,
  globals: { theme: "light" },
  parameters: { viewport: { defaultViewport: "mobile1" } },
  play: threeOnPhonePlay,
};

export const ThreeOnPhoneDark: Story = { ...ThreeOnPhone, globals: { theme: "dark" } };

/**
 * P22 on a 340px phone: a 308px strip, where the third card's content box sits just under the
 * width it steps down at. Sized by its wrapper, since the runner keeps one viewport.
 */
export const ThreeOnNarrowPhone: Story = {
  ...ThreeOnPhone,
  render: () => (
    <div className={css({ width: "308px" })}>
      <ThreeOnPhoneStrip />
    </div>
  ),
};

export const WithEmptyAndLoading: Story = {
  render: () => (
    <KpiStrip columns={4}>
      <KpiCard
        emptyAction={<Button size="sm">Add</Button>}
        label="Emergency fund"
        value={undefined}
      />
      <KpiCard label="Net worth" loading />
      <KpiCard label="Monthly surplus" value="£0" />
      <KpiCard label="Savings rate" value="12.5%" />
    </KpiStrip>
  ),
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Not set")).toBeInTheDocument();
    await expect(canvas.getByText("£0")).toBeInTheDocument();
  },
};

export const LongLabels: Story = {
  render: () => (
    <KpiStrip columns={4}>
      <KpiCard label="Cumulative overpayments across all unsecured borrowing" value="£12,345" />
      <KpiCard label="Self Assessment payment on account due 31 January" value="£3,210" />
      <KpiCard label="Marginal rate in the Personal Allowance taper" value="60%" />
      <KpiCard label="Employer pension contribution this tax year" value="£4,800" />
    </KpiStrip>
  ),
  globals: { theme: "dark" },
};

const ItemsTupleStrip = () => (
  <KpiStrip
    items={[
      <KpiCard key="nw" label="Net worth" value={184_250} />,
      <KpiCard
        delta={{ direction: "down", text: "-£1,240 this month", polarity: "liability" }}
        key="mortgage"
        label="Mortgage balance"
        value={182_450}
      />,
      <KpiCard key="cash" label="Cash" value={12_400} valueFormat={{ compact: true }} />,
      <KpiCard
        emptyAction={<Button size="sm">Add</Button>}
        key="pension"
        label="Pension"
        value={null}
      />,
    ]}
  />
);

const itemsPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByText("£184,250").length).toBeGreaterThan(0);
  await expect(canvas.getAllByText("Not set").length).toBeGreaterThan(0);
};

export const ItemsTuple: Story = {
  render: () => <ItemsTupleStrip />,
  globals: { theme: "dark" },
  play: itemsPlay,
};

export const ItemsTupleLight: Story = {
  render: () => <ItemsTupleStrip />,
  globals: { theme: "light" },
  play: itemsPlay,
};

const LongValuesStrip = () => (
  <KpiStrip
    items={[
      <KpiCard
        delta={{ direction: "down", text: "-£12,400", polarity: "liability" }}
        key="a"
        label="Net worth"
        value={-1_234_567}
      />,
      <KpiCard key="b" label="Mortgage balance" value={1_234_567} />,
      <KpiCard key="c" label="Pension pot" value={-987_654} />,
      <KpiCard emptyAction={<Button size="sm">Add</Button>} key="d" label="Cash" value={null} />,
    ]}
  />
);

/** At 375px the strip is a 2x2 grid; no card may overflow horizontally. */
export const PhoneLongValues: Story = {
  render: () => <LongValuesStrip />,
  globals: { theme: "light" },
  parameters: { viewport: { defaultViewport: "mobile1" } },
  decorators: [
    (Story) => (
      <div className={phoneWidth}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("minus £1,234,567").length).toBeGreaterThan(0);
    // Skip the 1px visually-hidden spans: their spoken text is clipped, not overflowing.
    const strips = canvasElement.querySelectorAll<HTMLElement>('[data-density="compact"]');
    await expect(strips.length).toBeGreaterThan(0);
    for (const strip of Array.from(strips)) {
      await expect(strip.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
      for (const el of Array.from(strip.querySelectorAll<HTMLElement>("*"))) {
        if (el.getBoundingClientRect().width <= 1) {
          continue;
        }
        await expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1);
      }
    }
  },
};

const promptLink = css({ color: "primary", textDecoration: "underline", fontWeight: "medium" });

const MostlyUnsetStrip = () => (
  <KpiStrip
    emptyPrompt={{
      title: "Add your interest rate and term to see your payment breakdown",
      action: (
        <a className={promptLink} href="#details">
          Update your details
        </a>
      ),
    }}
  >
    <KpiCard label="Balance" value={182_450} />
    <KpiCard label="Monthly payment" value={null} />
    <KpiCard label="Interest rate" value={null} />
  </KpiStrip>
);

const promptPlay: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", {
      name: "Add your interest rate and term to see your payment breakdown",
    }),
  ).toBeInTheDocument();
  await expect(canvas.getByRole("link", { name: "Update your details" })).toBeInTheDocument();
  await expect(canvas.queryByText("Not set")).toBeNull();
};

/** Half or more cards unset: one prompt naming what is missing replaces the strip (E16 P3.2). */
export const MostlyNotSet: Story = {
  render: () => <MostlyUnsetStrip />,
  globals: { theme: "light" },
  play: promptPlay,
};

export const MostlyNotSetDark: Story = {
  render: () => <MostlyUnsetStrip />,
  globals: { theme: "dark" },
  play: promptPlay,
};
