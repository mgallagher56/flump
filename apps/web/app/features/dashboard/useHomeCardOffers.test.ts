import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { EXTRA_CARD_VIEWS } from "./homeExtraCardsTestData";
import { useHomeCardOffers } from "./useHomeCardOffers";

const answer = vi.fn<typeof fetch>();

describe("useHomeCardOffers", () => {
  beforeEach(() => vi.stubGlobal("fetch", answer.mockReset()));
  afterEach(() => vi.unstubAllGlobals());

  it("reads the cards once, when they are first wanted, and keeps them", async () => {
    answer.mockResolvedValue(Response.json({ cards: EXTRA_CARD_VIEWS }));
    const { result, rerender } = renderHook(useHomeCardOffers, { initialProps: false });
    expect(answer).not.toHaveBeenCalled();
    rerender(true);
    await waitFor(() => expect(result.current.cards).toHaveLength(EXTRA_CARD_VIEWS.length));
    rerender(false);
    rerender(true);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it("says when they could not be read, and tries again the next time they are wanted", async () => {
    answer.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const { result, rerender } = renderHook(useHomeCardOffers, { initialProps: true });
    await waitFor(() => expect(result.current.hasFailed).toBe(true));
    answer.mockResolvedValue(Response.json({ cards: [] }));
    rerender(false);
    rerender(true);
    await waitFor(() => expect(result.current).toEqual({ cards: [], hasFailed: false }));
  });
});
