import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createContext, useContext } from "react";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { SignOutWarning } from "./SignOutWarning";
import type { SignOutWarningProps } from "./SignOutWarning";

vi.unmock("react-router");

const Shown = createContext<SignOutWarningProps>({ kind: "unused", onStay: () => undefined });
const Warning = () => <SignOutWarning {...useContext(Shown)} />;
const SignedOut = () => <p>Signed out</p>;

function show(kind: "unused" | "longest") {
  const onStay = vi.fn();
  const signedOut = vi.fn();
  const Stub = createRoutesStub([
    { path: "/", Component: Warning },
    {
      path: "/logout",
      Component: SignedOut,
      action: () => {
        signedOut();
        return null;
      },
    },
  ]);
  render(
    <Shown.Provider value={{ kind, onStay }}>
      <Stub initialEntries={["/"]} />
    </Shown.Provider>,
  );
  return { onStay, signedOut };
}

describe("SignOutWarning", () => {
  it("asks whether anybody is there, ready for one key to stay", async () => {
    const { onStay } = show("unused");
    await screen.findByRole("dialog", { name: "Are you still there?" });
    const stay = screen.getByRole("button", { name: "Stay signed in" });
    await vi.waitFor(() => expect(document.activeElement).toBe(stay));
    await userEvent.keyboard("{Enter}");
    expect(onStay).toHaveBeenCalledTimes(1);
  });

  it("takes closing it for an answer too", async () => {
    const { onStay } = show("unused");
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    expect(onStay).toHaveBeenCalledTimes(1);
  });

  it("signs out at once for somebody who is done", async () => {
    const { onStay, signedOut } = show("unused");
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await vi.waitFor(() => expect(signedOut).toHaveBeenCalledTimes(1));
    expect(onStay).not.toHaveBeenCalled();
  });

  it("offers no longer stay at the end of the 12 hours", async () => {
    show("longest");
    await screen.findByRole("dialog", { name: "You will be signed out in a minute" });
    expect(screen.queryByRole("button", { name: "Stay signed in" })).toBeNull();
  });
});
