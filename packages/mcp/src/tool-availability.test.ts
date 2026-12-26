import { afterEach, describe, expect, it } from "vite-plus/test";
import type { VerifiedToken } from "./auth/token-verifier.js";
import { FLUMP_TOOLS } from "./server.js";
import { connectTestClient, TEST_TOKEN } from "./testing/client.js";
import type { TestHarness } from "./testing/client.js";
import { emptyUser } from "./testing/personas.js";

/** The tools built on Flump's UK rules, written out so a change to the list is seen here. */
const UK_TOOLS = new Set([
  "list_tax_records",
  "get_tax_year_position",
  "get_retirement_picture",
  "list_hours_log",
  "get_tax_allowances",
]);

// Every tool that reads the retirement plan, as a host hiding retirement would hide
// them: the schema resource must then carry no trace of retirement at all.
const HIDDEN = new Set(["get_retirement_picture", "get_profile_and_plan"]);
const FULL: VerifiedToken = { ...TEST_TOKEN, scopes: ["mcp:read:full"] };
/** The import prompts need the scope that suggests changes as well. */
const FULL_AND_STAGE: VerifiedToken = { ...TEST_TOKEN, scopes: ["mcp:read:full", "write:stage"] };

const callText = async (h: TestHarness, name: string) => {
  const res = await h.client.callTool({ name, arguments: {} });
  const content = res.content as Array<{ text?: string }>;
  return { isError: res.isError === true, text: content[0]?.text ?? "" };
};

const schemaTools = async (h: TestHarness) => {
  const res = await h.client.readResource({ uri: "flump://schema" });
  const doc = JSON.parse((res.contents[0] as { text: string }).text) as {
    tools: Record<string, string>;
  };
  return Object.keys(doc.tools).sort();
};

describe("ukRules: the tools built on UK rules", () => {
  let h: TestHarness | undefined;
  afterEach(async () => {
    await h?.close();
    h = undefined;
  });

  it("are left out, with nothing else, where the rules do not apply", async () => {
    h = await connectTestClient(emptyUser, { token: FULL, ukRules: false });
    const names = (await h.client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(
      FLUMP_TOOLS.map((t) => t.name)
        .filter((n) => !UK_TOOLS.has(n))
        .sort(),
    );
    expect(await schemaTools(h)).toEqual(names);
    expect((await callText(h, "get_tax_year_position")).isError).toBe(true);
  });

  it("are not named by the prompts or the data dictionary either", async () => {
    h = await connectTestClient(emptyUser, { token: FULL_AND_STAGE, ukRules: false });
    const { prompts } = await h.client.listPrompts();
    const names = prompts.map((p) => p.name);
    expect(names).toContain("set-up-from-spreadsheet");
    const texts = await Promise.all(
      names.map(async (name) => JSON.stringify(await h?.client.getPrompt({ name }))),
    );
    const { resources } = await h.client.listResources();
    const dictionary = await h.client.readResource({ uri: "flump://schema" });
    for (const text of [
      JSON.stringify(prompts),
      ...texts,
      JSON.stringify(resources),
      JSON.stringify(dictionary),
    ]) {
      expect(text).not.toMatch(
        /Self Assessment|tax[ -]record|tax_|tax year|\bISAs?\b|State Pension|hours log|pay_hours_entry|\bUK\b/i,
      );
    }
  });

  it("are described in the UK by the set-up prompt and the data dictionary", async () => {
    h = await connectTestClient(emptyUser, { token: FULL_AND_STAGE, ukRules: true });
    const setUp = await h.client.getPrompt({ name: "set-up-from-spreadsheet" });
    expect(JSON.stringify(setUp)).toContain("Self Assessment records (tax_record);");
    const dictionary = await h.client.readResource({ uri: "flump://schema" });
    expect(JSON.stringify(dictionary)).toContain("UK tax years run 6 April to 5 April");
  });

  it("are listed in the UK", async () => {
    h = await connectTestClient(emptyUser, { token: FULL, ukRules: true });
    const names = (await h.client.listTools()).tools.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining([...UK_TOOLS]));
  });
});

describe("isToolAvailable: the host hides tools per caller", () => {
  let h: TestHarness | undefined;
  afterEach(async () => {
    await h?.close();
    h = undefined;
  });

  it("keeps every tool when the option is absent", async () => {
    h = await connectTestClient(emptyUser, { token: FULL });
    const names = (await h.client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(FLUMP_TOOLS.map((t) => t.name).sort());
    expect(await schemaTools(h)).toEqual(names);
  });

  it("leaves rejected tools out of tools/list and the schema resource", async () => {
    h = await connectTestClient(emptyUser, {
      token: FULL,
      isToolAvailable: (name) => !HIDDEN.has(name),
    });
    const names = (await h.client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(
      FLUMP_TOOLS.map((t) => t.name)
        .filter((n) => !HIDDEN.has(n))
        .sort(),
    );
    expect(await schemaTools(h)).toEqual(names);
    const schemaText = JSON.stringify(
      (await h.client.readResource({ uri: "flump://schema" })).contents,
    );
    expect(schemaText).not.toMatch(/retirement/i);
  });

  it("answers a call to a hidden tool exactly as a call to a tool that does not exist", async () => {
    h = await connectTestClient(emptyUser, {
      token: FULL,
      isToolAvailable: (name) => !HIDDEN.has(name),
    });
    const unknown = await callText(h, "no_such_tool");
    expect(unknown.isError).toBe(true);
    for (const name of HIDDEN) {
      const hidden = await callText(h, name);
      expect(hidden.isError).toBe(true);
      expect(hidden.text.replace(name, "X")).toBe(unknown.text.replace("no_such_tool", "X"));
    }
  });
});
