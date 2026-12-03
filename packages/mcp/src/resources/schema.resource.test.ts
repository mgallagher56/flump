import { afterEach, describe, expect, it } from "vite-plus/test";
import { connectTestClient } from "../testing/client.js";
import type { TestHarness } from "../testing/client.js";
import { emptyUser } from "../testing/personas.js";
import { SCHEMA_DOCUMENT, SCHEMA_RESOURCE_URI } from "./schema.resource.js";

describe("schema resource", () => {
  let h: TestHarness | undefined;
  afterEach(async () => {
    await h?.close();
    h = undefined;
  });

  it("marks exactly debts, mortgages and student loans as owed", () => {
    const owed = SCHEMA_DOCUMENT.accountCategories.filter((c) => c.isLiability).map((c) => c.id);
    expect(owed).toEqual(["debt", "mortgages", "studentLoans"]);
  });

  it("explains every account category", () => {
    for (const c of SCHEMA_DOCUMENT.accountCategories) {
      expect(typeof c.meaning, c.id).toBe("string");
      expect(c.meaning.length, c.id).toBeGreaterThan(0);
    }
  });

  it("serves the dictionary as JSON", async () => {
    h = await connectTestClient(emptyUser);
    const { contents } = await h.client.readResource({ uri: SCHEMA_RESOURCE_URI });
    const first = contents[0];
    expect(first?.mimeType).toBe("application/json");
    const text = first && "text" in first ? first.text : undefined;
    expect(JSON.parse(String(text)).schemaVersion).toBe("1");
  });
});
