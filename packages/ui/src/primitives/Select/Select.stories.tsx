import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { controlProps, FormField } from "../FormField/FormField";
import { Select } from "./Select";
import type { SelectProps } from "./Select";

const meta: Meta<typeof Select> = {
  title: "2. Primitives/Select",
  component: Select,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof Select>;

const cycles = [
  { value: "monthly", label: "Monthly" },
  { value: "four-weekly", label: "Every four weeks" },
  { value: "weekly", label: "Weekly" },
];

const Field = ({
  error,
  hint,
  ...selectProps
}: Partial<SelectProps> & { error?: string; hint?: string }) => (
  <div className={css({ maxWidth: "360px" })}>
    <FormField error={error} hint={hint} label="How often are you paid?" required>
      {(field) => (
        <Select
          {...controlProps(field)}
          options={cycles}
          placeholder="Choose one"
          {...selectProps}
        />
      )}
    </FormField>
  </div>
);

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const select = canvas.getByLabelText(/How often are you paid/);
  await userEvent.tab();
  await expect(select).toHaveFocus();
  await userEvent.selectOptions(select, "weekly");
  await expect(select).toHaveValue("weekly");
  await expect(select).toHaveAccessibleDescription("This sets your budget cycle");
};

export const Light: Story = {
  render: () => <Field hint="This sets your budget cycle" />,
  globals: { theme: "light" },
  play,
};

export const Dark: Story = {
  render: () => <Field hint="This sets your budget cycle" />,
  globals: { theme: "dark" },
  play,
};

export const Small: Story = {
  render: () => <Field hint="This sets your budget cycle" size="sm" />,
  globals: { theme: "light" },
};

export const Disabled: Story = {
  render: () => <Field defaultValue="monthly" disabled />,
  globals: { theme: "dark" },
};

export const ErrorState: Story = {
  render: () => <Field error="Choose how often you are paid" />,
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByLabelText(/How often are you paid/);
    await expect(select).toBeInvalid();
  },
};

export const ErrorDark: Story = {
  render: () => <Field error="Choose how often you are paid" />,
  globals: { theme: "dark" },
};

export const LongContent: Story = {
  render: () => (
    <div className={css({ maxWidth: "280px" })}>
      <FormField label="Account to overpay from">
        {(field) => (
          <Select
            {...controlProps(field)}
            defaultValue="long"
            options={[
              {
                value: "long",
                label:
                  "Santander Everyday Current Account (joint with Alex), ending 4821, £12,480.55",
              },
              { value: "short", label: "Monzo, £1,204.10" },
            ]}
          />
        )}
      </FormField>
    </div>
  ),
  globals: { theme: "light" },
};

const employment = [
  { value: "employed", label: "Employed" },
  { value: "self-employed", label: "Self-employed" },
];

/** R2-8: a hyphenated option keeps a normal hyphen (no tabular figures on the trigger text). */
const HyphenField = () => (
  <div className={css({ maxWidth: "360px" })}>
    <FormField label="Employment">
      {(field) => (
        <Select {...controlProps(field)} defaultValue="self-employed" options={employment} />
      )}
    </FormField>
  </div>
);

const hyphenPlay: Story["play"] = async ({ canvasElement }) => {
  const select = within(canvasElement).getByLabelText("Employment");
  await expect(select).toHaveValue("self-employed");
  await expect(getComputedStyle(select).fontVariantNumeric).toBe("normal");
};

export const HyphenatedOption: Story = {
  render: () => <HyphenField />,
  globals: { theme: "light" },
  play: hyphenPlay,
};

export const HyphenatedOptionDark: Story = {
  render: () => <HyphenField />,
  globals: { theme: "dark" },
  play: hyphenPlay,
};

/** App redesign 2.8: the field is pressed in (a shade at the top, a lit lower edge). */
const insetPlay =
  (base: Story): Story["play"] =>
  async (ctx) => {
    await base.play?.(ctx);
    const field = within(ctx.canvasElement).getByRole("combobox");
    const frame = field;
    await expect(getComputedStyle(frame).boxShadow.match(/inset/g)?.length).toBe(2);
  };

export const InsetLight: Story = { ...Light, play: insetPlay(Light) };
export const InsetDark: Story = { ...Dark, play: insetPlay(Dark) };
