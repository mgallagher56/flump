import { describe, expect, it } from "vite-plus/test";
import { emailChangeClientAction } from "./emailChange";

const post = (intent: string, serverAction: () => Promise<never>) =>
  emailChangeClientAction({
    request: new Request("https://app.example/app/profile", {
      method: "POST",
      body: new URLSearchParams({ intent }),
    }),
    serverAction,
  });

describe("emailChangeClientAction", () => {
  it.each([
    ["start-email-change", "start"],
    ["confirm-email-change", "confirm"],
  ])("answers %s in the dialog when there is no connection", async (intent, step) => {
    const offline = new TypeError("Failed to fetch");
    expect(await post(intent, () => Promise.reject(offline))).toMatchObject({
      data: { step, ok: false, problem: "failed" },
      init: { status: 503 },
    });
  });

  it("lets a redirect or an error page through", async () => {
    const redirect = new Response(null, { status: 302 });
    await expect(post("start-email-change", () => Promise.reject(redirect))).rejects.toBe(redirect);
  });
});
