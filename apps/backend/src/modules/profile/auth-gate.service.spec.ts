import { describe, expect, it, vi } from "vite-plus/test";
import type { AuthGateQuestions } from "../../auth/auth-gate";
import { AuthGateService } from "./auth-gate.service";

// Sample ids and hashes are built at runtime (AGENTS.md section 15).
const USER = ["user", "gate"].join("_");
const HASH = "h".repeat(64);
const NOW = new Date("2026-12-25T12:00:00Z");
const ALL: AuthGateQuestions = { erased: true, member: true, terms: true };

type Lookups = {
  erased?: { erased: boolean } | { subjectHash: string };
  terms?: { agreed: true } | { termsVersions: Array<string>; privacyNoticeVersions: Array<string> };
  row?: Record<string, boolean>;
  fail?: boolean;
};

/** The gate over stand-ins for the two services' lookups and a data source that records SQL. */
function gateWith({
  erased = { subjectHash: HASH },
  terms = { termsVersions: ["0.2"], privacyNoticeVersions: ["0.7"] },
  row = {},
  fail = false,
}: Lookups = {}) {
  const query = vi.fn(async (_sql: string, _params: Array<unknown>) => {
    if (fail) {
      throw new Error("connection refused");
    }
    return [row];
  });
  const deletion = { erasedLookup: vi.fn(() => erased), rememberErased: vi.fn() };
  const termsService = { termsLookup: vi.fn(() => terms), rememberAgreed: vi.fn() };
  const gate = new AuthGateService({ query }, deletion, termsService);
  return { gate, query, deletion, terms: termsService };
}

describe("AuthGateService.answer", () => {
  it("puts every question that needs the database into one statement, with each parameter once", async () => {
    const { gate, query } = gateWith({ row: { erased: false, member: true, termsAgreed: true } });
    await expect(gate.answer(USER, ALL, NOW)).resolves.toEqual({
      erased: false,
      member: true,
      termsAgreed: true,
    });
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0] ?? [];
    // The whole statement: one SELECT, a column per question, nothing else.
    expect(sql).toBe(
      [
        'SELECT EXISTS (SELECT 1 FROM "account_deletion_tombstones" WHERE "subject_hash" = $1) AS "erased",',
        '       EXISTS (SELECT 1 FROM "beta_members" WHERE "user_id" = $2 AND "removed_at" IS NULL) AS "member",',
        '       EXISTS (SELECT 1 FROM "terms_acceptances" WHERE "user_id" = $2 AND "terms_version" = ANY($3::varchar[]) AND "privacy_notice_version" = ANY($4::varchar[])) AS "termsAgreed"',
      ].join("\n"),
    );
    // The user id is sent once and shared by the two clauses keyed on it.
    expect(params).toEqual([HASH, USER, ["0.2"], ["0.7"]]);
  });

  it("caches an agreement and an erasure it reads, and nothing it does not find", async () => {
    const found = gateWith({ row: { erased: false, member: true, termsAgreed: true } });
    await found.gate.answer(USER, ALL, NOW);
    expect(found.terms.rememberAgreed).toHaveBeenCalledWith(USER, NOW);
    expect(found.deletion.rememberErased).not.toHaveBeenCalled();

    const refused = gateWith({ row: { erased: false, member: false, termsAgreed: false } });
    await expect(refused.gate.answer(USER, ALL, NOW)).resolves.toEqual({
      erased: false,
      member: false,
      termsAgreed: false,
    });
    expect(refused.terms.rememberAgreed).not.toHaveBeenCalled();
    expect(refused.deletion.rememberErased).not.toHaveBeenCalled();
  });

  it("answers an erasure it reads alone, caching it, and caches no terms for the erased user", async () => {
    const { gate, deletion, terms } = gateWith({
      row: { erased: true, member: true, termsAgreed: true },
    });
    await expect(gate.answer(USER, ALL, NOW)).resolves.toEqual({
      erased: true,
      member: false,
      termsAgreed: false,
    });
    expect(deletion.rememberErased).toHaveBeenCalledWith(USER);
    expect(terms.rememberAgreed).not.toHaveBeenCalled();
  });

  it("answers a cached erasure without any read", async () => {
    const { gate, query } = gateWith({ erased: { erased: true } });
    await expect(gate.answer(USER, ALL, NOW)).resolves.toEqual({
      erased: true,
      member: false,
      termsAgreed: false,
    });
    expect(query).not.toHaveBeenCalled();
  });

  it("leaves out the tombstone with no key, the beta when not asked, and cached terms: no read at all", async () => {
    const { gate, query } = gateWith({ erased: { erased: false }, terms: { agreed: true } });
    await expect(
      gate.answer(USER, { erased: true, member: false, terms: true }, NOW),
    ).resolves.toEqual({ erased: false, member: false, termsAgreed: true });
    expect(query).not.toHaveBeenCalled();
  });

  it("reads only the membership when that is all that is left, and never the erasure unasked", async () => {
    const { gate, query, deletion } = gateWith({ terms: { agreed: true }, row: { member: true } });
    await expect(
      gate.answer(USER, { erased: false, member: true, terms: true }, NOW),
    ).resolves.toEqual({ erased: false, member: true, termsAgreed: true });
    expect(deletion.erasedLookup).not.toHaveBeenCalled();
    const [sql, params] = query.mock.calls[0] ?? [];
    expect(sql).not.toContain("account_deletion_tombstones");
    expect(sql).not.toContain("terms_acceptances");
    expect(params).toEqual([USER]);
  });

  it("leaves the terms out when not asked, answering false even with a cached yes", async () => {
    const { gate, query, terms } = gateWith({ terms: { agreed: true }, row: { member: true } });
    await expect(
      gate.answer(USER, { erased: true, member: true, terms: false }, NOW),
    ).resolves.toEqual({ erased: false, member: true, termsAgreed: false });
    expect(terms.termsLookup).not.toHaveBeenCalled();
    const [sql] = query.mock.calls[0] ?? [];
    expect(sql).not.toContain("terms_acceptances");
  });

  it("never asks the beta for an empty user id", async () => {
    const { gate, query } = gateWith({ erased: { erased: false }, terms: { agreed: true } });
    await expect(
      gate.answer("", { erased: true, member: true, terms: true }, NOW),
    ).resolves.toEqual({
      erased: false,
      member: false,
      termsAgreed: true,
    });
    expect(query).not.toHaveBeenCalled();
  });

  it("throws when the read fails, caching nothing", async () => {
    const { gate, deletion, terms } = gateWith({ fail: true });
    await expect(gate.answer(USER, ALL, NOW)).rejects.toThrow("connection refused");
    expect(deletion.rememberErased).not.toHaveBeenCalled();
    expect(terms.rememberAgreed).not.toHaveBeenCalled();
  });
});
