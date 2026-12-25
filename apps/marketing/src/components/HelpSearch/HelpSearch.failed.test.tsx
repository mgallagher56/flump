import { HELP_ARTICLES } from "@flump/copy/help/articles";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { HelpSearch } from "./HelpSearch";

vi.mock("@flump/copy/help/search", () => {
  throw new Error("offline");
});

it("keeps the topics and links to them when search cannot load", async () => {
  render(
    <MemoryRouter>
      <HelpSearch articles={HELP_ARTICLES} placeholder="Search help">
        <p>Topics</p>
      </HelpSearch>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByRole("searchbox", { name: "Search help" }), {
    target: { value: "bill" },
  });
  const link = await screen.findByRole("link", { name: "See all topics" });
  expect(link.getAttribute("href")).toBe("/help#topics");
  expect(screen.getByText("Topics")).toBeDefined();
});
