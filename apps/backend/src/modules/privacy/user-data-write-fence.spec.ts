import { randomBytes } from "node:crypto";
import { DataSource } from "typeorm";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { RowShapeError } from "../../common/parse-rows";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { countingRevenueCatCleanup, countingStripeCleanup } from "../../testing/billingDeps";
import { countingReceiptCleanup } from "../../testing/receiptStoreDeps";
import { BankConsentBeforeErasure } from "../banking/bank-consent-before-erasure";
import { LoggingBankConsentRevoker } from "../banking/bank-consent-revoker";
import { AccountDeletionService } from "./account-deletion.service";
import { TOMBSTONE_KEY_ENV_VAR } from "./tombstone-key";
import { runAsUserRequest, tryLockUserDataShared } from "./user-data-lock";
import { UserDataWriteFence } from "./user-data-write-fence";

// Unit tests of the try-lock's row parse over a real but unconnected DataSource whose queries are
// stubbed: the lock itself is covered against Postgres by user-data-write-fence.integration.spec.ts.

const USER = ["fence", "unit", "user"].join("-");

/** A query runner (and its manager) whose every statement answers `rows`. */
function runnerAnswering(rows: Array<object>) {
  const dataSource = new DataSource({ type: "postgres" });
  const runner = dataSource.createQueryRunner();
  vi.spyOn(runner, "query").mockResolvedValue(rows);
  const rollback = vi.spyOn(runner, "rollbackTransaction").mockResolvedValue();
  return { dataSource, runner, rollback };
}

const shapeError = (label: string, ...paths: Array<string>) =>
  new RowShapeError(label, paths).message;

describe("tryLockUserDataShared", () => {
  it("reads true and false from the probe's boolean", async () => {
    expect(
      await tryLockUserDataShared(runnerAnswering([{ locked: true }]).runner.manager, USER),
    ).toBe(true);
    expect(
      await tryLockUserDataShared(runnerAnswering([{ locked: false }]).runner.manager, USER),
    ).toBe(false);
  });

  it("reads no row as not locked, as before", async () => {
    expect(await tryLockUserDataShared(runnerAnswering([]).runner.manager, USER)).toBe(false);
  });

  it("throws RowShapeError for a probe that is not a boolean, never reading it as locked", async () => {
    // pg's text form of a boolean is "t": a driver that stopped parsing booleans would give it.
    const probe = tryLockUserDataShared(runnerAnswering([{ locked: "t" }]).runner.manager, USER);
    await expect(probe).rejects.toBeInstanceOf(RowShapeError);
    await expect(probe).rejects.toThrow(shapeError("user-data-lock.try-shared", "[0].locked"));
  });
});

describe("UserDataWriteFence: a lock probe that does not parse", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rolls the transaction back, which frees the transaction-scoped lock, and passes the error on", async () => {
    const { dataSource, runner, rollback } = runnerAnswering([{ locked: "t" }]);
    // A configured tombstone key (built at run time), as a deployed process has: the fence is the
    // subject here, not the development key's warning.
    vi.stubEnv(TOMBSTONE_KEY_ENV_VAR, randomBytes(32).toString("hex"));
    const deletion = new AccountDeletionService(
      dataSource,
      new InMemoryIdentityAdapter(),
      new BankConsentBeforeErasure(dataSource, new LoggingBankConsentRevoker()),
      countingReceiptCleanup(),
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );
    const isErased = vi.spyOn(deletion, "isErasedForWrite");
    const fence = new UserDataWriteFence(dataSource, deletion, FLUMP_USER_DATA);
    const event = {
      connection: dataSource,
      dataSource,
      queryRunner: runner,
      manager: runner.manager,
    };

    await expect(runAsUserRequest(USER, () => fence.afterTransactionStart(event))).rejects.toThrow(
      shapeError("user-data-lock.try-shared", "[0].locked"),
    );

    expect(rollback).toHaveBeenCalledTimes(1);
    // It stopped at the lock: the tombstone was never read under a lock it may not hold.
    expect(isErased).not.toHaveBeenCalled();
  });
});
