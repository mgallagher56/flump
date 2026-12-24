import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ApproveAppSheet } from "./ApproveAppSheet";
import { approveAppSheetStates as states } from "./ApproveAppSheet.states";

const show = (props: ComponentProps<typeof ApproveAppSheet>) =>
  render(
    <ThemeProvider scheme="light">
      <ApproveAppSheet {...props} />
    </ThemeProvider>,
  );

describe("ApproveAppSheet", () => {
  it("names the app and what was picked, and asks before anything happens", async () => {
    const [onApprove, onRefuse] = [jest.fn(), jest.fn()];
    await show({ ...states.asking, visible: true, onApprove, onRefuse });
    expect(screen.getByText("Approve Claude?")).toBeOnTheScreen();
    expect(screen.getByText(/Accounts and net worth, Budget/)).toBeOnTheScreen();
    expect(onApprove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Not me" }));
    expect(onRefuse).toHaveBeenCalledTimes(1);
    expect(onApprove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    expect(onApprove).toHaveBeenCalledTimes(1);
  });

  it("says when it signed in, on the London date", async () => {
    // 23:30 UTC on 30 June is 00:30 on 1 July in London.
    await show({ ...states.asking, visible: true, signedInAt: "2026-06-30T23:30:00.000Z" });
    expect(screen.getByText("Signed in on 1 Jul 2026.")).toBeOnTheScreen();
  });

  it("says that names and details go too, that more wait, and what Not me ends", async () => {
    const view = await show({ ...states.oneOfSeveral, visible: true });
    const said = [
      /It will also see names and details\./,
      AI_SET_UP.approve.several,
      AI_SET_UP.approve.disconnectsAll("Claude"),
    ];
    for (const words of said) {
      expect(screen.getByText(words)).toBeOnTheScreen();
    }
    await view.unmount();
    await show({ ...states.asking, visible: true });
    for (const words of said) {
      expect(screen.queryByText(words)).toBeNull();
    }
  });

  it("says why it failed and can be tried again", async () => {
    const onApprove = jest.fn();
    await show({ ...states.failed, visible: true, onApprove });
    expect(screen.getByText(AI_SET_UP.approve.failed)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("approve-app-approve"));
    expect(onApprove).toHaveBeenCalledTimes(1);
  });

  it("cannot be refused while it is approving", async () => {
    const onRefuse = jest.fn();
    await show({ ...states.approving, visible: true, onRefuse });
    await fireEvent.press(screen.getByTestId("approve-app-refuse"));
    expect(onRefuse).not.toHaveBeenCalled();
  });
});
