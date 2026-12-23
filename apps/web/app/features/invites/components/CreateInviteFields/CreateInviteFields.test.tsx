import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { CreateInviteFields } from "./CreateInviteFields";

describe("<CreateInviteFields />", () => {
  it("asks for an optional label and makes the link", () => {
    render(<CreateInviteFields pending={false} />);
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: /^Label/ }).name).toBe("label");
    const button = screen.getByRole<HTMLButtonElement>("button", { name: "Create invite link" });
    expect(button.type).toBe("submit");
    expect(button.disabled).toBe(false);
  });

  it("shows why a link was not made, and waits while one is being made", () => {
    render(<CreateInviteFields error="The label is too long." pending />);
    expect(screen.getByText("The label is too long.")).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Creating…" }).disabled).toBe(
      true,
    );
  });
});
