import { SIGNED_OUT_BECAUSE } from "@flump/copy/signOut";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { createRoutesStub } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SignInCard } from "./SignInCard";
import type { SignInCardProps } from "./SignInCard";

// The shared setup swaps the router's Form for its children; these tests send the real one.
vi.unmock("react-router");

const CardProps = createContext<SignInCardProps>({
  busy: null,
  email: null,
  marketingOrigin: "https://flump.test",
  isSentAgain: false,
  returnTo: "/app/budget",
  sentAt: null,
  siteKey: "",
});

const Page = () => <SignInCard {...useContext(CardProps)} />;

const Shown = ({ props, children }: { props: Partial<SignInCardProps>; children: ReactNode }) => (
  <CardProps.Provider value={{ ...useContext(CardProps), ...props }}>{children}</CardProps.Provider>
);

function show(props: Partial<SignInCardProps> = {}) {
  const sent = vi.fn();
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: Page,
      action: async ({ request }) => {
        sent(Object.fromEntries(await request.formData()));
        return null;
      },
    },
  ]);
  render(
    <Shown props={props}>
      <Stub initialEntries={["/"]} />
    </Shown>,
  );
  return sent;
}

/** For `rerender`: the page as it is after a reply changes what it is given. */
const Still = createRoutesStub([{ path: "/", Component: Page }]);
const again = (props: Partial<SignInCardProps>) => (
  <Shown props={props}>
    <Still initialEntries={["/"]} />
  </Shown>
);

const COMMON = { returnTo: "/app/budget", humanCheck: "" };
const hrefOf = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

/** The words the field's `aria-describedby` points at. */
const describedBy = (label: RegExp) =>
  (screen.getByLabelText(label).getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.querySelector(`#${id || "none"}`)?.textContent ?? "")
    .join(" ");

