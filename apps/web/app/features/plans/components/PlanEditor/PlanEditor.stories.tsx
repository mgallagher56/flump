import type { PlanDto } from "@flump/api-contract";
import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { ToastProvider } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { createContext, useContext } from "react";
import type { ComponentProps, FC } from "react";
import { createRoutesStub } from "react-router";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import {
  BUDGET_ROWS,
  CAR_CHANGE,
  CAR_PLAN,
  EMPTY_ROWS,
  GYM,
  PAY_PLAN,
  PAY_STOP,
  PLAN_ROWS,
  RENT_CHANGE,
} from "../../plans.fixtures";
import { PlanEditor } from "./PlanEditor";

type EditorProps = ComponentProps<typeof PlanEditor>;

const EditorArgs = createContext<EditorProps | null>(null);

const EditorPage: FC = () => {
  const args = useContext(EditorArgs);
  return args ? <PlanEditor {...args} /> : null;
};

const RouterRefusingEverySaveAtTheLimit = createRoutesStub([
  { path: "/", Component: EditorPage, action: () => ({ success: false, atLimit: true }) },
]);

const InRouter: FC<EditorProps> = (props) => (
  <ToastProvider>
    <EditorArgs value={props}>
      <RouterRefusingEverySaveAtTheLimit />
    </EditorArgs>
  </ToastProvider>
);

const meta: Meta<typeof PlanEditor> = {
  title: "3. Patterns/Plan a change/PlanEditor",
  component: PlanEditor,
  args: { plan: CAR_PLAN, planCount: 3, rows: PLAN_ROWS, tryOption: null, hasPlus: true },
  render: (args) => <InRouter {...args} />,
};

export default meta;
type Story = StoryObj<typeof PlanEditor>;

export const Saved: Story = { tags: ["visual"] };

export const SavedDark: Story = { globals: { theme: "dark" } };

export const New: Story = { args: { plan: null } };

export const TryOne: Story = {
  args: { plan: null, tryOption: "newAmount" },
};

export const TryOneNeedsPlus: Story = {
  args: { plan: null, tryOption: "newAmount", hasPlus: false },
};

export const NoBudget: Story = { args: { plan: null, rows: EMPTY_ROWS } };

export const IncomeStopped: Story = { args: { plan: PAY_PLAN } };

export const Typing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "Edit Car" }));
    const amount = await canvas.findByRole("textbox", { name: /^Amount/ });
    await userEvent.clear(amount);
    await userEvent.type(amount, "3000");
    await expect(canvas.getByTestId("plan-with-plan")).toHaveTextContent("£3,700 less than");
  },
};

const goneAndOutside: PlanDto = {
  ...CAR_PLAN,
  changes: [
    { ...RENT_CHANGE, line: { entryId: PAY_PLAN.id } },
    { ...PAY_STOP, line: { entryId: GYM }, lineName: "Gym", fromMonth: "2027-06" },
    CAR_CHANGE,
  ],
};
export const LineGone: Story = {
  args: {
    plan: goneAndOutside,
    rows: {
      ...PLAN_ROWS,
      budgetEntries: BUDGET_ROWS.map((row) =>
        row.id === GYM ? { ...row, endMonth: "2027-02" } : row,
      ),
    },
  },
};

export const AtLimit: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: PLAN_A_CHANGE.save }));
    await expect(await canvas.findByText(PLAN_A_CHANGE.atLimit(3))).toBeVisible();
  },
};

export const Naming: Story = {
  args: { plan: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByTestId("plan-starter-stopLine"));
    await userEvent.selectOptions(
      await canvas.findByRole("combobox", { name: /Which line/ }),
      "Gym",
    );
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: /^From/ }), "2027-02");
    await userEvent.click(canvas.getByRole("button", { name: "Add to plan" }));
    await userEvent.click(canvas.getByRole("button", { name: PLAN_A_CHANGE.save }));
    const name = await screen.findByRole("textbox", { name: PLAN_A_CHANGE.name });
    await waitFor(() => expect(name).toBeVisible());
  },
};
