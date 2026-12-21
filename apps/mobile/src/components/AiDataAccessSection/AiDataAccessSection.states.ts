import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataAccessSectionProps } from "./AiDataAccessSection";

const noop = () => undefined;
const save = async () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const aiDataAccessSectionStates = {
  /** Nobody has chosen yet: everything off, names hidden. */
  nothingShared: {
    access: { dataSets: [], showPersonalDetails: false, version: 0, updatedAt: null },
    status: "ready",
    offeredSets: AI_DATA_SETS,
    onSave: save,
    onReload: noop,
  },
  /** Three sets shared, names and details shown. */
  someShared: {
    access: {
      dataSets: ["accounts", "budget", "workLog"],
      showPersonalDetails: true,
      version: 3,
      updatedAt: "2026-12-20T10:00:00.000Z",
    },
    status: "ready",
    offeredSets: AI_DATA_SETS,
    onSave: save,
    onReload: noop,
  },
  /** Only the sets with no area open: debt was shared earlier and is kept, not shown. */
  areasClosed: {
    access: { dataSets: ["debt"], showPersonalDetails: false, version: 1, updatedAt: null },
    status: "ready",
    offeredSets: ["accounts", "profile"],
    onSave: save,
    onReload: noop,
  },
  loading: {
    access: null,
    status: "loading",
    offeredSets: AI_DATA_SETS,
    onSave: save,
    onReload: noop,
  },
  loadFailed: {
    access: null,
    status: "failed",
    offeredSets: AI_DATA_SETS,
    onSave: save,
    onReload: noop,
  },
} satisfies Record<string, AiDataAccessSectionProps>;
