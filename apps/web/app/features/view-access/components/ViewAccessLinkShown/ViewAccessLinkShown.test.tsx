import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { WAITING_ACCESS } from "../../fixtures";
import { ViewAccessLinkShown } from "./ViewAccessLinkShown";

vi.mock("react-router", async () => await vi.importActual("react-router"));

describe("<ViewAccessLinkShown />", () => {
  it("shows the link once, who it is for, for how long, and that they send it themselves", () => {
    const link = "https://app.example/view/join/a-link";
    const { container } = render(
      <MemoryRouter>
        <ViewAccessLinkShown access={WAITING_ACCESS} link={link} />
      </MemoryRouter>,
    );
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Link to send" }).value).toBe(
      link,
    );
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
    for (const words of [
      "Send this link to them yourself.",
      "The link works once.",
      "It works for 7 days, until 1 January 2027, and only for jo@example.org.",
      "We cannot show this link again.",
      "What you own and what you owe",
      "Access ends on 25 March 2027",
    ]) {
      expect(container.textContent).toContain(words);
    }
    expect(screen.getByRole("link", { name: "Back to Settings" }).getAttribute("href")).toContain(
      "/app/settings?tab=data",
    );
  });
});
