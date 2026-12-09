import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { KpiCard } from "../KpiCard/KpiCard";
import { FigureWorkingGroup } from "./FigureWorkingGroup";

const potsWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "total in your pots",
  parts: [
    { labelKey: "work", label: "Workplace pension", sign: "+", amount: 61_400 },
    { labelKey: "sipp", label: "Personal pension", sign: "+", amount: 22_800 },
  ],
  total: 84_200,
  resultLabel: "in pensions in total",
};

const goingInWorking: FigureWorkingModel = {
  kind: "sum",
  figureLabel: "going in each month",
  parts: [
    { labelKey: "you", label: "you", sign: "+", amount: 375 },
    { labelKey: "employer", label: "your employer", sign: "+", amount: 265 },
  ],
  total: 640,
  resultLabel: "a month",
};

const isaWorking: FigureWorkingModel = {
  kind: "formula",
  figureLabel: "paid into ISAs this tax year",
  sentence: "£500 a month × 8 months since 6 April = £4,000 paid into adult ISAs.",
};

const meta: Meta<typeof FigureWorkingGroup> = {
  title: "2. Primitives/FigureWorkingGroup",
  component: FigureWorkingGroup,
  parameters: { layout: "padded" },
  render: () => (
    <div className={css({ display: "grid", gap: "4", gridTemplateColumns: { lg: "3" } })}>
      <button type="button">Before the figures</button>
      <FigureWorkingGroup label="How these figures are worked out">
        <KpiCard
          id="pension-pots"
          label="Total in your pots"
          value={84_200}
          valueFormat={{ fractionDigits: 0 }}
          working={potsWorking}
        />
        <KpiCard
          id="pension-going-in"
          label="Going in each month"
          value={640}
          valueFormat={{ fractionDigits: 0 }}
          working={goingInWorking}
        />
        <KpiCard
          id="isa-used"
          label="Paid into ISAs this tax year"
          value={4000}
          valueFormat={{ fractionDigits: 0 }}
          working={isaWorking}
        />
      </FigureWorkingGroup>
      <button type="button">After the figures</button>
    </div>
  ),
};

export default meta;
type Story = StoryObj<typeof FigureWorkingGroup>;

/**
 * Three figures' workings as one Tab stop: Tab reaches the first, the arrow keys move between
 * them, Enter opens the focused one and the next Tab leaves the group.
 */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const pots = canvas.getByRole("button", { name: "How total in your pots is worked out" });
    const goingIn = canvas.getByRole("button", { name: "How going in each month is worked out" });
    const isa = canvas.getByRole("button", {
      name: "How paid into ISAs this tax year is worked out",
    });

    await userEvent.click(canvas.getByRole("button", { name: "Before the figures" }));
    await userEvent.tab();
    await expect(pots).toHaveFocus();
    await expect(
      canvas.getByRole("group", { name: "How these figures are worked out" }),
    ).toContainElement(pots);

    await userEvent.keyboard("{ArrowRight}");
    await expect(goingIn).toHaveFocus();
    await expect(goingIn).toHaveAttribute("tabindex", "0");
    await expect(pots).toHaveAttribute("tabindex", "-1");
    await userEvent.keyboard("{End}");
    await expect(isa).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    await expect(goingIn).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: "How this is worked out" });
    await expect(dialog).toHaveTextContent(
      "You £375+plus Your employer £265=equals Going in each month £640",
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await expect(goingIn).toHaveFocus();

    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "After the figures" })).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(goingIn).toHaveFocus();
  },
};

/** The same group in the light theme, set explicitly. */
export const Light: Story = { ...Default, globals: { theme: "light" } };

/** The same group in the dark theme. */
export const Dark: Story = { ...Default, globals: { theme: "dark" } };
