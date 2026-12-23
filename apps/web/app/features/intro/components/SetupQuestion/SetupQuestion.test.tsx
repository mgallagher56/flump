import { SETUP_PICK_KEYS } from "@flump/api-contract";
import { SETUP_PICK_LABELS } from "@flump/copy/onboarding";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SetupQuestion } from "./SetupQuestion";
import type { SetupQuestionProps } from "./SetupQuestion";

const show = (props: Partial<SetupQuestionProps> = {}) => {
  const onChange = vi.fn();
  render(
    <>
      <h2 id="ask">What would you like help with?</h2>
      <SetupQuestion
        labelledBy="ask"
        offered={SETUP_PICK_KEYS}
        onChange={onChange}
        picks={[]}
        {...props}
      />
    </>,
  );
  return onChange;
};

describe("SetupQuestion", () => {
  it("offers each answer once, none ticked, in a group named by its question", () => {
    show();
    const group = screen.getByRole("group", { name: "What would you like help with?" });
    expect(within(group).getAllByRole("checkbox")).toHaveLength(SETUP_PICK_KEYS.length);
    expect(within(group).queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
  });

  it("leaves out the answers this person is not offered", () => {
    show({ offered: ["debt"] });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: SETUP_PICK_LABELS.debt })).toBeDefined();
  });

  it("adds a ticked answer to the others, and takes only the unticked one away", () => {
    const onChange = show({ picks: ["debt"] });
    fireEvent.click(screen.getByRole("checkbox", { name: SETUP_PICK_LABELS.mortgage }));
    expect(onChange).toHaveBeenLastCalledWith(["debt", "mortgage"]);
    fireEvent.click(screen.getByRole("checkbox", { name: SETUP_PICK_LABELS.debt }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("cannot be changed while the answers are being saved", () => {
    show({ disabled: true });
    expect(screen.getByRole<HTMLFieldSetElement>("group").disabled).toBe(true);
  });
});
