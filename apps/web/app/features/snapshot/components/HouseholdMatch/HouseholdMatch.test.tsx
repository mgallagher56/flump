import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { HouseholdMatch } from "./HouseholdMatch";
import type { HouseholdMatchProps } from "./HouseholdMatch";

const REF = "11111111-1111-4111-8111-111111111111";
const joint = { ref: REF, name: "Joint current", type: "Current", balance: 2120.5 };

const setup = (props: Partial<HouseholdMatchProps> = {}) => {
  const onUse = vi.fn();
  const onMatch = vi.fn(async () => true);
  render(
    <HouseholdMatch
      accountId="a1"
      accountName="Bills"
      offer={{ choices: [joint], matched: joint, balance: 2120.5 }}
      onMatch={onMatch}
      onUse={onUse}
      {...props}
    />,
  );
  return { onUse, onMatch, user: userEvent.setup() };
};

describe("HouseholdMatch", () => {
  it("offers the matched account's balance, pence and all, and saves nothing itself", async () => {
    const { onUse, onMatch, user } = setup();
    expect(screen.getByText("Matched to Joint current")).toBeDefined();
    await user.click(
      screen.getByRole("button", { name: /^Use £2,120\.50 from your household ?, Bills$/ }),
    );
    expect(onUse).toHaveBeenCalledWith(2120.5);
    expect(onMatch).not.toHaveBeenCalled();
  });

  it("with no balance this month there is no offer, and nothing says so (G4)", () => {
    setup({ offer: { choices: [joint], matched: joint, balance: null } });
    expect(screen.getByTestId("checkin-household-a1").textContent).toBe(
      "Matched to Joint currentChange match, Bills",
    );
  });

  it("choosing saves nothing until Save match, and the focus follows the controls", async () => {
    const { onMatch, user } = setup({ offer: { choices: [joint], matched: null, balance: null } });
    await user.click(screen.getByRole("button", { name: /^Match a shared account/ }));
    const select = screen.getByRole("combobox", { name: "Same account as" });
    await waitFor(() => expect(document.activeElement).toBe(select));
    await user.selectOptions(select, "Joint current, current account");
    expect(onMatch).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /^Save match/ }));
    expect(onMatch).toHaveBeenCalledWith(REF);
    expect(screen.queryByRole("combobox")).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: /^Match a shared account/ }),
      ),
    );
  });

  it("removes the match with Not matched, and stays open with the reason when it is not saved", async () => {
    const onMatch = vi.fn(async () => false);
    const { user } = setup({ onMatch, failure: "unconfirmed" });
    await user.click(screen.getByRole("button", { name: /^Change match/ }));
    await user.selectOptions(screen.getByRole("combobox"), "Not matched");
    await user.click(screen.getByRole("button", { name: /^Save match/ }));
    expect(onMatch).toHaveBeenCalledWith(null);
    expect(screen.getByRole("combobox")).toBeDefined();
    expect(screen.getByText(/We could not confirm the match was saved/)).toBeDefined();
  });

  it("cannot save while another account's match is being saved", async () => {
    const { user } = setup({ waiting: true });
    await user.click(screen.getByRole("button", { name: /^Change match/ }));
    expect(screen.getByRole("button", { name: /^Save match/ })).toHaveProperty("disabled", true);
  });
});
