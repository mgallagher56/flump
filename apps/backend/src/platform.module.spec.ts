import { describe, expect, it } from "vite-plus/test";
import { SAMPLE_SETTINGS } from "../sample/sample.module";
import { PlatformModule } from "./platform.module";

const start = (changes: Partial<typeof SAMPLE_SETTINGS>) => () =>
  PlatformModule.forRoot({ ...SAMPLE_SETTINGS, ...changes });

describe("PlatformModule.forRoot", () => {
  it("starts a product that hands over every shared part", () => {
    expect(PlatformModule.forRoot(SAMPLE_SETTINGS).module).toBe(PlatformModule);
  });

  it("names a shared route, table or clean-up rule that the product left out", () => {
    const { routes, userData, retention } = SAMPLE_SETTINGS;
    const without = {
      ...SAMPLE_SETTINGS,
      routes: { ...routes, all: routes.all.filter((r) => r.path !== "feedback") },
      userData: { ...userData, tables: userData.tables.filter((t) => t.key !== "consents") },
      retention: retention.filter((p) => p.name !== "mcp_tokens_closed"),
    };
    expect(() => PlatformModule.forRoot(without)).toThrow(
      "The product leaves something out: route POST feedback, user data consents, retention policy mcp_tokens_closed",
    );
  });

  it("names a route its request checks would miss, and a table missing from the download", () => {
    const { routes, userData } = SAMPLE_SETTINGS;
    const groups = routes.groups.filter((group) => group !== "tasks");
    expect(start({ routes: { ...routes, groups } })).toThrow("request checks for POST tasks");
    expect(start({ routes: { ...routes, find: () => undefined } })).toThrow(
      "request checks for GET tasks",
    );
    const exported = { ...userData.export, sections: ["tasks"] };
    expect(start({ userData: { ...userData, export: exported } })).toThrow(
      "export section consents",
    );
  });
});
