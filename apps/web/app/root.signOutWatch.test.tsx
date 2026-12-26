import { fireEvent, render, screen } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { createRoutesStub, Link } from "react-router";
import { expect, it, vi } from "vite-plus/test";

const file = vi.hoisted(() => ({ arrive: () => {}, asks: 0 }));
vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("./utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("./features/settings/components/SignOutWatch/SignOutWatch", async () => {
  file.asks += 1;
  await new Promise<void>((resolve) => {
    file.arrive = resolve;
  });
  return { SignOutWatch: () => <p>Watching</p> };
});

import App from "./root";

const ENV = { SENTRY_DSN: "", SENTRY_ENVIRONMENT: "", SENTRY_RELEASE: "" };
const webSignIn = { isKept: false, endsInMs: 60_000 };

const First = () => <Link to="/second">Go on</Link>;
const Second = () => <p>Second page</p>;
const Nothing = () => null;

const show = (signIn?: typeof webSignIn) => {
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      loader: () => ({ locale: "en", user: mockUser, userProfile: null, ENV, webSignIn: signIn }),
      Component: App,
      HydrateFallback: Nothing,
      children: [
        { path: "first", Component: First },
        { path: "second", Component: Second },
      ],
    },
  ]);
  return render(<Stub initialEntries={["/first"]} />, { container: document });
};

it("is not asked for where no limit applies", async () => {
  const { unmount } = show();
  await screen.findByRole("link", { name: "Go on" });
  expect(file.asks).toBe(0);
  unmount();
});

it("never holds a page change while its file is on the way", async () => {
  show(webSignIn);
  fireEvent.click(await screen.findByRole("link", { name: "Go on" }));
  expect(await screen.findByText("Second page")).toBeDefined();
  expect(file.asks).toBe(1);
  expect(screen.queryByText("Watching")).toBeNull();
  file.arrive();
  expect(await screen.findByText("Watching")).toBeDefined();
});
