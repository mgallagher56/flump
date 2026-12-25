import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { LinkToCopy } from "./LinkToCopy";

const LINK = "https://app.example/view/join/a-link";

describe("<LinkToCopy />", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("copies the link, and says so on the button and aloud", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<LinkToCopy label="Link to send" link={LINK} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(await screen.findByText("Link copied")).toBeTruthy();
  });

  it("says how to copy it by hand when the browser refuses", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    render(<LinkToCopy label="Link to send" link={LINK} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByText(/copy it yourself/)).toBeTruthy();
    const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Link to send" });
    expect(field.value).toBe(LINK);
    expect(field.readOnly).toBe(true);
  });
});
