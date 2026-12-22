import type { FeatureKey } from "@flump/api-contract";
import { isMcpUserAllowed, readMcpAccessConfig } from "../auth/mcp-access";
import { isAskEnvEnabled } from "../config/ask.config";
import { isBankConnectionAllowed } from "../config/bank-connections.access";
import { isHouseholdEnabled } from "../config/household-gate";
import { isReceiptReadingEnvEnabled } from "../config/receipt-reading.config";

type Env = Record<string, string | undefined>;

/**
 * The older switches, kept as a ceiling over the rollout flags (12 Dec 2026). Each one is a launch
 * lock with its own rule (a boot guard, a law check, an owner allow-list), so a flag can narrow
 * who sees the area but never open it past its switch:
 * - `bankSync`: BANK_CONNECTIONS_ENABLED and its allow-list (bank-connections.access.ts), closed in
 *   production until the bank launch gate passes.
 * - `household`: HOUSEHOLD_ENABLED, off until the three launch conditions (household-gate.ts).
 * - `connectAi` and `imports`: the MCP allow-list and MCP_OPEN_ACCESS (mcp-access.ts). Imports
 *   shared that allow-list before the flags (its own guard, now replaced by the flag).
 * - `ask`: ASK_ENABLED, and an ANTHROPIC_API_KEY to call the model with (ask.config.ts).
 * - `receiptReading`: RECEIPT_READING_ENABLED, and an ANTHROPIC_API_KEY (receipt-reading.config.ts).
 * Every other area has no switch of its own.
 */
export function envAllows(key: FeatureKey, env: Env, userId: string): boolean {
  switch (key) {
    case "bankSync":
      return isBankConnectionAllowed(env, userId);
    case "household":
      return isHouseholdEnabled(env);
    case "ask":
      return isAskEnvEnabled(env);
    case "receiptReading":
      return isReceiptReadingEnvEnabled(env);
    case "connectAi":
    case "imports":
      return isMcpUserAllowed(readMcpAccessConfig(env), userId);
    default:
      return true;
  }
}

/**
 * Whether an area's older switch is open to everyone, for the public list (GET /features/public):
 * the ceiling as it stands for a caller on no allow-list. An allow-list only adds people, so an
 * area open to its allow-list alone is not open to everyone.
 * - `bankSync`: BANK_CONNECTIONS_ENABLED on (or unset outside production), closed in production
 *   until the bank launch gate passes.
 * - `household`: HOUSEHOLD_ENABLED.
 * - `ask`: ASK_ENABLED with an ANTHROPIC_API_KEY.
 * - `receiptReading`: RECEIPT_READING_ENABLED with an ANTHROPIC_API_KEY.
 * - `connectAi` and `imports`: MCP_OPEN_ACCESS on (or unset outside production-like hosts).
 */
export function envAllowsEveryone(key: FeatureKey, env: Env): boolean {
  switch (key) {
    case "bankSync":
      return isBankConnectionAllowed(env, undefined);
    case "household":
      return isHouseholdEnabled(env);
    case "ask":
      return isAskEnvEnabled(env);
    case "receiptReading":
      return isReceiptReadingEnvEnabled(env);
    case "connectAi": {
      // The MCP kill switch too: with it off every MCP call answers 503, so the area is not open.
      const config = readMcpAccessConfig(env);
      return config.enabled && isMcpUserAllowed(config, undefined);
    }
    case "imports":
      return isMcpUserAllowed(readMcpAccessConfig(env), undefined);
    default:
      return true;
  }
}
