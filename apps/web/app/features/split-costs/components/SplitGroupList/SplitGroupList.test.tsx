import type { SplitGroupSummaryDto } from "@flump/api-contract";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { IDLE, LISBON, VERSION } from "../../splitCosts.fixtures";
import { SplitGroupList } from "./SplitGroupList";
import type { SplitGroupListProps } from "./SplitGroupList";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const group = (change: Partial<SplitGroupSummaryDto>): SplitGroupSummaryDto => ({
  id: LISBON.id,
  name: "Lisbon",
  currency: "GBP",
  peopleCount: 3,
  costCount: 2,
  yourCost: 55,
  yourBalance: 35,
  allSettled: false,
  lastUsedAt: VERSION,
  ...change,
});

const show = (groups: SplitGroupListProps["groups"], state = IDLE) => {
  const onCreate = vi.fn<SplitGroupListProps["onCreate"]>();
  render(
    <MemoryRouter>
      <SplitGroupList
        currency="GBP"
        groups={groups}
        state={state}
        yourName="Sam"
        onCreate={onCreate}
      />
    </MemoryRouter>,
  );
  return { onCreate, user: userEvent.setup() };
};

const refusal = () => screen.queryByText("We could not make this group.");

describe("SplitGroupList", () => {
  it("shows where the reader stands in each group, in the group's currency", () => {
    show([
      group({}),
      group({ id: "b", name: "Mill Road", currency: "EUR", yourBalance: -12.5, costCount: 1 }),
      group({ id: "c", name: "Book club", yourBalance: 0 }),
    ]);
    const rows = within(screen.getByRole("list", { name: "Your groups" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Lisbon.*3 people, 2 costs.*£35\.00.*You are owed/),
      expect.stringMatching(/Mill Road.*3 people, 1 cost.*€12\.50.*You owe/),
      expect.stringMatching(/Book club.*Settled/),
    ]);
    expect(screen.getByRole("link", { name: "Lisbon" }).getAttribute("href")).toBe(
      `/app/split-costs/${LISBON.id}`,
    );
  });

  it("keeps settled groups apart, closed", async () => {
    const { user } = show([group({ allSettled: true, yourBalance: 0 })]);
    expect(screen.queryByRole("link", { name: "Lisbon" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Settled groups/ }));
    expect(screen.getByRole("link", { name: "Lisbon" })).toBeDefined();
  });

  it("says when every group is settled, and when a group has no costs", () => {
    show([group({ allSettled: true, yourBalance: 0 })]);
    expect(screen.getByText("Every group is settled.")).toBeDefined();
    cleanup();
    show([group({ costCount: 0, yourBalance: 0 })]);
    expect(screen.queryByText("Settled")).toBeNull();
    expect(screen.getByText("No costs yet")).toBeDefined();
  });

  it("shows a refusal in the form that was sent, and not in the next one", async () => {
    const { user } = show([group({})], { ...IDLE, error: "We could not make this group." });
    const start = () => user.click(screen.getByRole("button", { name: "New group" }));
    await start();
    expect(refusal()).toBeNull();
    await user.type(screen.getByRole("textbox", { name: "Group name" }), "Porto");
    await user.click(screen.getByRole("button", { name: "Create group" }));
    expect(refusal()).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await start();
    expect(refusal()).toBeNull();
  });

  it("starts a first group from the empty page, leaving blank names out", async () => {
    const { onCreate, user } = show([]);
    await user.click(screen.getByRole("button", { name: "New group" }));
    const dialog = within(screen.getByRole("dialog", { name: "New group" }));
    await user.click(dialog.getByRole("button", { name: "Create group" }));
    expect(dialog.getByText("Enter a name for the group.")).toBeDefined();
    expect(onCreate).not.toHaveBeenCalled();
    await user.type(dialog.getByRole("textbox", { name: "Group name" }), "Lisbon");
    await user.type(dialog.getByRole("textbox", { name: "Name of person 2" }), "Priya");
    await user.click(dialog.getByRole("button", { name: "Create group" }));
    expect(onCreate).toHaveBeenCalledWith({
      id: expect.any(String),
      name: "Lisbon",
      currency: "GBP",
      me: { id: expect.any(String), name: "Sam" },
      people: [{ id: expect.any(String), name: "Priya" }],
    });
  });
});
