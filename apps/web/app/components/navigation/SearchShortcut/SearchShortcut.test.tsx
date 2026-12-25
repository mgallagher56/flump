import { fireEvent, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { SearchShortcut } from "./SearchShortcut";

vi.mock("../AppSearch/AppSearch", () => ({
  AppSearch: ({ open }: { open: boolean }) => (open ? <dialog open id="app-search" /> : null),
}));

const Bar = () => {
  const [open, setOpen] = useState(false);
  return <SearchShortcut near={false} open={open} theme="light" onOpenChange={setOpen} />;
};
const openIds = () => [...document.querySelectorAll("dialog")].map(({ id }) => id);

describe("SearchShortcut", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens and closes with Ctrl and K, or Command and K on a Mac", async () => {
    render(<Bar />);
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    expect(openIds()).toEqual([]);
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    await waitFor(() => expect(openIds()).toEqual(["app-search"]));
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    await waitFor(() => expect(openIds()).toEqual([]));
    vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    fireEvent.keyDown(document, { key: "K", ctrlKey: true });
    expect(openIds()).toEqual([]);
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    await waitFor(() => expect(openIds()).toEqual(["app-search"]));
  });

  it("answers a held key once", async () => {
    render(<Bar />);
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    await waitFor(() => expect(openIds()).toEqual(["app-search"]));
    fireEvent.keyDown(document, { key: "k", ctrlKey: true, repeat: true });
    expect(openIds()).toEqual(["app-search"]);
  });

  it("does not open over another window, or on K alone", () => {
    render(
      <>
        <Bar />
        <dialog open aria-modal="true" id="another" />
      </>,
    );
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    fireEvent.keyDown(document, { key: "k" });
    expect(openIds()).toEqual(["another"]);
  });
});
