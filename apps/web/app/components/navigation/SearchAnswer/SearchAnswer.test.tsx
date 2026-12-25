import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { articleItems, placeItems } from "../AppSearch/searchItems";
import { SearchAnswer } from "./SearchAnswer";

vi.unmock("react-router");
const FACTS = {
  enabledPages: ["budget"],
  features: null,
  country: "GB",
  business: false,
  hasBusiness: false,
  isExample: false,
};
const find = (path: string) => placeItems(FACTS, (key) => key).find((item) => item.path === path);
const article = () => articleItems(FACTS).find(({ key }) => key === "close-an-account");

const show = (item = article(), siteWithArticle?: string) => {
  if (!item) {
    throw new Error("No such answer");
  }
  const onBack = vi.fn();
  const onLeave = vi.fn();
  render(
    <MemoryRouter>
      <SearchAnswer
        item={item}
        siteWithArticle={siteWithArticle}
        theme="light"
        onBack={onBack}
        onLeave={onLeave}
      />
    </MemoryRouter>,
  );
  return { onBack, onLeave };
};

describe("SearchAnswer", () => {
  it("gives an article's answer, its steps and the page they start on", () => {
    const { onLeave } = show();
    expect(screen.getByRole("heading", { level: 3, name: "Close an account" })).toBeTruthy();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole("link", { name: "Open Accounts" }));
    expect(onLeave).toHaveBeenCalledOnce();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("adds the picture and the full article once the website has them", () => {
    show(article(), "https://site.example");
    expect(screen.getByRole("img").getAttribute("src")).toMatch(/-light\.webp$/);
    expect(screen.getByRole("link", { name: /full article/ }).getAttribute("href")).toBe(
      "https://site.example/help/close-an-account",
    );
  });

  it("gives a page its own button and no steps", () => {
    const { onBack } = show(find("/app/budget"));
    expect(screen.getByRole("link").getAttribute("href")).toBe("/app/budget");
    expect(screen.queryByRole("list")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to results" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
