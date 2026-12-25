// @vitest-environment node
import { ownColourSheet } from "@flump/tokens/colour-sheet";
import { COLOUR_SHEET_VERSION } from "@flump/tokens/colour-sheet-version";
import { RouterContextProvider } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { loader } from "./app-colour.$colour";

const ask = (colour: string, version = COLOUR_SHEET_VERSION) =>
  loader({
    context: new RouterContextProvider(),
    params: { colour },
    pattern: "/app-colour/:colour",
    request: new Request("http://localhost/app-colour"),
    url: new URL(`http://localhost/app-colour?v=${version}`),
  });

describe("GET /app-colour/:colour", () => {
  it("answers with that colour's stylesheet, for a browser to keep", async () => {
    const response = ask("d5a0d8");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/css; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    expect(await response.text()).toBe(ownColourSheet("#d5a0d8"));
  });

  it("is not kept at the address of another release", () => {
    expect(ask("d5a0d8", "older").headers.get("Cache-Control")).toBe("no-store");
  });

  it.each(["", "sky", "D5A0D8", "d5a0d", "d5a0d8.css", 'd5a0d8"]{}body{'])(
    "refuses %j, so nothing else can reach the stylesheet",
    async (colour) => {
      const response = ask(colour);
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("Not found");
    },
  );
});