describe("SignInCard", () => {
  it("says why Flump signed the person out, until a problem needs the space", () => {
    const notice = SIGNED_OUT_BECAUSE.unused;
    show({ notice });
    expect(screen.getByText(notice)).toBeDefined();
    cleanup();
    show({ notice, reply: { problem: "unavailable" } });
    expect(screen.queryByText(notice)).toBeNull();
  });

  it("asks for a code for the address typed, keeping the page to come back to", async () => {
    const sent = show();
    await userEvent.type(screen.getByLabelText(/Email address/), "me@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(sent).toHaveBeenCalledWith({ ...COMMON, intent: "send", email: "me@example.com" }),
    );
  });

  it("sends the code typed, with the cursor already in its box", async () => {
    const sent = show({ email: "me@example.com" });
    expect(document.activeElement).toBe(screen.getByLabelText(/6-digit code/));
    await userEvent.keyboard("123 456{Enter}");
    await waitFor(() =>
      expect(sent).toHaveBeenCalledWith(
        expect.objectContaining({ intent: "check", code: "123 456" }),
      ),
    );
  });

  it("says a new code is on its way, and where the first went", () => {
    show({ email: "me@example.com", sentAt: 2, isSentAgain: true });
    expect(screen.getByRole("status").textContent).toMatch(/newest email/);
    expect(describedBy(/6-digit code/)).toMatch(/If me@example.com can sign in/);
  });

  it("takes an error away while the next try is under way, so it is read out again", () => {
    show({ busy: "check", email: "me@example.com", reply: { problem: "code_refused" } });
    expect(screen.queryByText(/That code did not work/)).toBeNull();
  });

  it("puts the cursor back in the address after 'Use a different email', not on arrival", () => {
    const { rerender } = render(again({ email: null }));
    expect(document.activeElement).toBe(document.body);
    rerender(again({ email: "me@example.com" }));
    rerender(again({ email: null }));
    expect(document.activeElement).toBe(screen.getByLabelText(/Email address/));
  });

  it("sends a new code to the same address, or starts again", async () => {
    const sent = show({ email: "me@example.com" });
    await userEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    await waitFor(() =>
      expect(sent).toHaveBeenLastCalledWith({ ...COMMON, intent: "send", email: "me@example.com" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    await waitFor(() =>
      expect(sent).toHaveBeenLastCalledWith({ intent: "restart", returnTo: "/app/budget" }),
    );
  });

  it.each(["google", "microsoft", "apple"])("offers %s, coming back to the same place", (name) => {
    show();
    const label = `Continue with ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
    expect(hrefOf(label)).toBe(`/sign-in?with=${name}&returnTo=%2Fapp%2Fbudget`);
  });

  it("links to WorkOS's page for a passkey or password, and to the legal pages", () => {
    show();
    expect(hrefOf("Use a passkey or password")).toBe("/login?with=workos&returnTo=%2Fapp%2Fbudget");
    expect(hrefOf("Terms of use")).toMatch(/^https:\/\/flump\.test\/terms/);
    expect(hrefOf("Privacy notice")).toMatch(/^https:\/\/flump\.test\/privacy/);
  });

  it("ties a wrong code to its box", () => {
    show({ email: "me@example.com", reply: { problem: "code_refused" } });
    expect(describedBy(/6-digit code/)).toMatch(/That code did not work/);
  });

  it("says anything else above the form, not on the box", () => {
    show({ reply: { problem: "too_many" } });
    expect(screen.queryByText(/Too many tries/)).not.toBeNull();
    expect(describedBy(/Email address/)).not.toMatch(/Too many/);
  });

  it("says a code makes an account for someone new", () => {
    show();
    expect(screen.getByText(/creates your account/)).toBeDefined();
  });

  describe("while the human check, which most people never see, has no answer", () => {
    const turnstile = {
      render: vi.fn((_box: unknown, _options: Record<string, (token: string) => void>) => "id"),
      remove: vi.fn(),
    };
    beforeEach(() => vi.stubGlobal("turnstile", turnstile));
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.clearAllMocks();
    });

    const pressEarly = async () => {
      const sent = show({ siteKey: "public" });
      await userEvent.type(screen.getByLabelText(/Email address/), "me@example.com");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await screen.findByRole("button", { name: "Continue", busy: true });
      expect(sent).not.toHaveBeenCalled();
      return { sent, options: turnstile.render.mock.calls[0]?.[1] };
    };

    it("waits, then sends by itself with the answer", async () => {
      const { sent, options } = await pressEarly();
      act(() => options?.callback?.("human"));
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
      expect(sent).toHaveBeenCalledWith(expect.objectContaining({ humanCheck: "human" }));
    });

    it("asks for a new answer after every code sent, not only after a fault", async () => {
      const { rerender } = render(again({ email: "me@example.com", siteKey: "public", sentAt: 1 }));
      await waitFor(() => expect(turnstile.render).toHaveBeenCalledTimes(1));
      rerender(again({ email: "me@example.com", siteKey: "public", sentAt: 2 }));
      await waitFor(() => expect(turnstile.render).toHaveBeenCalledTimes(2));
    });

    it("tells the person when the check needs them", async () => {
      const { options } = await pressEarly();
      act(() => options?.["before-interactive-callback"]?.(""));
      expect(screen.getByRole("status").textContent).toMatch(/Finish the check below/);
    });

    it("sends without one when Cloudflare fails, so the server can say what to do", async () => {
      const { sent, options } = await pressEarly();
      act(() => options?.["error-callback"]?.(""));
      await waitFor(() =>
        expect(sent).toHaveBeenCalledWith(expect.objectContaining({ humanCheck: "" })),
      );
    });
  });

  it("shows the link to look around before a code is asked for, and only when given one", () => {
    const aside = { label: "Look around with an example", href: "/example" };
    show();
    expect(screen.queryByRole("link", { name: "Look around with an example" })).toBeNull();
    cleanup();
    show({ aside });
    expect(hrefOf("Look around with an example")).toBe("/example");
    cleanup();
    show({ aside, email: "me@example.com" });
    expect(screen.queryByRole("link", { name: "Look around with an example" })).toBeNull();
  });
});
