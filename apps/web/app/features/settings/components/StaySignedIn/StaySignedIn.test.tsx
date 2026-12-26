import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub, data } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { StaySignedIn } from "./StaySignedIn";

vi.unmock("react-router");
const clearUserStorage = vi.hoisted(() => vi.fn());
vi.mock("~/utils/userStorage", () => ({ clearUserStorage }));

afterEach(() => vi.clearAllMocks());

function show({ isKept, isRefused = false }: { isKept?: boolean; isRefused?: boolean }) {
  const saved = { isKept };
  const sent = vi.fn();
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      Component: StaySignedIn,
      loader: () => ({
        webSignIn: saved.isKept === undefined ? undefined : { isKept: saved.isKept, endsInMs: 1 },
      }),
    },
    {
      path: "/web-session",
      action: async ({ request }) => {
        const fields = Object.fromEntries(await request.formData());
        sent(fields);
        if (isRefused) {
          return data({ isFailed: true }, 503);
        }
        saved.isKept = fields.isKept === "true";
        return { isKept: saved.isKept };
      },
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
  return sent;
}

const keep = () =>
  screen.findByRole<HTMLInputElement>("switch", { name: /Keep me signed in on this browser/ });

describe("Keep me signed in on this browser", () => {
  it("is off to begin with, saying when the person is signed out, and turns on and off", async () => {
    const sent = show({ isKept: false });
    expect((await keep()).checked).toBe(false);
    expect(screen.getByText(/signs you out after 15 minutes without use/)).toBeDefined();
    await userEvent.click(await keep());
    expect(sent).toHaveBeenLastCalledWith({ intent: "keep", isKept: "true" });
    expect(await screen.findByText(/does not sign you out when you close it/)).toBeDefined();
    expect((await keep()).checked).toBe(true);
    await userEvent.click(await keep());
    expect(sent).toHaveBeenLastCalledWith({ intent: "keep", isKept: "false" });
    expect((await keep()).checked).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("goes back, and says so, when the choice was not saved", async () => {
    show({ isKept: false, isRefused: true });
    await userEvent.click(await keep());
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not save your choice/);
    expect((await keep()).checked).toBe(false);
  });

  it("is not offered where no limit applies", async () => {
    show({});
    await screen.findByRole("button", { name: "Sign out everywhere" });
    expect(screen.queryByRole("switch")).toBeNull();
  });
});

const press = async () =>
  userEvent.click(await screen.findByRole("button", { name: "Sign out everywhere" }));

describe("Sign out everywhere", () => {
  it("asks for it, and takes what this browser holds of the person away", async () => {
    const sent = show({ isKept: false });
    await press();
    expect(sent).toHaveBeenCalledWith({ intent: "everywhere" });
    expect(clearUserStorage).toHaveBeenCalledTimes(1);
  });

  it("says so when it could not", async () => {
    show({ isKept: false, isRefused: true });
    await press();
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not sign you out/);
  });
});
