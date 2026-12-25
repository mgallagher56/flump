import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SearchButton } from "./SearchButton";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: () => "Search" }) }));
vi.mock("../AppSearch/AppSearch", () => ({
  AppSearch: ({ open }: { open: boolean }) => (open ? <dialog open id="app-search" /> : null),
}));

const Bar = () => {
  const [open, setOpen] = useState(false);
  return <SearchButton open={open} theme="light" onOpenChange={setOpen} />;
};

describe("SearchButton", () => {
  it("opens the search when pressed", async () => {
    render(<Bar />);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(document.querySelector("dialog")?.id).toBe("app-search"));
    expect(screen.getByRole("button", { name: "Search" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });
});
