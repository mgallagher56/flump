import type { DataSource } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { PlanService } from "../../billing/plan.service";
import { hashInviteToken, newInviteToken } from "../../common/invite-token";
import { PlusSharingService } from "./plus-sharing.service";

const CALLER = "user_a";
const PAYER = "user_z";
const NOW = new Date("2026-12-21T12:00:00.000Z");
const TOKEN = newInviteToken();

type Rows = Array<object | null>;
type Answer = Rows | (() => Promise<Rows>);

const SINGLE = `"people" = 1`;
const SECOND = `SELECT "joined_at", "ends_at"`;
const OPEN_LINK = `SELECT "expires_at"`;
const NEW_LINK = `INSERT INTO "plus_invitations"`;
const LIVE_PLACE = `SELECT m."joined_at"`;
const PAYS = `SELECT EXISTS (
  SELECT 1 FROM "entitlement_grants"`;
const TAKEN = `SELECT 1 FROM "plus_members"`;
const PAYER_OF = `SELECT "payer_user_id"`;
const CLAIM = `RETURNING "payer_user_id"`;
const NEW_PLACE = `INSERT INTO "plus_members"`;
const BAD: Rows = [null];
const YES: Rows = [{ found: true }];

const serviceWith = (answers: Record<string, Answer>) => {
  const query = vi.fn(async (sql: string, _params: Array<unknown> = []): Promise<Rows> => {
    const found = Object.entries(answers).find(([part]) => sql.includes(part))?.[1] ?? [];
    return typeof found === "function" ? found() : found;
  });
  const manager = { query, getRepository: () => ({ exists: async () => false }) };
  const dataSource: DataSource = Object.assign(Object.create(null), {
    transaction: <T>(work: (m: typeof manager) => Promise<T>) => work(manager),
  });
  const plans: PlanService = Object.create(null);
  const ran = (part: string) => query.mock.calls.filter(([sql]) => sql.includes(part));
  return {
    service: new PlusSharingService(dataSource, plans),
    ran,
    locks: () => ran("pg_advisory_xact_lock").map(([, params]) => params?.at(-1)),
  };
};
type Service = PlusSharingService;

const accepting = (answers: Record<string, Answer> = {}): Record<string, Answer> => ({
  [PAYER_OF]: [{ payer_user_id: PAYER }],
  [CLAIM]: [{ payer_user_id: PAYER }],
  [PAYS]: YES,
  ...answers,
});

const refusal = (status: number, code: string, message: string) => ({
  status,
  response: { code, message },
});
const UNUSABLE = refusal(410, "invite_unusable", "This link cannot be used.");
const NOT_PAYING = refusal(409, "not_paying_for_two", "You do not pay for Flump Plus for two.");

