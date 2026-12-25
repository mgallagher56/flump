import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BackLink } from "./BackLink";

// The global setup renders router links as their children only; here the destination matters.
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  Link: ({ children, to, ...rest }: { children?: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

describe("BackLink", () => {
  it("leaves a flow in place with a button, not a link, and calls back once", () => {
    const onClick = vi.fn();
    render(<BackLink onClick={onClick}>Back to budget</BackLink>);
    const button = screen.getByRole("button", { name: "Back to budget" });
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("cannot be pressed while the flow is saving", () => {
    const onClick = vi.fn();
    render(
      <BackLink disabled onClick={onClick}>
        Back to budget
      </BackLink>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Back to budget" }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("goes to the parent page as a link, with no button", () => {
    render(<BackLink to="/app/accounts">Back to accounts</BackLink>);
    const link = screen.getByRole("link", { name: "Back to accounts" });
    expect(link.getAttribute("href")).toBe("/app/accounts");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
