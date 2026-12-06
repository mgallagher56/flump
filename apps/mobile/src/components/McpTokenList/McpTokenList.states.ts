import type { McpTokenItem } from "../../data/mcpTokens";
import type { McpTokenListProps } from "./McpTokenList";

// Runtime-constructed masked prefix so scanners never mistake a sample for a key.
const samplePrefix = (ch: string) =>
  ["flump", "pat", `${ch.repeat(4)}...${ch.repeat(4)}`].join("_");
const onDisconnect = () => undefined;

const ACTIVE_TOKEN: McpTokenItem = {
  id: "00000000-0000-4000-8000-000000000718",
  name: "Claude Desktop",
  tokenPrefix: samplePrefix("a"),
  scopes: ["mcp:read:anonymized", "write:stage"],
  anonymizeInstitutions: true,
  expiresAt: "2027-02-11T10:00:00.000Z",
  lastUsedAt: "2026-11-09T14:30:00.000Z",
  totalToolCalls: 1234,
  createdAt: "2026-11-01T00:00:00.000Z",
  isRevoked: false,
  isExpired: false,
};

const REVOKED_TOKEN: McpTokenItem = {
  id: "00000000-0000-4000-8000-000000000719",
  name: "Old laptop",
  tokenPrefix: samplePrefix("b"),
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: true,
  expiresAt: null,
  lastUsedAt: null,
  totalToolCalls: 1,
  createdAt: "2026-10-01T00:00:00.000Z",
  isRevoked: true,
  isExpired: false,
};

const EXPIRED_TOKEN: McpTokenItem = {
  id: "00000000-0000-4000-8000-000000000720",
  name: "Stale client",
  tokenPrefix: samplePrefix("c"),
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: false,
  expiresAt: "2026-10-15T00:00:00.000Z",
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-09-01T00:00:00.000Z",
  isRevoked: false,
  isExpired: true,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mcpTokenListStates = {
  empty: { tokens: [], onDisconnect },
  mixed: { tokens: [ACTIVE_TOKEN, REVOKED_TOKEN, EXPIRED_TOKEN], onDisconnect },
} satisfies Record<string, McpTokenListProps>;
