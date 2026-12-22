import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE } from "../../splitCosts.fixtures";
import { NewGroupDialog } from "./NewGroupDialog";
import type { NewGroupDialogProps } from "./NewGroupDialog";

const field = (name: string) => screen.getByRole("textbox", { name });

describe("NewGroupDialog", () => {
  it("sends the people typed, in order, and the same ids when sent again", async () => {
    const onCreate = vi.fn<NewGroupDialogProps["onCreate"]>();
    const user = userEvent.setup();
    render(
      <NewGroupDialog
        open
        currency="GBP"
        state={IDLE}
        yourName=""
        onCancel={vi.fn()}
        onCreate={onCreate}
      />,
    );
    const create = () => user.click(screen.getByRole("button", { name: "Create group" }));
    await user.type(field("Group name"), "Mill Road");
    await create();
    expect(screen.getByText("Enter your name.")).toBeDefined();
    expect(onCreate).not.toHaveBeenCalled();
    await user.type(field("Your name in this group"), "Sam");
    await user.type(field("Name of person 2"), "Priya");
    await user.click(screen.getByRole("button", { name: "Remove person 3" }));
    await user.click(screen.getByRole("button", { name: "Add another person" }));
    await user.type(field("Name of person 3"), "Tom");
    await user.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "EUR");
    await create();
    await create();
    const [first, second] = onCreate.mock.calls.map(([group]) => group);
    expect(first).toMatchObject({ name: "Mill Road", currency: "EUR", me: { name: "Sam" } });
    expect(first?.people.map((p) => p.name)).toEqual(["Priya", "Tom"]);
    expect(second).toEqual(first);
  });
});
