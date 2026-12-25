import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { InExample } from "~/testUtils/inExample";
import enCommon from "../../../../public/locales/en/common.json";
import { AppSearch } from "./AppSearch";

vi.unmock("react-router");
const LABELS: Record<string, string> = enCommon;
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => LABELS[key] ?? key }),
}));
const facts = vi.hoisted(() => ({
  features: ["helpCentre", "accountsList", "checkIn", "savings", "budget", "calculators"],
  onSite: ["helpCentre", "accountsList"],
}));
vi.mock("~/hooks/useUserProfile", () => ({
  useSavedProfile: () => ({ enabledPages: ["budget", "savings"], country: "GB" }),
}));
vi.mock("~/hooks/useRolloutFeatures", () => ({ useRolloutFeatures: () => facts.features }));
vi.mock("~/hooks/useRootData", () => ({
  useRootData: () => ({ marketingUrl: "https://site.example" }),
}));

const Where = () => {
  const { pathname, search } = useLocation();
  return <output id="where">{pathname + search}</output>;
};
const Page = () => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Where />
      <AppSearch open={open} theme="dark" onOpenChange={setOpen} />
    </>
  );
};

const show = ({ isExample = false } = {}) =>
  render(
    <RouterProvider
      router={createMemoryRouter([
        { path: "/app/send-feedback", action: () => null },
        { path: "*", element: <Page /> },
      ])}
    />,
    { wrapper: isExample ? InExample : undefined },
  );

const field = () => screen.findByRole("combobox", { name: "Search pages and help" });
const titles = () =>
  screen.getAllByRole("option").map((option) => option.lastElementChild?.firstChild?.textContent);
const marked = () => screen.getByRole("option", { selected: true });
const answer = () => screen.getByRole("region");

