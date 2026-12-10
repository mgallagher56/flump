import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BackLink } from "./BackLink";

describe("BackLink", () => {
  it("leaves a flow in place with a button, not a link, and calls back once", () => {
    const onClick = vi.fn();
    render(<BackLink onClick={onClick}>Back to budget</BackLink>);
    const button = screen.getByRole("button", { name: "Back to budget" });
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("cannot be pressed twice while leaving saves", () => {
    const onClick = vi.fn();
    render(
      <BackLink disabled onClick={onClick}>
        Back to budget
      </BackLink>,
    );
    const button = screen.getByRole("button", { name: "Back to budget" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("goes to the parent page as a link, with no button", () => {
    // The global test setup renders router links as their children only.
    render(<BackLink to="/app/accounts">Back to accounts</BackLink>);
    expect(screen.getByText("Back to accounts")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
