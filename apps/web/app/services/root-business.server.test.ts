// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ACME } from "~/features/business/business.fixtures";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import {
  forgetRootBusiness,
  forgetRootBusinesses,
  loadBusinessName,
  loadFrameBusinessName,
  ROOT_BUSINESS_TTL_MS,
} from "./root-business.server";

const answer = (body: object, status = 200) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );

describe("loadBusinessName", () => {
  beforeEach(forgetRootBusinesses);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reuses one person's name for a while, and never gives it to another", async () => {
    const fetchSpy = answer(ACME);
    let clock = 1000;
    const read = (token: string) => loadBusinessName(token, undefined, () => clock);
    expect(await read("token-a")).toBe("Acme Ltd");
    answer({ business: null, costs: [], payments: [] });
    expect(await read("token-a")).toBe("Acme Ltd");
    expect(await read("token-b")).toBeNull();
    clock += ROOT_BUSINESS_TTL_MS;
    expect(await read("token-a")).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("reads again once the name was saved, and when the last read failed", async () => {
    answer({}, 503);
    expect(await loadBusinessName("token-a")).toBeUndefined();
    answer(ACME);
    expect(await loadBusinessName("token-a")).toBe("Acme Ltd");
    answer({ ...ACME, business: { ...ACME.business, name: "Beta Ltd" } });
    forgetRootBusiness("token-a");
    expect(await loadBusinessName("token-a")).toBe("Beta Ltd");
  });
});

describe("loadFrameBusinessName", () => {
  beforeEach(forgetRootBusinesses);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const profile = { ...DEFAULT_PROFILE, country: "GB", enabledPages: ["business" as const] };
  const person = { profile, features: ["business" as const], pathname: "/app/pension" };

  it("is null with no business set up, and its name once there is one", async () => {
    answer({ business: null, costs: [], payments: [] });
    expect(await loadFrameBusinessName("token-a", person)).toBeNull();
    answer(ACME);
    expect(await loadFrameBusinessName("token-b", person)).toBe("Acme Ltd");
  });

  it("asks for nothing signed out, or with Business not on", async () => {
    const fetchSpy = answer(ACME);
    expect(await loadFrameBusinessName(null, person)).toBeNull();
    expect(await loadFrameBusinessName("token-a", { ...person, features: [] })).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
