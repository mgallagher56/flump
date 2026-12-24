import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { LoadFailed } from "./LoadFailed";

it("says what could not be read, and tries again on press", () => {
  const onRetry = vi.fn();
  render(
    <LoadFailed
      id="failed"
      message="We could not load the list."
      retryLabel="Try again"
      onRetry={onRetry}
    />,
  );
  expect(screen.getByRole("alert").textContent).toContain("We could not load the list.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
