import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BillingActionData } from "./billing";
import { useBillingSession } from "./useBillingSession";

// The global test setup stubs useFetcher; the billing call needs a real one.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const go = vi.fn();

/** Shows the hook's state, with a button for each kind of call. */
function Probe() {
  const billing = useBillingSession(go);
  return (
    <div>
      <button type="button" onClick={() => billing.start("checkout", "annual")}>
        Checkout
      </button>
      <button type="button" onClick={() => billing.start("portal")}>
        Portal
      </button>
      <p data-testid="pending" id="pending">
        {String(billing.pending)}
      </p>
      <p data-testid="outcome" id="outcome">
        {billing.outcome ?? "none"}
      </p>
    </div>
  );
}

function setup(answer: BillingActionData) {
  go.mockReset();
  const received: Array<Record<string, FormDataEntryValue>> = [];
  const Stub = createRoutesStub([
    { path: "/", Component: Probe },
    {
      path: "/app/plus",
      children: [
        {
          index: true,
          action: async ({ request }) => {
            received.push(Object.fromEntries(await request.formData()));
            return answer;
          },
        },
      ],
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
  return { go, received };
}

describe("useBillingSession", () => {
  it("posts the checkout plan to the Plus page's action and goes to the address", async () => {
    const url = "https://checkout.stripe.com/c/pay/cs_1";
    const { go, received } = setup({ ok: true, intent: "checkout", url });
    expect(screen.getByTestId("pending").textContent).toBe("false");
    fireEvent.click(await screen.findByRole("button", { name: "Checkout" }));
    await waitFor(() => expect(go).toHaveBeenCalledWith(url));
    expect(go).toHaveBeenCalledTimes(1);
    expect(received).toEqual([{ intent: "checkout", plan: "annual" }]);
    // Still busy while the browser leaves for Stripe.
    expect(screen.getByTestId("pending").textContent).toBe("true");
    expect(screen.getByTestId("outcome").textContent).toBe("none");
  });

  it("posts the portal intent with no plan", async () => {
    const url = "https://billing.stripe.com/p/session/1";
    const { go, received } = setup({ ok: true, intent: "portal", url });
    fireEvent.click(await screen.findByRole("button", { name: "Portal" }));
    await waitFor(() => expect(go).toHaveBeenCalledWith(url));
    expect(received).toEqual([{ intent: "portal" }]);
  });

  it("goes nowhere and gives the outcome when there is no address", async () => {
    const { go } = setup({ ok: false, intent: "checkout", outcome: "already_plus" });
    fireEvent.click(await screen.findByRole("button", { name: "Checkout" }));
    await waitFor(() => expect(screen.getByTestId("outcome").textContent).toBe("already_plus"));
    expect(screen.getByTestId("pending").textContent).toBe("false");
    expect(go).not.toHaveBeenCalled();
  });
});
