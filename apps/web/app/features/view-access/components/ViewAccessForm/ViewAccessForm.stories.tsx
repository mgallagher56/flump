import { VIEW_ACCESS_FORM } from "@flump/copy/viewAccess";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ENDS, TAX_YEARS } from "../../fixtures";
import { ViewAccessForm } from "./ViewAccessForm";

const meta: Meta<typeof ViewAccessForm> = {
  title: "6. Pages/View-only access/ViewAccessForm",
  component: ViewAccessForm,
  args: {
    choices: { kind: null, parts: [], taxYears: [], months: 3 },
    email: { value: "", onChange: fn() },
    ends: ENDS,
    errors: {},
    keepsEnd: null,
    onChange: fn(),
    taxYears: TAX_YEARS,
  },
};

export default meta;
type Story = StoryObj<typeof ViewAccessForm>;

export const New: Story = {};
export const NewDark: Story = { globals: { theme: "dark" } };
export const NothingFilledIn: Story = {
  args: {
    errors: {
      kind: VIEW_ACCESS_FORM.kindMissing,
      email: VIEW_ACCESS_FORM.emailInvalid,
      ticks: VIEW_ACCESS_FORM.nothingTicked,
    },
  },
};
export const Changing: Story = {
  args: {
    choices: { kind: "accountant", parts: ["budget"], taxYears: ["2026/27"], months: null },
    email: undefined,
    keepsEnd: "2027-03-25",
  },
};
