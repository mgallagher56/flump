import { COMMITTED_BATCH, STAGED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { savedCounts, setUpImports } from "./setUpImports";

describe("setUpImports", () => {
  it("counts an import as done from the moment it is saved here", () => {
    const [batch] = setUpImports([STAGED_BATCH], { [STAGED_BATCH.batchId]: "committed" });
    expect(batch?.status).toBe("committed");
    expect(setUpImports([STAGED_BATCH], {})[0]?.status).toBe("staged");
    expect(setUpImports([COMMITTED_BATCH], { [STAGED_BATCH.batchId]: "expired" })[0]?.status).toBe(
      "committed",
    );
  });
});

describe("savedCounts", () => {
  it("adds up what was written, and says nothing until the server has counted it", () => {
    // 3 new and 1 replaced balance: 4.
    expect(savedCounts(setUpImports([COMMITTED_BATCH], {}))).toEqual({
      accounts: 0,
      balances: 4,
      other: 0,
    });
    const done = { [STAGED_BATCH.batchId]: "committed" } as const;
    expect(savedCounts(setUpImports([STAGED_BATCH], done))).toBeNull();
    expect(savedCounts([])).toBeNull();
  });
});
