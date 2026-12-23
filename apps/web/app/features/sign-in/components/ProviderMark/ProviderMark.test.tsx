import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ProviderMark } from "./ProviderMark";

const fills = (provider: "google" | "microsoft" | "apple") => {
  const { container } = render(<ProviderMark provider={provider} />);
  expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  return [...container.querySelectorAll("path")].map((path) => path.getAttribute("fill"));
};

describe("ProviderMark", () => {
  it("keeps a company's own colours, and draws Apple's in the colour of the words", () => {
    expect(new Set(fills("google")).size).toBe(4);
    expect(new Set(fills("microsoft")).size).toBe(4);
    expect(fills("apple")).toEqual(["currentColor"]);
  });
});