describe("Plus for two rules", () => {
  it.each<[string, Record<string, Answer>, (s: Service) => Promise<object>]>([
    ["plus-sharing.pays-for-two", { [PAYS]: BAD }, (s) => s.get(CALLER)],
    ["plus-sharing.single-plan", { [SINGLE]: BAD }, (s) => s.get(CALLER)],
    ["plus-sharing.second-person", { [SECOND]: BAD }, (s) => s.get(CALLER)],
    ["plus-sharing.invitation", { [OPEN_LINK]: BAD }, (s) => s.get(CALLER)],
    ["plus-sharing.live-place", { [LIVE_PLACE]: BAD }, (s) => s.get(CALLER)],
    ["plus-sharing.place-taken", { [PAYS]: YES, [TAKEN]: BAD }, (s) => s.createInvitation(CALLER)],
    [
      "plus-sharing.create-invitation",
      { [PAYS]: YES, [NEW_LINK]: BAD },
      (s) => s.createInvitation(CALLER),
    ],
    ["plus-sharing.payer-of", { [PAYER_OF]: BAD }, (s) => s.previewInvitation(CALLER, TOKEN)],
    ["plus-sharing.claim", accepting({ [CLAIM]: BAD }), (s) => s.acceptInvitation(CALLER, TOKEN)],
  ])("a row that %s cannot read is an error that names the query", async (label, answers, act) => {
    await expect(act(serviceWith(answers).service)).rejects.toMatchObject({
      name: "RowShapeError",
      label,
      paths: ["[0]"],
    });
  });

  it.each<[string, (s: Service) => Promise<object>]>([
    ["making a link", (s) => s.createInvitation(CALLER)],
    ["cancelling a link", (s) => s.cancelInvitation(CALLER)],
    ["removing the second person", (s) => s.remove(CALLER)],
    ["leaving", (s) => s.leave(CALLER)],
  ])("%s holds the caller's data, then their place", async (_name, act) => {
    const { service, locks } = serviceWith({ [PAYS]: YES, [NEW_LINK]: [{ expires_at: NOW }] });
    await act(service);
    expect(locks()).toEqual([`user-data:${CALLER}`, CALLER]);
  });

  it.each([
    [CALLER, PAYER],
    [PAYER, CALLER],
  ])("%s joining %s holds both people in one order, whoever pays", async (caller, payer) => {
    const { service, locks, ran } = serviceWith(
      accepting({ [PAYER_OF]: [{ payer_user_id: payer }], [CLAIM]: [{ payer_user_id: payer }] }),
    );
    await expect(service.acceptInvitation(caller, TOKEN)).resolves.toEqual({ status: "joined" });
    expect(locks()).toEqual([`user-data:${CALLER}`, `user-data:${PAYER}`, CALLER, PAYER]);
    expect(ran(NEW_PLACE)).toEqual([[expect.any(String), [caller, payer]]]);
  });

  it("a malformed link is refused holding only the caller, and is never looked up", async () => {
    for (const token of [undefined, "", `${TOKEN}a`]) {
      const { service, locks, ran } = serviceWith(accepting());
      await expect(service.acceptInvitation(CALLER, token)).rejects.toMatchObject(UNUSABLE);
      expect(locks()).toEqual([`user-data:${CALLER}`, CALLER]);
      await expect(service.previewInvitation(CALLER, token)).rejects.toMatchObject(UNUSABLE);
      expect(ran(`"plus_invitations"`)).toEqual([]);
    }
  });

  it("a link used by somebody else while joining waits is refused, with no place", async () => {
    const { service, ran } = serviceWith(accepting({ [CLAIM]: [] }));
    await expect(service.acceptInvitation(CALLER, TOKEN)).rejects.toMatchObject(UNUSABLE);
    expect(ran(CLAIM)).toEqual([[expect.any(String), [PAYER, hashInviteToken(TOKEN)]]]);
    expect(ran(`"plus_members"`).map(([sql]) => sql.includes(LIVE_PLACE))).toEqual([true]);
  });

  it("two joins at once: the second is told the link cannot be used", async () => {
    const clash = Object.assign(new Error("duplicate"), { code: "23505" });
    const { service } = serviceWith(accepting({ [NEW_PLACE]: vi.fn().mockRejectedValue(clash) }));
    await expect(service.acceptInvitation(CALLER, TOKEN)).rejects.toMatchObject(UNUSABLE);
  });

  it.each([
    ["another code", Object.assign(new Error("deadlock"), { code: "40P01" })],
    ["an empty code", Object.assign(new Error("odd"), { code: "" })],
    ["no code", new Error("boom")],
    ["null", null],
    ["undefined", undefined],
    ["a text", "23505"],
  ])("a failure with %s reaches the caller as it is", async (_name, error) => {
    const { service } = serviceWith(accepting({ [NEW_PLACE]: vi.fn().mockRejectedValue(error) }));
    await expect(service.acceptInvitation(CALLER, TOKEN)).rejects.toBe(error);
  });

  it("no row back counts as not paying, and as a free place", async () => {
    await expect(serviceWith({}).service.createInvitation(CALLER)).rejects.toMatchObject(
      NOT_PAYING,
    );
    const { service } = serviceWith({ [PAYS]: YES, [NEW_LINK]: [{ expires_at: NOW }] });
    await expect(service.createInvitation(CALLER)).resolves.toEqual({
      token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      expiresAt: "2026-12-21T12:00:00.000Z",
    });
  });

  it("a new link the database gives no row for is an error, not a link", async () => {
    await expect(serviceWith({ [PAYS]: YES }).service.createInvitation(CALLER)).rejects.toThrow(
      "plus invitation insert returned no row",
    );
  });
});
