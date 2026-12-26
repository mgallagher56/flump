import { HELP_ARTICLES } from "@flump/copy/help/articles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { HelpSearch } from "./HelpSearch";

const page = (
  <MemoryRouter>
    <HelpSearch articles={HELP_ARTICLES} placeholder="Search help">
      <p>Topics</p>
    </HelpSearch>
  </MemoryRouter>
);
const renderSearch = () => render(page);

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
    const sendBeacon = vi.fn();
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });
    const umami = { track: vi.fn(), identify: vi.fn() };
    vi.stubGlobal("umami", umami);
    const address = window.location.href;
    renderSearch();
    type("bill");
    await screen.findByRole("list", { name: "Search results" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(umami.track).not.toHaveBeenCalled();
    expect(window.location.href).toBe(address);
    fetchSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("finds what was typed before the page's script was ready", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(page);
    Object.assign(container.querySelector("input") ?? {}, { value: "add a bill" });
    render(page, { container, hydrate: true });
    expect(await screen.findByRole("list", { name: "Search results" })).toBeDefined();
  });
});
