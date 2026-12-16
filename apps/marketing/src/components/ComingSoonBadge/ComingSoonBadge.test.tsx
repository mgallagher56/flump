import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ComingSoonBadge } from "./ComingSoonBadge";

describe("ComingSoonBadge", () => {
  it("says Coming soon, with the test id it is given", () => {
    render(<ComingSoonBadge data-testid="soon" />);
    expect(screen.getByTestId("soon").textContent).toBe("Coming soon");
  });
});
