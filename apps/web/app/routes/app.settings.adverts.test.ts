// @vitest-environment node
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const backendFetch = vi.fn<(endpoint: string, options?: { method?: string }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  backendFetchAll: async () => [],
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1", email: "a@b.test" }, accessToken: "tok" }),
}));

import { SIGN_UP_ADVERT_INTENT } from "~/features/settings/signUpAdvert";
import { BackendError } from "~/services/backend-error";
import { forgetRootFeatures } from "~/services/root-features.server";
import { action, loader } from "./app.settings";

/** The backend answers the person's profile and these, and 404 to everything else. */
const backend = (...answers: Array<[path: string, answer: object]>) => {
  const all = new Map<string, object>([["/user-profile", { id: "u1", email: null }], ...answers]);
  backendFetch.mockImplementation(async (endpoint) => {
    const answer = all.get(endpoint);
    if (!answer) {
      throw new BackendError("not-found", endpoint, 404);
    }
    return answer;
  });
};

const args = (init?: RequestInit) => {
  const request = new Request("https://app.example/app/settings", init);
  const url = new URL(request.url);
  return { request, url, pattern: "/", params: {}, context: new RouterContextProvider() };
};
const load = async () => (await loader(args())).data;
const REPORT = [{ advert: "meta-budget-jan", accounts: 3, setUps: 2, paying: 1 }];

describe("settings and adverts", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    forgetRootFeatures();
  });

  it("reads the person's own advert, and the counts for an admin only", async () => {
    backend(
      ["/advert", { advert: "meta-budget-jan" }],
      ["/beta/admin/adverts", { adverts: REPORT }],
    );
    const own = await load();
    expect([own.signUpAdvert, own.advertReport]).toEqual(["meta-budget-jan", undefined]);
    expect(backendFetch.mock.calls.map(([path]) => path)).not.toContain("/beta/admin/adverts");

    backend(["/beta/admin", { admin: true }], ["/beta/admin/adverts", { adverts: REPORT }]);
    const admin = await load();
    expect([admin.signUpAdvert, admin.advertReport]).toEqual([null, REPORT]);
  });

  it("still loads when the counts cannot be read", async () => {
    backend(["/beta/admin", { admin: true }]);
    expect((await load()).advertReport).toBeNull();
  });

  it.each([
    [true, "/advert"],
    [false, "/elsewhere"],
  ])("removes the name (%s)", async (ok, answered) => {
    backend([answered, { advert: null }]);
    const body = new URLSearchParams({ intent: SIGN_UP_ADVERT_INTENT });
    const answer = await action(args({ method: "POST", body }));
    expect(answer).toMatchObject({ data: { intent: SIGN_UP_ADVERT_INTENT, ok } });
    expect(backendFetch).toHaveBeenCalledWith(
      "/advert",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
