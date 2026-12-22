import { MONEY_HELP } from "@flump/copy/moneyHelp";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { MoneyHelpList } from "./MoneyHelpList";

describe("MoneyHelpList", () => {
  it("lists every entry under its topic, each opening its own site in a new tab", () => {
    render(<MoneyHelpList />);
    for (const group of MONEY_HELP.groups) {
      const region = screen.getByRole("region", { name: group.heading });
      const links = within(region).getAllByRole("link");
      expect(
        links.map((a) => [a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]),
      ).toEqual(group.entries.map((entry) => [entry.url, "_blank", "noopener noreferrer"]));
      expect(within(region).getByRole("heading", { level: 2 }).textContent).toBe(group.heading);
    }
  });

  it("says who runs each one and which nations it covers, in words", () => {
    render(<MoneyHelpList />);
    const entry = screen.getByRole("link", { name: /^National Debtline/ }).closest("li");
    expect(entry?.textContent).toBe(
      "National Debtline (opens in a new tab)" +
        "Free debt advice. Run by the Money Advice Trust, a charity." +
        "England, Scotland and Wales",
    );
  });

  it("says where the list has gaps, and ends with what Flump does not do", () => {
    const { container } = render(<MoneyHelpList />);
    expect(container.textContent).toContain(
      "This list has no housing entry for Scotland or Wales.",
    );
    expect(container.textContent).toMatch(
      /This list is not advice about your own situation\. Links checked December 2026\.$/,
    );
  });
});
