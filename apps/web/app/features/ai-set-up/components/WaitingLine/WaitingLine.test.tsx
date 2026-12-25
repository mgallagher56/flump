import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { WaitingLine } from "./WaitingLine";

it("says what it waits for, or that the check failed with a way to try again", () => {
  const onTryAgain = vi.fn();
  const { rerender } = render(
    <WaitingLine hasFailed={false} onTryAgain={onTryAgain} text="Waiting for your figures" />,
  );
  expect(screen.getByRole("status").textContent).toBe("Waiting for your figures");
  rerender(<WaitingLine hasFailed onTryAgain={onTryAgain} text="Waiting for your figures" />);
  expect(screen.queryByText("Waiting for your figures")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onTryAgain).toHaveBeenCalledOnce();
});
