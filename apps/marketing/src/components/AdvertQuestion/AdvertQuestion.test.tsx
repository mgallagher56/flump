import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { AdvertQuestion } from "./AdvertQuestion";

describe("AdvertQuestion", () => {
  it("asks in the approved words, with Reject and Accept alike", () => {
    render(<AdvertQuestion onAccept={vi.fn()} onReject={vi.fn()} />);
    const card = screen.getByRole("region", { name: "Is our marketing working?" });
    expect(card.querySelector("p")?.textContent).toBe(
      "We'd like to use one cookie for 30 days to check which advert you came from. If you create an account, we save the advert's name with it, unless you reject. More about this",
    );
    expect(screen.getByRole("link").getAttribute("href")).toBe("/cookies#adverts");
    const [reject, accept] = screen.getAllByRole("button");
    expect([reject?.textContent, accept?.textContent]).toEqual(["Reject", "Accept"]);
    expect(reject?.className).toBe(accept?.className);
  });

  it("tells one answer from the other", () => {
    const onAccept = vi.fn();
    const onReject = vi.fn();
    render(<AdvertQuestion onAccept={onAccept} onReject={onReject} />);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect([onReject.mock.calls.length, onAccept.mock.calls.length]).toEqual([1, 0]);
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect([onReject.mock.calls.length, onAccept.mock.calls.length]).toEqual([1, 1]);
  });

  it("gives the page its room back once it has gone", () => {
    const { unmount } = render(<AdvertQuestion onAccept={vi.fn()} onReject={vi.fn()} />);
    expect(document.body.style.paddingBottom).toBe("32px");
    unmount();
    expect(document.body.style.paddingBottom).toBe("");
    expect(document.documentElement.style.scrollPaddingBottom).toBe("");
  });
});
