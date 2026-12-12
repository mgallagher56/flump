import type { FeatureKey } from "@flump/api-contract";
import { isMcpUserAllowed, readMcpAccessConfig } from "../auth/mcp-access";
import { isBankConnectionAllowed } from "../config/bank-connections.access";
import { isHouseholdEnabled } from "../config/household-gate";

type Env = Record<string, string | undefined>;

/**
 * The older switches, kept as a ceiling over the rollout flags (12 Dec 2026). Each one is a launch
 * lock with its own rule (a boot guard, a law check, an owner allow-list), so a flag can narrow
 * who sees the area but never open it past its switch:
 * - `bankSync`: BANK_CONNECTIONS_ENABLED and its allow-list (bank-connections.access.ts).
 * - `household`: HOUSEHOLD_ENABLED, off until the three launch conditions (household-gate.ts).
 * - `connectAi` and `imports`: the MCP allow-list and MCP_OPEN_ACCESS (mcp-access.ts). Imports
 *   shared that allow-list before the flags (its own guard, now replaced by the flag).
 * Every other area has no switch of its own.
 */
export function envAllows(key: FeatureKey, env: Env, userId: string): boolean {
  switch (key) {
    case "bankSync":
      return isBankConnectionAllowed(env, userId);
    case "household":
      return isHouseholdEnabled(env);
    case "connectAi":
    case "imports":
      return isMcpUserAllowed(readMcpAccessConfig(env), userId);
    default:
      return true;
  }
}
