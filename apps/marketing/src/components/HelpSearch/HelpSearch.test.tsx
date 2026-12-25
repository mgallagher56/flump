import { HELP_ARTICLES } from "@flump/copy/help/articles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { HelpSearch } from "./HelpSearch";

const renderSearch = () =>
  render(
    <MemoryRouter>
      <HelpSearch articles={HELP_ARTICLES} placeholder="Search help">
        <p>Topics</p>
      </HelpSearch>
    </MemoryRouter>,
  );

const type = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Search help" }), { target: { value } });

describe("HelpSearch", () => {
  it("lists the articles that match in place of what is under it, and puts that back", async () => {
    renderSearch();
    expect(screen.getByText("Topics")).toBeDefined();
    type("add a bill");
    const results = within(await screen.findByRole("list", { name: "Search results" }));
    expect(results.getAllByRole("link")[0]?.getAttribute("href")).toBe("/help/add-a-bill");
    expect(screen.queryByText("Topics")).toBeNull();
    type("  ");
    expect(screen.queryByRole("list", { name: "Search results" })).toBeNull();
    expect(screen.getByText("Topics")).toBeDefined();
  });

  it("says when nothing matches, and reads it out", async () => {
    renderSearch();
    type("zzzzqqqq");
    const words = "No articles match those words. Try different ones.";
    expect(await screen.findByText(words)).toBeDefined();
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe(words));
  });

  it("sends nothing anywhere while somebody types", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderSearch();
    type("bill");
    await screen.findByRole("list", { name: "Search results" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
