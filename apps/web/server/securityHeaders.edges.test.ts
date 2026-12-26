// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { wantsNonDocumentCsp } from "../app/security/headers.server";

describe("wantsNonDocumentCsp content type matching", () => {
  it("ignores case and spaces in the media type", () => {
    expect(wantsNonDocumentCsp("Application/JSON; charset=utf-8")).toBe(true);
    expect(wantsNonDocumentCsp(" text/plain ")).toBe(true);
  });
});
