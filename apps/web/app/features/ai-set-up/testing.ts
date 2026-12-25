import type { FeatureKey } from "@flump/api-contract";
import {
  COMMITTED_BATCH,
  EXISTING_ACCOUNTS,
  JOINED_BATCH,
  JOINED_PREVIEW,
} from "@flump/finance-engine/imports-fixtures";
import type { AiSetUpConnection, AiSetUpProgress } from "./loadAiSetUp.server";

export const AI_SET_UP_OPEN: ReadonlyArray<FeatureKey> = [
  "accountsList",
  "aiSetUp",
  "budget",
  "connectAi",
  "debt",
  "imports",
  "plus",
];

export const CLAUDE: AiSetUpConnection = {
  id: "c0000000-0000-4000-8000-000000000001",
  clientId: "https://claude.example.test/client.json",
  clientName: "Claude",
  createdAt: "2026-12-24T10:00:00.000Z",
  status: "approved",
};

export const FRESH: AiSetUpProgress = {
  plus: false,
  dataSets: [],
  sharesDetails: false,
  apps: [],
  imports: [],
  review: null,
};

export const CONNECTED: AiSetUpProgress = {
  ...FRESH,
  plus: true,
  dataSets: ["accounts", "budget"],
  apps: [CLAUDE],
};

const NO_CHANGES = { add: 0, edit: 0, delete: 0, saved: null, skipped: null, conflicts: null };

export const OPEN_IMPORT: AiSetUpProgress["imports"][number] = {
  batchId: JOINED_BATCH.batchId,
  status: "staged",
  mode: "import",
  parts: ["accounts", "changes"],
  counts: {
    staged: 84,
    accounts: null,
    new: null,
    overwrite: null,
    unchanged: null,
    skipped: null,
    errors: 0,
    changes: NO_CHANGES,
  },
  rows: 89,
  stillArriving: true,
  validationErrors: [],
  changeErrors: [],
  skippedManual: [],
  revert: null,
  backToDraft: [],
  createdAt: "2026-12-24T10:00:00.000Z",
  expiresAt: "2026-12-31T10:00:00.000Z",
  committedAt: null,
  revertedAt: null,
  discardedAt: null,
  holds: { accounts: ["Current account"], accountCount: 5, from: "2025-01", to: "2026-12" },
  changeKinds: [],
};

export const SAVED_IMPORT: AiSetUpProgress["imports"][number] = {
  ...OPEN_IMPORT,
  status: "committed",
  stillArriving: false,
  committedAt: COMMITTED_BATCH.committedAt,
  counts: {
    ...OPEN_IMPORT.counts,
    accounts: 5,
    new: 118,
    overwrite: 2,
    changes: { ...NO_CHANGES, saved: 14 },
  },
};

export const ARRIVING: AiSetUpProgress = { ...CONNECTED, imports: [OPEN_IMPORT] };

export const TO_CHECK: AiSetUpProgress = {
  ...CONNECTED,
  imports: [{ ...OPEN_IMPORT, stillArriving: false }],
  review: {
    batch: JOINED_BATCH,
    initialPreview: JOINED_PREVIEW,
    existingAccounts: EXISTING_ACCOUNTS,
    nextId: null,
  },
};

export const SAVED: AiSetUpProgress = { ...CONNECTED, imports: [SAVED_IMPORT] };
