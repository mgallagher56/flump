import { OUTBOX_FORMAT, readOutboxFile } from "./outbox";
import {
  isStillHere,
  keptCost,
  readKeptCost,
  summaryWithKept,
  withKeptCosts,
} from "./splitCostsKept";
import {
  GROUP,
  keptCostEdit,
  LISBON,
  LISBON_SUMMARY,
  PRIYA,
  SAM,
  TOM,
  TRAM,
  TRAM_COST,
} from "./splitCostsTestData";

const ids = (group: typeof LISBON) => group.costs.map((c) => c.id);
const saved = ids(LISBON);
const on = (id: string, date: string) => keptCostEdit({}, { ...TRAM_COST, id, date });

describe("a cost kept on this phone", () => {
  it("is kept with its group, and read back as it is sent", () => {
    const edit = keptCostEdit();
    const file = JSON.stringify({ format: OUTBOX_FORMAT, edits: [edit] });
    const [back = edit] = readOutboxFile(file) ?? [];
    expect(back).toEqual(edit);
    expect(readKeptCost(back)).toEqual({
      group: { id: GROUP, currency: LISBON.currency },
      cost: TRAM_COST,
    });
    expect(readKeptCost({ ...edit, kind: "budget.add" })).toBeNull();
    expect(readKeptCost({ ...edit, body: { ...edit.body, amount: "12" } })).toBeNull();
  });

  it("can change here only while it has never been sent", () => {
    expect(isStillHere(keptCostEdit())).toBe(true);
    expect(isStillHere(keptCostEdit({ sentAt: 1 }))).toBe(false);
    expect(isStillHere(keptCostEdit({ check: { reason: "gone" } }))).toBe(false);
    expect(keptCost([keptCostEdit()], TRAM)?.id).toBe(TRAM);
    expect(keptCost([keptCostEdit()], "another")).toBeUndefined();
    // Waiting for the person's answer, not to be sent: a landed cost is then simply the group's.
    expect(keptCost([keptCostEdit({ check: { reason: "maybeSaved" } })], TRAM)).toBeUndefined();
  });
});

describe("withKeptCosts", () => {
  it("draws it with each part worked out, the newest day first", () => {
    const shown = withKeptCosts(LISBON, [keptCostEdit()]);
    expect(ids(shown)).toEqual([TRAM, ...saved]);
    expect(shown.costs[0]).toMatchObject({
      what: "Tram",
      amount: 12,
      parts: [SAM, PRIYA, TOM].map((personId) => ({ personId, amount: 4, shares: null })),
    });
  });

  it("by shares: 2 for Sam and 1 for Tom of 12.00 is 8.00 and 4.00", () => {
    const cost = {
      ...TRAM_COST,
      method: "shares" as const,
      people: [
        { personId: SAM, shares: 2 },
        { personId: TOM, shares: 1 },
      ],
    };
    expect(withKeptCosts(LISBON, [keptCostEdit({}, cost)]).costs[0]?.parts).toEqual([
      { personId: SAM, amount: 8, shares: 2 },
      { personId: TOM, amount: 4, shares: 1 },
    ]);
  });

  it("goes in its own day: after the 19th's dinner, before the flat, with the later of two first", () => {
    const OTHER = TRAM.replace(/.$/, "5");
    const [dinner, flat] = saved;
    const shown = withKeptCosts(LISBON, [on(TRAM, "2026-12-18"), on(OTHER, "2026-12-18")]);
    expect(ids(shown)).toEqual([dinner, OTHER, TRAM, flat]);
  });

  it("leaves the group as it is: nothing kept, refused, another group's, there already, or a person gone", () => {
    const kept = keptCostEdit();
    expect(withKeptCosts(LISBON, [])).toBe(LISBON);
    // One Flump turned down is owed by nobody.
    const refused = keptCostEdit({ check: { reason: "refused", kind: "client" } });
    expect(withKeptCosts(LISBON, [refused])).toBe(LISBON);
    expect(withKeptCosts({ ...LISBON, id: TOM }, [kept]).costs).toBe(LISBON.costs);
    const landed = withKeptCosts(LISBON, [kept]);
    expect(withKeptCosts(landed, [kept])).toBe(landed);
    const withoutTom = { ...LISBON, people: LISBON.people.filter((p) => p.id !== TOM) };
    expect(withKeptCosts(withoutTom, [kept])).toBe(withoutTom);
  });

  it("never draws an amount typed in pounds in a group now in euros", () => {
    const inEuros = { ...LISBON, currency: "EUR" };
    expect(withKeptCosts(inEuros, [keptCostEdit()])).toBe(inEuros);
  });
});

describe("summaryWithKept", () => {
  // Worked by hand: Sam paid 12.00 and 4.00 of it is Sam's, so 8.00 more is owed to Sam.
  const WITH_TRAM = { ...LISBON_SUMMARY, costCount: 3, yourCost: 59, yourBalance: 43 };

  it("a group read after the list: the line follows the group, kept costs and all", () => {
    expect(summaryWithKept(LISBON_SUMMARY, LISBON, [keptCostEdit()], true)).toEqual(WITH_TRAM);
    // Sent since, and in the group: the older list catches up with it.
    const landed = withKeptCosts(LISBON, [keptCostEdit()]);
    expect(summaryWithKept(LISBON_SUMMARY, landed, [], true)).toEqual(WITH_TRAM);
  });

  it("a list read after the group: only what the kept cost adds is added", () => {
    const later = { ...LISBON_SUMMARY, costCount: 5, yourCost: 60.1, yourBalance: -10.2 };
    expect(summaryWithKept(later, LISBON, [keptCostEdit()], false)).toMatchObject({
      costCount: 6,
      yourCost: 64.1,
      yourBalance: -2.2,
    });
  });

  it("one sent with no answer may be in the newer list already, so it is never counted twice", () => {
    const sent = keptCostEdit({ sentAt: 1 });
    expect(summaryWithKept(WITH_TRAM, LISBON, [sent], false)).toBe(WITH_TRAM);
  });

  it("is as it was with nothing kept, or with the group not on this phone", () => {
    expect(summaryWithKept(LISBON_SUMMARY, LISBON, [], false)).toBe(LISBON_SUMMARY);
    expect(summaryWithKept(LISBON_SUMMARY, undefined, [keptCostEdit()], true)).toBe(LISBON_SUMMARY);
  });
});
