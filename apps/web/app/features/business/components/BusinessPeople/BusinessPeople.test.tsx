import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { PEOPLE, PRIYA } from "../../business.fixtures";
import { BusinessPeople } from "./BusinessPeople";
import type { BusinessPeopleProps } from "./BusinessPeople";

const [PRIYAS, SAMS] = PEOPLE;
const show = (over: Partial<BusinessPeopleProps> = {}) => {
  const calls = {
    onOpen: vi.fn<BusinessPeopleProps["onOpen"]>(),
    onInvite: vi.fn<BusinessPeopleProps["onInvite"]>(),
    onHandOver: vi.fn<BusinessPeopleProps["onHandOver"]>(),
    onOwnName: vi.fn<() => void>(),
    onLeave: vi.fn<() => void>(),
    onClose: vi.fn<() => void>(),
  };
  render(
    <BusinessPeople
      isOwner
      addPerson={{ id: "add", label: "Add a person" }}
      memberId={null}
      ownerName="Alex"
      people={PEOPLE}
      {...calls}
      {...over}
    />,
  );
  return { ...calls, user: userEvent.setup() };
};
const rows = () => screen.getAllByRole("listitem").map((row) => row.textContent);
const press = (name: string) => screen.getByRole("button", { name });

describe("BusinessPeople", () => {
  it("gives the owner each person to change, and what comes next for them", async () => {
    const { user, ...calls } = show();
    expect(rows()).toEqual([
      expect.stringMatching(/^Alex \(you\)Owner/),
      expect.stringMatching(/^PriyaDirector or partner, joined 21 December 2026.*Hand over/),
      expect.stringMatching(/^SamBookkeeper, name only.*Invite/),
    ]);
    await user.click(press("Alex (you)"));
    expect(calls.onOwnName).toHaveBeenCalledTimes(1);
    await user.click(press("Priya"));
    expect(calls.onOpen).toHaveBeenCalledExactlyOnceWith(PRIYAS);
    await user.click(press("Hand over: Priya"));
    expect(calls.onHandOver).toHaveBeenCalledExactlyOnceWith(PRIYAS);
    await user.click(press("Invite: Sam"));
    expect(calls.onInvite).toHaveBeenCalledExactlyOnceWith(SAMS);
    await user.click(press("Close the business"));
    expect(calls.onClose).toHaveBeenCalledTimes(1);
  });

  it("lets anybody else see who is in it, and leave", async () => {
    const { user, onLeave } = show({ isOwner: false, memberId: PRIYA, ownerName: null });
    expect(rows()[0]).toMatch(/^The ownerOwner/);
    expect(rows()[1]).toMatch(/^Priya \(you\)/);
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Leave"]);
    await user.click(press("Leave"));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
