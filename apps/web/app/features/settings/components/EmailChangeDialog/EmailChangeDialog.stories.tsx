import type { Decorator, Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import type { EmailChangeActionData } from "~/features/settings/emailChange";
import { EmailChangeDialog } from "./EmailChangeDialog";

/** On a router whose Profile action sends the code, and refuses it when it is used. */
const onProfile: Decorator = (Story) => {
  const Stub = createRoutesStub([
    {
      path: "/app/profile",
      Component: Story,
      action: async ({ request }): Promise<EmailChangeActionData> =>
        (await request.formData()).has("code")
          ? { step: "confirm", ok: false, problem: "codeRefused" }
          : { step: "start", ok: true },
    },
  ]);
  return <Stub initialEntries={["/app/profile"]} />;
};

const sendCode = async () => {
  await userEvent.type(await screen.findByLabelText(/New email address/), "new@example.com");
  await userEvent.click(screen.getByRole("button", { name: "Send code" }));
  await expect(await screen.findByLabelText(/Code from the email/)).toHaveFocus();
};

const meta: Meta<typeof EmailChangeDialog> = {
  title: "3. Patterns/Settings/EmailChangeDialog",
  component: EmailChangeDialog,
  tags: ["visual"],
  args: { open: true, formKey: "a", onCancel: fn(), onChanged: fn() },
};

export default meta;
type Story = StoryObj<typeof EmailChangeDialog>;

export const Default: Story = {};

export const DefaultDark: Story = { globals: { theme: "dark" } };

export const AddressMissing: Story = {
  tags: ["!visual"],
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: "Send code" }));
    const message = await screen.findByText(/Enter a full email address/);
    // It fades in.
    await waitFor(() => expect(message).toBeVisible());
  },
};

export const CodeStep: Story = {
  decorators: [onProfile],
  play: sendCode,
};

export const CodeStepDark: Story = { ...CodeStep, globals: { theme: "dark" } };

export const WrongCode: Story = {
  decorators: [onProfile],
  play: async () => {
    await sendCode();
    await userEvent.type(screen.getByLabelText(/Code from the email/), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Change email" }));
    const message = await screen.findByText(/That code did not work/);
    await waitFor(() => expect(message).toBeVisible());
  },
};
