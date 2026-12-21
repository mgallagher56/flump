import { BackendError } from "@flump/api-client";
import { etagFor } from "@flump/api-contract";
import { fakeApi, fakePage } from "./fakeApi";
import {
  approveMcpConnection,
  isApprovalNeedsData,
  isStaleConnectionChange,
  listMcpConnections,
  revokeMcpConnection,
  setMcpConnectionProposals,
} from "./mcpConnections";
import type { McpConnection } from "./mcpConnections";

const ID = "00000000-0000-4000-8000-000000000801";
const AT = "2026-12-21T09:00:00.123Z";
const row = (over: Partial<McpConnection> = {}): McpConnection => ({
  id: ID,
  clientId: "https://claude.example/c.json",
  clientName: "claude.example",
  status: "pending",
  allowProposals: false,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-12-21T09:00:00.000Z",
  approvedAt: null,
  revokedAt: null,
  updatedAt: AT,
  ...over,
});

describe("mcpConnections data door", () => {
  it("lists connected apps across cursor pages", async () => {
    let calls = 0;
    const api = fakeApi({
      "GET /mcp-connections": () => {
        calls += 1;
        return calls === 1
          ? fakePage([row()], "next-1")
          : fakePage([row({ id: "00000000-0000-4000-8000-000000000802" })], null);
      },
    });
    await expect(listMcpConnections(api.client)).resolves.toHaveLength(2);
    expect(api.calls).toEqual([
      { method: "GET", path: "/mcp-connections", body: undefined },
      { method: "GET", path: "/mcp-connections", body: { cursor: "next-1" } },
    ]);
  });

  it("approves with an empty body", async () => {
    const api = fakeApi({
      [`POST /mcp-connections/${ID}/approve`]: () => row({ status: "approved" }),
    });
    await expect(approveMcpConnection(api.client, ID)).resolves.toMatchObject({
      status: "approved",
    });
    expect(api.calls[0]).toMatchObject({ method: "POST", body: {} });
  });

  it("sends the proposals switch with the version read as If-Match", async () => {
    const api = fakeApi({
      [`PATCH /mcp-connections/${ID}`]: () => row({ status: "approved", allowProposals: true }),
    });
    await setMcpConnectionProposals(api.client, { id: ID, updatedAt: AT }, true);
    expect(api.calls).toEqual([
      {
        method: "PATCH",
        path: `/mcp-connections/${ID}`,
        body: { allowProposals: true },
        ifMatch: etagFor(AT),
      },
    ]);
  });

  it("disconnects with DELETE", async () => {
    const api = fakeApi({ [`DELETE /mcp-connections/${ID}`]: () => ({ success: true }) });
    await revokeMcpConnection(api.client, ID);
    expect(api.calls[0]).toMatchObject({ method: "DELETE", path: `/mcp-connections/${ID}` });
  });

  it("names the refusals: nothing shared, and changed somewhere else", () => {
    const needsData = new BackendError("client", "/mcp-connections", 409);
    needsData.code = "ai_data_access_required";
    expect(isApprovalNeedsData(needsData)).toBe(true);
    expect(isApprovalNeedsData(new BackendError("client", "/mcp-connections", 409))).toBe(false);
    expect(isStaleConnectionChange(new BackendError("client", "/mcp-connections", 412))).toBe(true);
    expect(isStaleConnectionChange(new BackendError("server", "/mcp-connections", 500))).toBe(
      false,
    );
  });
});
