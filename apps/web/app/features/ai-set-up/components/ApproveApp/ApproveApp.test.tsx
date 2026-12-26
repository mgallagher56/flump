import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import type { SignInAgainButtonProps } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { recentLoginRequired } from "~/testUtils/recentLoginRequired";
import { ApproveApp } from "./ApproveApp";
import type { ApproveAppProps } from "./ApproveApp";

const { approve, disconnect } = vi.hoisted(() => ({
  approve: vi.fn<(id: string) => Promise<void>>(),
  disconnect: vi.fn<(id: string) => Promise<void>>(),
}));
vi.mock("~/features/ai-connections/useMcpConnections", () => ({
  useMcpConnections: () => ({ approve, disconnect }),
}));

vi.mock("~/features/settings/components/SignInAgainButton/SignInAgainButton", () => ({
  SignInAgainButton: (props: SignInAgainButtonProps) => (
    <button
      type="button"
      onClick={props.onCleared}
    >{`Sign in again to ${props.returnPath}`}</button>
  ),
}));

const COPY = AI_SET_UP.approve;
const onAnswered = vi.fn();
const onSignInAgain = vi.fn();
const inDialog = () => within(screen.getByRole("dialog"));

const Asking = (props: Partial<ApproveAppProps>) => {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <ApproveApp
      app={{ id: "a1", clientName: "Claude", createdAt: "2026-07-24T23:30:00.000Z" }}
      dataSets={["accounts", "budget"]}
      isConnectedToo={false}
      isOneOfSeveral={false}
      isOpen={isOpen}
      onAnswered={onAnswered}
      onOpenChange={setIsOpen}
      onSignInAgain={onSignInAgain}
      sharesDetails={false}
      {...props}
    />
  );
};

beforeEach(() => vi.clearAllMocks());

it("says what the app can read, and closing it approves nothing", () => {
  render(<Asking />);
  expect(inDialog().getByText(COPY.read).parentElement?.textContent).toMatch(/Accounts.*Budget/);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(approve).not.toHaveBeenCalled();
  expect(disconnect).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: COPY.look }));
  expect(screen.getByRole("dialog")).toBeDefined();
});

it("says which sign-in it is by its London day, and no more than is true of it", () => {
  render(<Asking />);
  expect(inDialog().getByText("Signed in on 25 Jul 2026.")).toBeDefined();
  expect(inDialog().queryByText(CONNECTED_APPS.approveDetails)).toBeNull();
  expect(inDialog().queryByText(COPY.disconnectsAll("Claude"))).toBeNull();
});

it("says when names show, more sign-ins wait, and Not me would end an approved one", () => {
  render(<Asking isConnectedToo isOneOfSeveral sharesDetails />);
  expect(inDialog().getByText(CONNECTED_APPS.approveDetails)).toBeDefined();
  expect(inDialog().getByText(`Signed in on 25 Jul 2026. ${COPY.several}`)).toBeDefined();
  expect(inDialog().getByText(COPY.disconnectsAll("Claude"))).toBeDefined();
});

it("stays open with the reason when an answer fails", async () => {
  render(<Asking />);
  approve.mockRejectedValueOnce(new Error(COPY.failed)).mockResolvedValue(undefined);
  fireEvent.click(inDialog().getByRole("button", { name: COPY.approve }));
  expect(await inDialog().findByText(COPY.failed)).toBeDefined();
  expect(onAnswered).not.toHaveBeenCalled();
  fireEvent.click(await inDialog().findByRole("button", { name: COPY.approve }));
  await vi.waitFor(() => expect(onAnswered).toHaveBeenCalledOnce());
  expect(approve).toHaveBeenLastCalledWith("a1");
});

it("offers signing in again, back to set-up, when the last sign-in is too old", async () => {
  render(<Asking />);
  approve.mockRejectedValueOnce(recentLoginRequired());
  fireEvent.click(inDialog().getByRole("button", { name: COPY.approve }));
  expect(await inDialog().findByText(RECENT_LOGIN)).toBeDefined();
  fireEvent.click(inDialog().getByRole("button", { name: "Sign in again to /app/start/ai" }));
  expect(onSignInAgain).toHaveBeenCalledOnce();
  expect(onAnswered).not.toHaveBeenCalled();
});
