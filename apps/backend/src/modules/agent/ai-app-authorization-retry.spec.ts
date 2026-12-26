import type { FindManyOptions } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { AiAppAuthorizationRetry, FIRST_RUN_DELAY_MS } from "./ai-app-authorization-retry";

const DAY_MS = 24 * 60 * 60 * 1000;
const waiting = (userId: string) =>
  Object.assign(new McpOAuthConnection(), {
    id: `row-${userId}`,
    userId,
    clientId: "app",
    revokedAt: new Date(),
    authorizationEndedAt: null,
  });

function setUp(end: () => Promise<void> = async () => undefined) {
  const people = ["a", "b"].map(waiting);
  const connections = {
    find: vi.fn(async (options?: FindManyOptions<McpOAuthConnection>) => {
      const where = Array.isArray(options?.where) ? undefined : options?.where;
      return people.filter((p) => where?.userId === undefined || p.userId === where.userId);
    }),
    update: vi.fn(async () => ({ affected: 1, raw: [], generatedMaps: [] })),
    query: vi.fn().mockResolvedValue([{ id: "person" }]),
  };
  const identity = {
    endAppAuthorizations: vi.fn(end),
    finishesAiAppSignIns: () => true,
    deleteAiAppSignInPerson: vi.fn(async (_id: string) => undefined),
  };
  return { retry: new AiAppAuthorizationRetry(connections, identity), identity };
}

describe("AiAppAuthorizationRetry", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("asks again for each person soon after boot, then once a day", async () => {
    const { retry, identity } = setUp();
    retry.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(FIRST_RUN_DELAY_MS * 2);
    expect(new Set(identity.endAppAuthorizations.mock.calls.flat())).toEqual(
      new Set(["a", "b", "app"]),
    );
    expect(identity.endAppAuthorizations).toHaveBeenCalledTimes(2);
    expect(identity.deleteAiAppSignInPerson.mock.calls).toEqual([["person"]]);
    await vi.advanceTimersByTimeAsync(DAY_MS);
    expect(identity.endAppAuthorizations).toHaveBeenCalledTimes(4);
    await retry.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(DAY_MS * 2);
    expect(identity.endAppAuthorizations).toHaveBeenCalledTimes(4);
  });

  it("on shutdown finishes the call on its way and starts no more", async () => {
    let finish: (() => void) | undefined;
    const { retry, identity } = setUp(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    retry.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(FIRST_RUN_DELAY_MS * 2);
    const stopped = retry.onModuleDestroy();
    finish?.();
    await stopped;
    expect(identity.endAppAuthorizations).toHaveBeenCalledTimes(1);
    expect(identity.deleteAiAppSignInPerson).not.toHaveBeenCalled();
  });
});