describe("AppSearch", () => {
  const allOpen = facts.features;
  beforeEach(() => {
    facts.features = allOpen;
    facts.onSite = ["helpCentre", "accountsList"];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) =>
        path === "/app/public-areas"
          ? Response.json({ areas: facts.onSite })
          : new Response(null, { status: 404 }),
      ),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("starts in the field with three help answers and the first one read beside them", async () => {
    show();
    expect(document.activeElement).toBe(await field());
    expect(screen.getByRole("group", { name: "Help to start with" })).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(answer().querySelector("ol")?.children.length).toBeGreaterThan(1);
  });

  it("finds a page by an everyday word and goes there with Enter", async () => {
    show();
    await userEvent.type(await field(), "savings");
    expect(marked().textContent).toMatch(/^Savings/);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toMatch(/^\/app\/savings/));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("puts help first when the words do not name a page", async () => {
    show();
    await userEvent.type(await field(), "close old card");
    expect(titles()[0]).toBe("Close an account");
    expect(within(answer()).getByRole("link", { name: "Open Accounts" }).getAttribute("href")).toBe(
      "/app/accounts",
    );
  });

  it("moves with the arrows, round the end, and tells the field which one is marked", async () => {
    show();
    const input = await field();
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getAllByRole("option").at(-1)?.getAttribute("aria-selected")).toBe("true");
    expect(input.getAttribute("aria-activedescendant")).toBe(marked().id);
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("option")[0]?.getAttribute("aria-selected")).toBe("true");
  });

  it("moves into an answer with Enter, and Back returns to the field", async () => {
    show();
    await field();
    await userEvent.keyboard("{Enter}");
    expect(document.activeElement?.id).toBe("app-search-answer");
    await userEvent.click(screen.getByRole("button", { name: "Back to results" }));
    expect(document.activeElement).toBe(await field());
  });

  it("keeps the arrows in the field after an answer was read, and opens the same one again", async () => {
    show();
    const input = await field();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(input);
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(input);
    await userEvent.keyboard("{Enter}");
    expect(document.activeElement?.id).toBe("app-search-answer");
  });

  it("starts each answer at its top", async () => {
    show();
    await field();
    const first = answer();
    first.scrollTop = 200;
    await userEvent.keyboard("{ArrowDown}");
    expect(answer()).not.toBe(first);
  });

  it("keeps working when the open areas cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    show();
    await userEvent.type(await field(), "close an account");
    expect(marked().textContent).toMatch(/^Close an account/);
    expect(screen.queryByRole("link", { name: /full article/ })).toBeNull();
  });

  it("offers the topics, and no failed search, when the first answers are all closed", async () => {
    facts.features = ["helpCentre"];
    show();
    await field();
    expect(screen.getByRole("heading", { name: "Topics" })).toBeTruthy();
    expect(screen.queryByText(/Nothing matches/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Tell us/ })).toBeNull();
  });

  it("reads out the first count", async () => {
    show();
    await userEvent.click(await field());
    await userEvent.paste("zzqqxx");
    expect(await screen.findByText("Nothing found")).toBeTruthy();
  });

  it("in an example lists only what opens there, and does not offer to send words", async () => {
    show({ isExample: true });
    await userEvent.type(await field(), "password");
    expect(screen.queryAllByRole("option").map(({ textContent }) => textContent)).not.toContain(
      "SecurityProfile",
    );
    await userEvent.clear(await field());
    await userEvent.type(await field(), "zzqqxx");
    expect(screen.queryByRole("button", { name: /Tell us/ })).toBeNull();
  });

  it("gives focus back to the menu button where the search button is hidden", async () => {
    render(
      <header data-top-bar="">
        <button aria-expanded="false" aria-label="Menu" type="button" />
        <button
          aria-expanded="true"
          aria-label="Search"
          id="search-button"
          style={{ display: "none" }}
          type="button"
        />
      </header>,
    );
    show();
    await field();
    await userEvent.keyboard("{Escape}");
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Menu" })),
    );
  });

  it("links to the website's article and shows its picture only once anybody can read it", async () => {
    show();
    await userEvent.type(await field(), "close an account");
    const link = await screen.findByRole("link", { name: /full article/ });
    expect(link.getAttribute("href")).toBe("https://site.example/help/close-an-account");
    expect(within(answer()).getByRole("img").getAttribute("src")).toMatch(
      /^https:\/\/site\.example\/help-pictures\/close-an-account-web-\d-dark\.webp$/,
    );
  });

  it("leaves the picture out when the website does not send it", async () => {
    show();
    await userEvent.type(await field(), "close an account");
    fireEvent.error(await within(answer()).findByRole("img"));
    expect(within(answer()).queryByRole("img")).toBeNull();
  });

  it("has no link while the article's area is not open to everyone", async () => {
    facts.onSite = ["helpCentre"];
    show();
    await userEvent.type(await field(), "close an account");
    expect(marked().textContent).toMatch(/^Close an account/);
    await expect(
      screen.findByRole("link", { name: /full article/ }, { timeout: 200 }),
    ).rejects.toThrow();
  });

  it("finds no page whose area is closed to the person", async () => {
    show();
    await userEvent.type(await field(), "split with flatmates");
    expect(screen.queryByRole("option", { name: /^Group expenses/ })).toBeNull();
  });

  it("says nothing matches, offers the topics, and sends the words only by hand", async () => {
    show();
    await userEvent.type(await field(), "zzqqxx");
    expect(screen.getByRole("heading", { name: "Nothing matches “zzqqxx”" })).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Tell us what you were looking for" }),
    );
    const message = await screen.findByRole("textbox", { name: /message/i });
    expect(message).toHaveProperty("value", "I searched for “zzqqxx” and found nothing.");
  });

  it("lists a topic's answers when it is chosen", async () => {
    show();
    await userEvent.type(await field(), "zzqqxx");
    await userEvent.click(screen.getByRole("button", { name: "Accounts and check-in" }));
    expect(screen.getByRole("group", { name: "Accounts and check-in" })).toBeTruthy();
    expect(titles()).toContain("Close an account");
  });
});
