import type { FeatureKey } from "@flump/api-contract";
import { NotFoundException } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { firstValueFrom, of } from "rxjs";
import { DataSource } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { FLUMP_ROUTES } from "../product/api-routes";
import { FLUMP_SWITCHES } from "../product/feature-flags";
import { caught } from "../testing/caught";
import { FeatureGateInterceptor } from "./feature-gate.interceptor";
import { FeatureStatesService } from "./feature-states.service";

/** A states service whose every area is `on` or off, recording what it was asked. */
class StubStates extends FeatureStatesService {
  readonly asked: Array<[FeatureKey, string]> = [];
  constructor(private readonly on: boolean) {
    super(new DataSource({ type: "postgres" }), FLUMP_SWITCHES);
  }
  override async isEnabled(key: FeatureKey, userId: string): Promise<boolean> {
    this.asked.push([key, userId]);
    return this.on;
  }
}

function gateWith(on: boolean) {
  const states = new StubStates(on);
  return { gate: new FeatureGateInterceptor(states, FLUMP_ROUTES), states };
}

interface FakeRequest {
  method?: string;
  route?: { path: string };
  user?: { id: string | number };
}

const contextFor = (req: FakeRequest, type = "http") => {
  const context = new ExecutionContextHost([req, {}, () => undefined]);
  context.setType(type);
  return context;
};

const run = (gate: FeatureGateInterceptor, req: FakeRequest, type = "http") => {
  const next = { handle: vi.fn(() => of("handled")) };
  return {
    result: () => firstValueFrom(gate.intercept(contextFor(req, type), next)),
    next,
  };
};

const budgetWrite = { method: "post", route: { path: "/budget-entries" }, user: { id: "user_a1" } };

describe("FeatureGateInterceptor", () => {
  it("lets a flagged route through while its area is on, asking for that area and caller", async () => {
    const { gate, states } = gateWith(true);
    const { result, next } = run(gate, budgetWrite);
    expect(await result()).toBe("handled");
    expect(states.asked).toEqual([["budget", "user_a1"]]);
    expect(next.handle).toHaveBeenCalledOnce();
  });

  it("answers 404 feature_disabled, without running the handler, while the area is off", async () => {
    const { gate } = gateWith(false);
    const { result, next } = run(gate, budgetWrite);
    const failure = await caught(result(), NotFoundException);
    expect(failure.getResponse()).toEqual({
      code: "feature_disabled",
      message: "This part of Flump is not available yet.",
    });
    expect(next.handle).not.toHaveBeenCalled();
  });

  it("never asks about a route with no flag (a shared read)", async () => {
    const { gate, states } = gateWith(false);
    const shared = { method: "GET", route: { path: "/budget-entries" }, user: { id: "user_a1" } };
    expect(await run(gate, shared).result()).toBe("handled");
    expect(states.asked).toEqual([]);
  });

  it("passes requests with no matched route, an unknown route and non-HTTP contexts", async () => {
    const { gate, states } = gateWith(false);
    expect(await run(gate, { method: "GET", user: { id: "user_a1" } }).result()).toBe("handled");
    const unknown = { method: "GET", route: { path: "/nope" }, user: { id: "user_a1" } };
    expect(await run(gate, unknown).result()).toBe("handled");
    expect(await run(gate, budgetWrite, "rpc").result()).toBe("handled");
    expect(states.asked).toEqual([]);
  });

  it("refuses a flagged route with no signed-in user, rather than guessing", () => {
    const { gate, states } = gateWith(true);
    for (const user of [undefined, { id: "" }, { id: 42 }]) {
      const next = { handle: vi.fn(() => of("handled")) };
      const req = { method: "POST", route: { path: "/budget-entries" }, user };
      expect(() => gate.intercept(contextFor(req), next), JSON.stringify(user)).toThrow(
        NotFoundException,
      );
      expect(next.handle).not.toHaveBeenCalled();
    }
    expect(states.asked).toEqual([]);
  });
});
