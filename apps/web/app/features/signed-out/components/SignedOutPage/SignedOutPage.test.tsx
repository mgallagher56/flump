import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SignedOutPage } from "./SignedOutPage";

const rootUser = vi.fn<() => { id: string } | null>(() => null);
vi.mock("~/hooks/useRootUser", () => ({ useRootUser: () => rootUser() }));

describe("SignedOutPage", () => {
  it("leaves its footer out when signed in, since the app shell draws one", () => {
    rootUser.mockReturnValueOnce({ id: "user_1" });
    render(
      <SignedOutPage>
        <p>Page body</p>
      </SignedOutPage>,
    );
    expect(screen.getByText("Page body")).toBeDefined();
    expect(screen.queryByRole("contentinfo")).toBeNull();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("renders its children above the footer", () => {
    render(
      <SignedOutPage>
        <p>Page body</p>
      </SignedOutPage>,
    );
    expect(screen.getByText("Page body")).toBeDefined();
    expect(screen.getByRole("contentinfo")).toBeDefined();
  });
});
