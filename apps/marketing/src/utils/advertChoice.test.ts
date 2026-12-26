import { ADVERTS } from "@flump/product/adverts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { saveAdvertAnswer, subscribeAdvertAnswer } from "./advertChoice";

const days = (n: number) => `Max-Age=${n * 24 * 60 * 60};`;

afterEach(() => vi.restoreAllMocks());

describe("saveAdvertAnswer", () => {
  it("keeps a yes for 30 days and a no for six months, and ends either at once", () => {
    const written = vi.spyOn(document, "cookie", "set");
    const heard = vi.fn();
    const stop = subscribeAdvertAnswer(heard);
    saveAdvertAnswer(ADVERTS[0]);
    saveAdvertAnswer("no");
    saveAdvertAnswer(null);
    stop();
    saveAdvertAnswer(null);
    expect(written.mock.calls.map(([cookie]) => cookie).slice(0, 3)).toEqual([
      expect.stringMatching(new RegExp(`^flump_advert=${ADVERTS[0]};.*${days(30)}`)),
      expect.stringMatching(new RegExp(`^flump_advert=no;.*${days(183)}`)),
      expect.stringMatching(new RegExp(`^flump_advert=;.*${days(0)}`)),
    ]);
    expect(heard).toHaveBeenCalledTimes(3);
  });
});
