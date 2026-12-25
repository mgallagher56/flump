import type { HelpArticle } from "@flump/copy/help/article";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HelpSteps } from "./HelpSteps";

const BOTH: HelpArticle = {
  id: "add-a-bill",
  topic: "budget",
  title: "Add a bill",
  answer: "Add it in Budget.",
  words: "",
  phone: { open: { label: "Open Budget", path: "/budget" }, steps: ["Open **More**."] },
  web: {
    open: { label: "Open Budget", path: "/app/budget" },
    steps: ["Open **Budget**.", "Select **Add**."],
    pictures: { 2: "The Add button is marked." },
  },
  related: [],
  parts: [],
};

const steps = () => screen.getAllByRole("listitem").map((item) => item.textContent);

describe("HelpSteps", () => {
  it("opens on the website's steps, with the picture under its own step in each theme", () => {
    render(<HelpSteps article={BOTH} />);
    expect(steps()).toEqual(["1Open Budget.", "2Select Add."]);
    const pictures = screen.getAllByAltText("The Add button is marked.");
    expect(pictures.map((picture) => picture.getAttribute("src"))).toEqual([
      "/help-pictures/add-a-bill-web-2-light.webp",
      "/help-pictures/add-a-bill-web-2-dark.webp",
    ]);
    expect(screen.getAllByRole("listitem")[1]?.contains(pictures[0] ?? null)).toBe(true);
    expect(screen.getByRole("link", { name: "Open in Flump" }).getAttribute("href")).toMatch(
      /^https?:\/\/[^/]+\/app\/budget$/,
    );
  });

  it("changes to the phone's steps, which open no web page", () => {
    render(<HelpSteps article={BOTH} />);
    fireEvent.click(screen.getByRole("radio", { name: "Phone" }));
    expect(steps()).toEqual(["1Open More."]);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText("The pictures show example figures.")).toBeNull();
  });

  it("offers no choice when only the phone can do it", () => {
    render(<HelpSteps article={{ ...BOTH, web: undefined }} />);
    expect(steps()).toEqual(["1Open More."]);
    expect(screen.queryByRole("radio")).toBeNull();
  });
});
