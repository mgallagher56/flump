import { UserProfileResponse } from "@flump/api-contract";
import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { UserProfile } from "../../entities/user-profile.entity";
import { formatProfileRow, introsSeenList, PROFILE_UPDATE_DEFAULTS } from "./profile-view";

describe("formatProfileRow", () => {
  it("gives pay twice a month as an installed app can read it, monthly with paidTwiceAMonth", () => {
    const row = Object.assign(new UserProfile(), {
      ...PROFILE_UPDATE_DEFAULTS("user-1"),
      mortgageType: "repayment",
      id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      createdAt: new Date("2026-11-01T00:00:00Z"),
      updatedAt: new Date("2026-11-01T00:00:00Z"),
      payFrequency: "twice-monthly",
    });
    // As the response is sent: with the email, and its dates as text.
    const at = "2026-11-01T00:00:00.000Z";
    const sent = { ...formatProfileRow(row), email: null, createdAt: at, updatedAt: at };
    expect(UserProfileResponse.parse(sent)).toMatchObject({
      payFrequency: "monthly",
      paidTwiceAMonth: true,
    });
  });
});

describe("introsSeenList", () => {
  it("keeps known intro keys, each once, in the order sent", () => {
    expect(introsSeenList([])).toEqual([]);
    expect(introsSeenList(["tax", "tour"])).toEqual(["tax", "tour"]);
  });

  it("refuses an unknown key, a repeat, null or a non-list with a 400", () => {
    for (const value of [["welcome"], ["tour", "tour"], null, "tour", [1]]) {
      expect(() => introsSeenList(value)).toThrow(BadRequestException);
    }
  });
});
