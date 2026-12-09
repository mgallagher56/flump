import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { RouteErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
import { ErrorBoundary, loader } from "./$feature._index";

const argsFor = (feature: string): LoaderFunctionArgs => {
  const request = new Request(`http://localhost/${feature}`);
  return {
    request,
    url: new URL(request.url),
    pattern: "/:feature",
    params: { feature },
    context: new RouterContextProvider(),
  };
};

describe("$feature._index redirect route", () => {
  it("redirects legacy root paths to /app paths", async () => {
    const routes = [
      { feature: "accounts", expected: "/app/accounts" },
      { feature: "budget", expected: "/app/budget" },
      { feature: "debt", expected: "/app/debt" },
      { feature: "forecast", expected: "/app/savings#forecast" },
      { feature: "mortgage", expected: "/app/mortgage" },
      { feature: "onboarding", expected: "/app/onboarding" },
      { feature: "pension", expected: "/app/pension" },
      { feature: "profile", expected: "/app/profile" },
      { feature: "settings", expected: "/app/settings" },
      { feature: "tax", expected: "/app/self-assessment" },
    ];

    for (const { feature, expected } of routes) {
      const response = await loader(argsFor(feature));
      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe(expected);
    }
  });

  it("redirects legacy paths case-insensitively", async () => {
    const response = await loader(argsFor("Debt"));
    expect(response.headers.get("Location")).toBe("/app/debt");
  });

  it("throws a 404 for an unknown top-level URL instead of redirecting to login", async () => {
    const thrown: unknown = await loader(argsFor("unknown-xyz")).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(Response);
    if (!(thrown instanceof Response)) {
      throw new Error("expected a thrown Response");
    }
    expect(thrown.status).toBe(404);
  });

  it("renders its 404 inside the root layout (with the header), not the root boundary", () => {
    expect(ErrorBoundary).toBe(RouteErrorBoundary);
  });
});
