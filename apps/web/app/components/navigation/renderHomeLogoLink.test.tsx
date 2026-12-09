import { HomeLogo } from "@repo/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { renderHomeLogoLink, renderHomeLogoMarkLink } from "./renderHomeLogoLink";

describe("renderHomeLogoLink", () => {
  it("shows the Flump name beside the logo, hidden from assistive tech", () => {
    // The global test setup renders router links as their children only.
    render(<HomeLogo renderLink={renderHomeLogoLink} />);
    const name = screen.getByText("Flump");
    expect(name.getAttribute("aria-hidden")).toBe("true");
    expect(name.closest('[data-testid="home-logo"]')).not.toBeNull();
  });

  it("leaves the name out where the heading already names Flump", () => {
    render(<HomeLogo renderLink={renderHomeLogoMarkLink} />);
    expect(screen.queryByText("Flump")).toBeNull();
  });
});
