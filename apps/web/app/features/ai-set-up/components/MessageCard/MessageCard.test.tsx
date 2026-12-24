import { AI_SET_UP_MESSAGE } from "@flump/copy/aiSetUp";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { MessageCard } from "./MessageCard";

it("opens and closes the whole message, and says which it is", () => {
  const onToggle = vi.fn();
  const { rerender } = render(<MessageCard onToggle={onToggle} />);
  const read = screen.getByRole("button", { name: "Read the whole message" });
  expect(read.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(read);
  expect(onToggle).toHaveBeenCalledOnce();
  rerender(<MessageCard isWhole onToggle={onToggle} />);
  expect(screen.getByTestId("ai-set-up-message").children).toHaveLength(
    AI_SET_UP_MESSAGE.rest.length + 1,
  );
  expect(screen.getByRole("button", { name: "Show less" })).toBeDefined();
});
