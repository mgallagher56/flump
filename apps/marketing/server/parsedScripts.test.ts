// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { parsedInlineScripts } from "./parsedScripts";

describe("parsedInlineScripts", () => {
  it("returns each inline script's raw text in order and skips scripts with a src", () => {
    const html = `<html><head><script>a("&amp;<b>")</script><script src="/x.js"></script></head><body><script type="module">b()</script></body></html>`;
    expect(parsedInlineScripts(html)).toEqual(['a("&amp;<b>")', "b()"]);
  });

  it("finds a script inside a template and one whose attributes only contain src", () => {
    const html = `<template><script>t()</script></template><script data-src="x">d()</script>`;
    expect(parsedInlineScripts(html)).toEqual(["t()", "d()"]);
  });

  it("does not read script tags inside text-only elements", () => {
    expect(parsedInlineScripts("<title><script>x()</script></title>")).toEqual([]);
  });
});
