import { describe, expect, it } from "vite-plus/test";
import { routes } from "../manifest.js";
import { WorkspaceResponse } from "./workspace.js";

const page = { items: [], nextCursor: null };

describe("WorkspaceResponse (GET /workspace)", () => {
  it("is the response the workspace route declares, for the signed-in user", () => {
    expect(routes.workspace.get.response).toBe(WorkspaceResponse);
    expect(routes.workspace.get).toMatchObject({ method: "GET", auth: "user", ownership: "user" });
  });

  it("needs every list's next cursor, a list route cursor or null, so a short list is never silent", () => {
    expect(WorkspaceResponse.shape.accounts.safeParse(page).success).toBe(true);
    expect(WorkspaceResponse.shape.accounts.safeParse({ items: [] }).success).toBe(false);
    expect(
      WorkspaceResponse.shape.budgetEntries.safeParse({ items: [], nextCursor: "eyJ0IjoxfQ" })
        .success,
    ).toBe(true);
    expect(
      WorkspaceResponse.shape.taxRecords.safeParse({ items: [], nextCursor: "not a cursor!" })
        .success,
    ).toBe(false);
  });

  it("refuses a field the contract does not list", () => {
    expect(WorkspaceResponse.shape.accounts.safeParse({ ...page, total: 3 }).success).toBe(false);
  });
});
