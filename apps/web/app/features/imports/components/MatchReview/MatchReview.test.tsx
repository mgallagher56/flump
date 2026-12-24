import { JOINED_PREVIEW } from "@flump/finance-engine/imports-fixtures";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { MatchReview } from "./MatchReview";

const show = (over: Partial<ComponentProps<typeof MatchReview>> = {}) => {
  const onPick = vi.fn();
  render(
    <MatchReview
      matches={JOINED_PREVIEW.matches ?? []}
      netWorth={JOINED_PREVIEW.netWorth ?? null}
      onPick={onPick}
      picks={{}}
      {...over}
    />,
  );
  return onPick;
};
const match = (id: string) => within(screen.getByTestId(`import-match-${id}`));

describe("MatchReview", () => {
  it("strikes out the side that is not kept, in words too", () => {
    show({ picks: { cash: "saved" } });
    expect(match("cash").getByText("£5,000").tagName).toBe("SPAN");
    expect(match("cash").getByText("£6,250").tagName).toBe("S");
    expect(match("cash").getAllByText(", not kept")).toHaveLength(2);
    expect(match("debts").getByText("-£1,200").tagName).toBe("S");
  });

  it("strikes out neither when both are kept", () => {
    show({ picks: { cash: "both" } });
    expect(match("cash").queryByText(", not kept")).toBeNull();
  });

  it("names each choice by its set-up answer and says which was picked", async () => {
    const onPick = show();
    const group = screen.getByRole("group", {
      name: "Which to keep for Cash and emergency savings",
    });
    await userEvent.click(within(group).getByRole("radio", { name: "Keep both" }));
    expect(onPick).toHaveBeenCalledWith("cash", "both");
  });

  it("leaves out net worth when Flump cannot say what it would be, and an area with no match", () => {
    show({
      netWorth: null,
      matches: (JOINED_PREVIEW.matches ?? []).filter((m) => m.area === "budget"),
    });
    expect(screen.queryByTestId("import-net-worth")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Accounts" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Monthly budget" })).toBeDefined();
  });
});
