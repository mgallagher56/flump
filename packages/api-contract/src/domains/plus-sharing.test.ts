import { describe, expect, it } from "vite-plus/test";
import { IDEMPOTENCY_EXCLUDED_ROUTES } from "../manifest.js";
import {
  PlusInvitationTokenRequest,
  PlusSharingEmptyRequest,
  PlusSharingResponse,
} from "./plus-sharing.js";

describe("Flump Plus for two", () => {
  it("never keeps the answer that holds a link's token for a repeat request", () => {
    expect(IDEMPOTENCY_EXCLUDED_ROUTES).toContain("plusSharing.createInvitation");
  });

  it("takes only a whole link token, and nothing about the other person", () => {
    const token = "a".repeat(43);
    expect(PlusInvitationTokenRequest.safeParse({ token }).success).toBe(true);
    expect(PlusInvitationTokenRequest.safeParse({ token: "a".repeat(42) }).success).toBe(false);
    expect(PlusInvitationTokenRequest.safeParse({ token, email: "a@b.test" }).success).toBe(false);
    expect(PlusSharingEmptyRequest.safeParse({ userId: "user_1" }).success).toBe(false);
  });

  it("has no room in the answer for who the other person is", () => {
    const answer = {
      paysForTwo: true,
      canMoveTo: [],
      secondPerson: { joinedAt: "2026-12-22T10:00:00.000Z", endsAt: null },
      invitation: null,
      paidForByOther: null,
    };
    expect(PlusSharingResponse.safeParse(answer).success).toBe(true);
    expect(
      PlusSharingResponse.safeParse({
        ...answer,
        secondPerson: { ...answer.secondPerson, userId: "user_2" },
      }).success,
    ).toBe(false);
  });
});
