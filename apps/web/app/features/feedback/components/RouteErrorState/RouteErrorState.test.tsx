import { act, waitFor, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RouteErrorState } from "./RouteErrorState";

describe("RouteErrorState", () => {
  it("renders the server heading and calls onRetry from 'Try again'", () => {
    const onRetry = vi.fn();
    render(<RouteErrorState kind="server" onRetry={onRetry} />);

    expect(screen.getByRole("heading", { name: "We could not load this page" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows 'Trying again…' and disables the button while retrying", () => {
    render(<RouteErrorState kind="unavailable" onRetry={() => {}} retrying />);

    const button = screen.getByRole("button", { name: "Trying again…" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it("renders the not-found heading and a link to primaryHref", () => {
    render(
      <RouteErrorState
        kind="not-found"
        primaryHref="/app/accounts"
        primaryLabel="Back to accounts"
      />,
    );

    expect(screen.getByRole("heading", { name: "We cannot find that page" })).toBeDefined();
    const link = screen.getByRole("link", { name: "Back to accounts" });
    expect(link.getAttribute("href")).toBe("/app/accounts");
  });

  it("renders the unauthorised state with a POST form to /logout", () => {
    const { container } = render(<RouteErrorState kind="unauthorised" signInAction="/logout" />);

    expect(screen.getByRole("heading", { name: "Your session has ended" })).toBeDefined();
    const form = container.querySelector("form") as HTMLFormElement;
    expect(form.getAttribute("method")?.toLowerCase()).toBe("post");
    expect(form.getAttribute("action")).toBe("/logout");
    expect(screen.getByRole("button", { name: "Sign in again" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("defaults the unauthorised form action to /logout", () => {
    const { container } = render(<RouteErrorState kind="unauthorised" />);
    expect(container.querySelector("form")?.getAttribute("action")).toBe("/logout");
  });

  it("falls back to the generic state for unknown kinds", () => {
    render(<RouteErrorState kind="unknown" onRetry={() => {}} />);
    expect(screen.getByRole("heading", { name: "We could not load this page" })).toBeDefined();
  });

  it("renders a forbidden state", () => {
    render(<RouteErrorState kind="forbidden" />);
    expect(
      screen.getByRole("heading", { name: "You do not have access to this page" }),
    ).toBeDefined();
  });

  it("renders the not-invited state with Sign out as its only way on", () => {
    render(
      <RouteErrorState
        kind="not-invited"
        onRetry={() => {}}
        primaryHref="/"
        primaryLabel="Go to the home page"
        status={403}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "This account has not been invited yet" }),
    ).toBeDefined();
    expect(
      screen.getByText(
        "Flump is in a private test. If you were expecting an invitation, check you signed in with the address it was sent to. If you were sent an invite link, open it again while signed in.",
      ),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Go to the home page" })).toBeNull();
    expect(screen.queryByText("Error 403")).toBeNull();
  });

  it("never renders an exclamation mark", () => {
    const kinds = [
      "unauthorised",
      "forbidden",
      "not-invited",
      "not-found",
      "client",
      "server",
      "unavailable",
      "bad-response",
      "unknown",
    ] as const;
    for (const kind of kinds) {
      const { container, unmount } = render(
        <RouteErrorState kind={kind} onRetry={() => {}} primaryHref="/app" primaryLabel="Back" />,
      );
      expect(container.textContent).not.toContain("!");
      unmount();
    }
  });

  it("offers a 'Report this problem' mailto link on error and invite-only states", () => {
    const { unmount } = render(
      <RouteErrorState kind="unavailable" onRetry={() => {}} routeKey="/app/debt" />,
    );
    const link = screen.getByRole("link", { name: "Report this problem by email" });
    const href = link.getAttribute("href") ?? "";
    expect(href.startsWith("mailto:")).toBe(true);
    expect(decodeURIComponent(href)).toContain("[/app/debt]");
    unmount();

    render(<RouteErrorState kind="not-invited" />);
    expect(screen.getByRole("link", { name: "Contact us by email" })).toBeDefined();
  });

  it("does not offer the report link on the signed-out state", () => {
    render(<RouteErrorState kind="unauthorised" />);
    expect(screen.queryByRole("link", { name: "Report this problem by email" })).toBeNull();
  });

  it("shows the report link for the unknown kind but not for not-found", () => {
    const { unmount } = render(<RouteErrorState kind="unknown" />);
    expect(screen.getByRole("link", { name: "Report this problem by email" })).toBeDefined();
    unmount();

    render(<RouteErrorState kind="not-found" />);
    expect(screen.queryByRole("link", { name: "Report this problem by email" })).toBeNull();
  });

  it("gives a connection failure its own copy and a retry", () => {
    render(<RouteErrorState kind="unavailable" onRetry={() => {}} />);
    expect(screen.getByRole("heading", { name: "We could not reach Flump" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });

  it("not-found has no retry, links home and uses the still not-found-app document picture", () => {
    const { container } = render(
      <RouteErrorState
        kind="not-found"
        onRetry={() => {}}
        primaryHref="/"
        primaryLabel="Go to the home page"
      />,
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe(
      "/",
    );
    const svg = container.querySelector('svg[data-variant="document"]');
    expect(svg?.getAttribute("data-scene")).toBe("not-found-app");
    expect(svg?.hasAttribute("data-scene-settle")).toBe(false);
    const drawnText = [...(svg?.querySelectorAll("text") ?? [])].map((t) => t.textContent);
    expect(drawnText).toEqual(["Where next?", "Home", "Accounts"]);
  });

  it("renders a single still orb and the figure-free not-found-app picture without motion on every error kind", () => {
    const kinds = [
      "unauthorised",
      "forbidden",
      "not-invited",
      "not-found",
      "rate-limited",
      "client",
      "server",
      "unavailable",
      "bad-response",
      "unknown",
    ] as const;
    for (const kind of kinds) {
      const { container, unmount } = render(<RouteErrorState kind={kind} />);
      const svg = container.querySelector('svg[data-variant="document"]');
      expect(svg, kind).not.toBeNull();
      expect(svg?.getAttribute("data-scene"), kind).toBe("not-found-app");
      expect(svg?.hasAttribute("data-scene-settle"), kind).toBe(false);
      const drawnText = [...(svg?.querySelectorAll("text") ?? [])].map((t) => t.textContent);
      expect(drawnText, kind).toEqual(["Where next?", "Home", "Accounts"]);
      expect(drawnText, kind).not.toContain("Example");
      const orbs = container.querySelectorAll('[data-orb-emphasis="still"]');
      expect(orbs, kind).toHaveLength(1);
      expect(orbs[0]?.getAttribute("data-orb-tone")).toBe("sky");
      expect(orbs[0]?.getAttribute("aria-hidden")).toBe("true");
      expect(orbs[0]?.querySelector("a, button, input, [tabindex]")).toBeNull();
      unmount();
    }
  });

  it("hides the illustration from assistive technology", async () => {
    const { container } = render(<RouteErrorState kind="server" />);
    await waitFor(() => expect(container.querySelector("svg")).not.toBeNull());
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps the words and the actions when the picture cannot be fetched", async () => {
    vi.resetModules();
    vi.doMock("@repo/ui/primitives/DocumentIllustration/DocumentIllustration", () => ({
      get DocumentIllustration(): never {
        throw new TypeError("Failed to fetch dynamically imported module");
      },
    }));
    const { RouteErrorState: Offline } = await import("./RouteErrorState");
    const { container } = render(<Offline kind="unavailable" onRetry={vi.fn()} />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(screen.getByRole("heading", { name: "We could not reach Flump" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
    expect(container.querySelector("svg")).toBeNull();
    vi.doUnmock("@repo/ui/primitives/DocumentIllustration/DocumentIllustration");
  });

  it("shows the status code subtly only when given", () => {
    const { unmount } = render(<RouteErrorState kind="server" status={503} />);
    expect(screen.getByText("Error 503")).toBeDefined();
    unmount();
    render(<RouteErrorState kind="server" />);
    expect(screen.queryByText(/^Error \d+/)).toBeNull();
  });

  it("moves focus to the heading after an in-app navigation", () => {
    window.history.replaceState({ idx: 1 }, "");
    render(<RouteErrorState kind="server" />);
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "We could not load this page" }),
    );
    window.history.replaceState(null, "");
  });

  it("leaves focus alone on a fresh page load so the skip link stays the first Tab stop", () => {
    window.history.replaceState({ idx: 0 }, "");
    render(<RouteErrorState kind="server" />);
    expect(document.activeElement).toBe(document.body);
    window.history.replaceState(null, "");
  });

  it("renders an h1 when asked and an h2 by default", () => {
    const { unmount } = render(<RouteErrorState kind="server" headingLevel="h1" />);
    expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    unmount();
    render(<RouteErrorState kind="server" />);
    expect(screen.getByRole("heading", { level: 2 })).toBeDefined();
  });
});

describe("RouteErrorState for a UK-only page", () => {
  it("says the page is for the UK, not that it is coming soon", () => {
    render(<RouteErrorState comingSoonArea="Self Assessment" kind="not-found" ukOnly />);
    expect(screen.getByRole("heading", { name: "This page is only for the UK" })).toBeDefined();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
  });
});
