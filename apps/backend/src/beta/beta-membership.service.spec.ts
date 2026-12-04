import { IsNull } from "typeorm";
import type { FindManyOptions } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BetaMember } from "../entities/beta-member.entity";
import { singleWhere } from "../testing/fake-repository";
import { BetaMembershipService } from "./beta-membership.service";
import type { BetaMemberRepo } from "./beta-membership.service";

function fakeMembers(activeIds: Array<string>) {
  const exists = vi.fn(async (options?: FindManyOptions<BetaMember>) => {
    const { userId } = singleWhere(options);
    return typeof userId === "string" && activeIds.includes(userId);
  });
  const repo: BetaMemberRepo = { exists };
  return { repo, exists };
}

describe("BetaMembershipService.isActiveMember", () => {
  it("is true for an active member and false for anyone else", async () => {
    const { repo } = fakeMembers(["user_member"]);
    const service = new BetaMembershipService(repo);
    await expect(service.isActiveMember("user_member")).resolves.toBe(true);
    await expect(service.isActiveMember("user_stranger")).resolves.toBe(false);
  });

  it("looks up only that user's row, and only while it is not removed", async () => {
    const { repo, exists } = fakeMembers(["user_member"]);
    await new BetaMembershipService(repo).isActiveMember("user_member");
    // The tenancy and removal filter is the contract: one user, removed_at null.
    expect(exists).toHaveBeenCalledWith({ where: { userId: "user_member", removedAt: IsNull() } });
  });

  it("is false for an empty user id, without a lookup", async () => {
    const { repo, exists } = fakeMembers([""]);
    await expect(new BetaMembershipService(repo).isActiveMember("")).resolves.toBe(false);
    expect(exists).not.toHaveBeenCalled();
  });
});
