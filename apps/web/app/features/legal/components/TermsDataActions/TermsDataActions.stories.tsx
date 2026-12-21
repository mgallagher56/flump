import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, fn, userEvent, within } from "storybook/test";
import { TermsDataActions } from "./TermsDataActions";

const download = fn(async () => undefined);
const deleteAction = fn(async () => ({ outcome: "recent_login_required" }));

/** The story's `offerDownload`, read by the routed component (route components take no props). */
let offerDownload = true;

function Sections() {
  return <TermsDataActions download={download} offerDownload={offerDownload} />;
}

/** A router around the sections, so the delete request has the settings action to post to. */
const withRouter = (args: { offerDownload: boolean }): React.ReactElement => {
  offerDownload = args.offerDownload;
  const Stub = createRoutesStub([
    { path: "/", Component: Sections },
    { path: "/app/settings", action: deleteAction },
  ]);
  return <Stub initialEntries={["/"]} />;
};

const meta: Meta<typeof TermsDataActions> = {
  title: "3. Patterns/Legal/TermsDataActions",
  component: TermsDataActions,
  render: withRouter,
  args: { offerDownload: true },
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof TermsDataActions>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [heading] = await canvas.findAllByRole("heading", { name: "Download your data" });
    await expect(heading).toBeDefined();
    await expect(canvas.getAllByRole("heading", { name: "Delete your account" })).toHaveLength(
      canvas.getAllByRole("heading", { name: "Download your data" }).length,
    );
  },
};

export const DownloadStarted: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    download.mockClear();
    const [button] = await canvas.findAllByRole("button", { name: "Download your data" });
    await userEvent.click(button);
    await expect(download).toHaveBeenCalledTimes(1);
  },
};

/** Nothing stored yet: only "Delete your account", with no mention of a download. */
export const NothingToDownload: Story = {
  args: { offerDownload: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "Download your data" })).toBeNull();
    const [line] = await canvas.findAllByText("This deletes your Flump account.");
    await expect(line).toBeDefined();
  },
};
