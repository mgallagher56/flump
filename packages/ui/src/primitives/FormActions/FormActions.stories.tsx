import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";
import { css } from "../../../styled-system/css";
import { Button } from "../Button/Button";
import { FormActions } from "./FormActions";

const meta: Meta<typeof FormActions> = {
  title: "2. Primitives/FormActions",
  component: FormActions,
  parameters: { layout: "padded" },
  args: {
    children: (
      <>
        <Button type="button" variant="ghost">
          Cancel
        </Button>
        <Button type="submit">Save changes</Button>
      </>
    ),
  },
};

export default meta;
type Story = StoryObj<typeof FormActions>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
  },
};

export const WithLeadingAction: Story = {
  args: {
    leading: (
      <Button type="button" variant="dangerSubtle">
        Delete pot
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Delete pot" })).toBeInTheDocument();
  },
};

/** As wide as a medium dialog's content: the main group wraps as one, 12px under the leading action. */
export const NarrowWithLeadingAction: Story = {
  args: WithLeadingAction.args,
  render: (args) => (
    <div className={css({ maxWidth: "400px" })}>
      <FormActions {...args} />
    </div>
  ),
};

export const Light: Story = {
  ...WithLeadingAction,
  globals: { theme: "light" },
};
export const Dark: Story = { ...WithLeadingAction, globals: { theme: "dark" } };

/** A phone: everything stacks full width, the primary on top and the leading action last. */
export const PhoneStack: Story = {
  args: WithLeadingAction.args,
  globals: { theme: "light", viewport: { value: "phone375" } },
  parameters: {
    viewport: {
      viewports: {
        phone375: {
          name: "Phone 375",
          styles: { width: "375px", height: "812px" },
          type: "mobile",
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const save = canvas.getByRole("button", { name: "Save changes" }).getBoundingClientRect();
    const cancel = canvas.getByRole("button", { name: "Cancel" }).getBoundingClientRect();
    const remove = canvas.getByRole("button", { name: "Delete pot" }).getBoundingClientRect();
    await expect(save.top).toBeLessThan(cancel.top);
    await expect(cancel.top).toBeLessThan(remove.top);
  },
};
