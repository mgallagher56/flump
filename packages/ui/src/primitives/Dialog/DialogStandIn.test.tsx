import { fireEvent, render, screen } from "@testing-library/react";
import type { FC, ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ConfirmDialog } from "../../patterns/ConfirmDialog/ConfirmDialog";
import { Sheet } from "../Sheet/Sheet";
import { Dialog } from "./Dialog";
import { DialogStandInContext } from "./DialogStandIn";
import type { DialogStandInProps } from "./DialogStandIn";

const StandIn: FC<DialogStandInProps> = ({ open, onOpenChange }) =>
  open ? (
    <button type="button" onClick={() => onOpenChange(false)}>
      stand-in
    </button>
  ) : null;

const inPlace = (children: ReactNode) =>
  render(<DialogStandInContext.Provider value={StandIn}>{children}</DialogStandInContext.Provider>);

describe("DialogStandInContext", () => {
  it.each([
    ["Dialog", Dialog],
    ["Sheet", Sheet],
  ])("opens in place of a %s, and closes what opened it", (_name, Window) => {
    const onOpenChange = vi.fn();
    inPlace(
      <Window open title="Edit" onOpenChange={onOpenChange}>
        the form
      </Window>,
    );
    expect(screen.queryByText("the form")).toBeNull();
    fireEvent.click(screen.getByText("stand-in"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("opens in place of a ConfirmDialog, so nothing can be confirmed", () => {
    inPlace(
      <ConfirmDialog
        open
        confirmLabel="Delete"
        description="It goes for good."
        scope="single"
        title="Delete it?"
        onConfirm={() => undefined}
        onOpenChange={() => undefined}
      />,
    );
    expect(screen.getByText("stand-in")).toBeTruthy();
    expect(screen.queryByText("Delete")).toBeNull();
  });

  it.each([
    ["Dialog", Dialog],
    ["Sheet", Sheet],
  ])("leaves a %s that only shows things", (_name, Window) => {
    inPlace(
      <Window open readOnly title="How it works" onOpenChange={() => undefined}>
        the words
      </Window>,
    );
    expect(screen.getByText("the words")).toBeTruthy();
    expect(screen.queryByText("stand-in")).toBeNull();
  });
});
