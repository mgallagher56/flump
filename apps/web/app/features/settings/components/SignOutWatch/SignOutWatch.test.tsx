import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { SignOutWatch } from "./SignOutWatch";

const MINUTE = 60_000;

const show = (isKept: boolean) =>
  render(
    <RouterProvider
      router={createMemoryRouter([
        { path: "/", element: <SignOutWatch signIn={{ isKept, endsInMs: 600 * MINUTE }} /> },
      ])}
    />,
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async () => Response.json({ to: null }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const wait = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.dynamicImportSettled();
  });
};

it("asks after 14 minutes without use, and Stay signed in puts the question away", async () => {
  show(false);
  await wait(14 * MINUTE - 1);
  expect(screen.queryByText("Are you still there?")).toBeNull();
  await wait(1);
  await wait(0);
  expect(screen.queryByText("Are you still there?")).not.toBeNull();
  await act(async () => screen.getByRole("button", { name: "Stay signed in" }).click());
  expect(screen.queryByText("Are you still there?")).toBeNull();
});

it("never asks in a browser that is kept signed in", async () => {
  show(true);
  await wait(16 * MINUTE);
  expect(screen.queryByText("Are you still there?")).toBeNull();
});
