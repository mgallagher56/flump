import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ANSWER_WITHIN_MS, HumanCheck } from "./HumanCheck";

interface Options {
  size: string;
  callback: (token: string) => void;
  "before-interactive-callback": () => void;
}
const turnstile = {
  render: vi.fn((_box: HTMLElement, _options: Options) => "widget"),
  remove: vi.fn(),
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  delete document.documentElement.dataset.theme;
});

describe("HumanCheck", () => {
  it("loads nothing without a key, and says there will be no answer", () => {
    const onChange = vi.fn();
    render(<HumanCheck onChange={onChange} siteKey="" />);
    expect(document.head.querySelector('script[src^="https://challenges.cloudflare"]')).toBeNull();
    expect(onChange).toHaveBeenCalledWith("failed", "");
  });

  it("stays out of sight unless Cloudflare needs the person, in the page's theme", async () => {
    vi.stubGlobal("turnstile", turnstile);
    document.documentElement.dataset.theme = "dark";
    render(<HumanCheck siteKey="public" />);
    await waitFor(() => expect(turnstile.render).toHaveBeenCalledTimes(1));
    expect(turnstile.render.mock.calls[0]?.[1]).toMatchObject({
      sitekey: "public",
      action: "sign-in",
      appearance: "interaction-only",
      theme: "dark",
    });
  });

  it.each([
    [271, "compact"],
    [340, "flexible"],
  ])("fits a card %s wide with the %s box", async (width, size) => {
    vi.stubGlobal("turnstile", turnstile);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
    render(<HumanCheck siteKey="public" />);
    await waitFor(() => expect(turnstile.render.mock.calls[0]?.[1].size).toBe(size));
    vi.restoreAllMocks();
  });

  it("gives up on a check that never answers, but never on a person using it", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("turnstile", turnstile);
    const onChange = vi.fn();
    const { rerender } = render(<HumanCheck attempt={1} onChange={onChange} siteKey="public" />);
    await vi.advanceTimersByTimeAsync(ANSWER_WITHIN_MS);
    expect(onChange).toHaveBeenLastCalledWith("failed", "");
    rerender(<HumanCheck attempt={2} onChange={onChange} siteKey="public" />);
    await vi.advanceTimersByTimeAsync(1);
    turnstile.render.mock.calls.at(-1)?.[1]["before-interactive-callback"]();
    await vi.advanceTimersByTimeAsync(ANSWER_WITHIN_MS * 4);
    expect(onChange).toHaveBeenLastCalledWith("asking", "");
    vi.useRealTimers();
  });

  it("puts its answer in the form, and asks again after each reply", async () => {
    vi.stubGlobal("turnstile", turnstile);
    const onChange = vi.fn();
    const { container, rerender, unmount } = render(
      <HumanCheck onChange={onChange} siteKey="public" />,
    );
    await waitFor(() => expect(turnstile.render).toHaveBeenCalledTimes(1));
    const answer = () => container.querySelector<HTMLInputElement>('[name="humanCheck"]')?.value;
    turnstile.render.mock.calls[0]?.[1].callback("answer");
    expect(answer()).toBe("answer");
    expect(onChange).toHaveBeenLastCalledWith("answered", "answer");

    rerender(<HumanCheck attempt={{}} onChange={onChange} siteKey="public" />);
    await waitFor(() => expect(turnstile.render).toHaveBeenCalledTimes(2));
    expect(answer()).toBe("");
    expect(onChange).toHaveBeenLastCalledWith("asking", "");
    expect(turnstile.remove).toHaveBeenCalledTimes(1);
    unmount();
    expect(turnstile.remove).toHaveBeenCalledTimes(2);
  });
});
