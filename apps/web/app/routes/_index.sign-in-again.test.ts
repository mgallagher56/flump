// @vitest-environment node
// happy-dom drops the Cookie header on Request, so use the native Node fetch classes.
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const { loadWorkspacePicture } = vi.hoisted(() => ({ loadWorkspacePicture: vi.fn() }));
vi.mock("~/services/backend-client.server", () => ({ loadWorkspacePicture }));
vi.mock("~/features/dashboard/components/HomeDashboard/HomeDashboard", () => ({
  HomeDashboard: () => null,
}));

import { loader } from "./_index";

/** The signed-out home page, as WorkOS sends the browser to it after ending the session. */
const comeBack = async (cookie: string): Promise<Response> => {
  const request = new Request("https://app.example.test/", { headers: { Cookie: cookie } });
  const answer = await loader({
    request,
    url: new URL(request.url),
    params: {},
    pattern: "/",
    context: new RouterContextProvider(),
  });
  if (!(answer instanceof Response)) {
    throw new Error("expected a redirect");
  }
  return answer;
};

describe("back from WorkOS half way through Sign in again", () => {
  beforeEach(() => {
    loadWorkspacePicture.mockResolvedValue({ user: null, picture: null });
  });

  it("goes on to sign in, with the page they were on, and forgets it", async () => {
    const answer = await comeBack("a=1; flump_sign_in_again=%2Fapp%2Fsettings%3Ftab%3Ddata");
    expect(answer.headers.get("Location")).toBe("/login?returnTo=%2Fapp%2Fsettings%3Ftab%3Ddata");
    expect(answer.headers.getSetCookie()).toEqual([
      "flump_sign_in_again=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
    ]);
  });

  it("leaves someone who is signed in alone", async () => {
    loadWorkspacePicture.mockResolvedValue({ user: { id: "u1" }, picture: null });
    const answer = await comeBack("flump_sign_in_again=%2Fterms-acceptance");
    expect(answer.headers.get("Location")).toBe("https://flump.io");
  });

  it.each(["https%3A%2F%2Fevil.example%2F", "%2Fapp%2Fbudget", "%", ""])(
    "goes to the marketing site for a page not on the list (%s)",
    async (value) => {
      const answer = await comeBack(`flump_sign_in_again=${value}`);
      expect(answer.headers.get("Location")).toBe("https://flump.io");
    },
  );
});
