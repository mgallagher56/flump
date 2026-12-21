import { displayCurrency, setDisplayCurrency } from "@flump/format";
import { withDisplayCurrency } from "@flump/format/server";
import { render, screen } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the root needs the real router.
vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("./utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("./services/beta-mode.server", () => ({ isInviteOnly: vi.fn() }));

import { jsonResponse, profileFixture } from "~/test/fixtures/contractResponses";
import { useFormatCurrency } from "./hooks/useFormatCurrency";
import App from "./root";
import { loadRootProfile } from "./services/root-profile.server";

const ENV = { SENTRY_DSN: "", SENTRY_ENVIRONMENT: "", SENTRY_RELEASE: "" };
const NullFallback = () => null;

function BalancePage() {
  const { formatCurrency } = useFormatCurrency();
  return <p id="balance">{formatCurrency(1234)}</p>;
}

const renderAs = (currency: string) => {
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      loader: () => ({
        locale: "en",
        user: mockUser,
        userProfile: { ...profileFixture, currency },
        ENV,
      }),
      Component: App,
      HydrateFallback: NullFallback,
      children: [{ index: true, Component: BalancePage }],
    },
  ]);
  return render(<Stub initialEntries={["/"]} />, { container: document });
};

describe("the page's currency", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    setDisplayCurrency(null);
  });

  it.each([
    ["EUR", "€1,234"],
    ["GBP", "£1,234"],
  ])("a person in %s reads %s", async (currency, shown) => {
    // In a request of its own, as the root middleware runs it.
    await withDisplayCurrency(null, async () => {
      renderAs(currency);
      expect((await screen.findByTestId("balance")).textContent).toBe(shown);
    });
  });

  it("a request takes the currency of the profile it reads, and no other request does", async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse({ ...profileFixture, currency: "EUR" }));
    await withDisplayCurrency(null, async () => {
      await loadRootProfile({}, "t");
      expect(displayCurrency()).toBe("EUR");
    });
    expect(displayCurrency()).toBe("GBP");
  });
});
