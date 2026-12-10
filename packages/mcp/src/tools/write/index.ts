import type { DefinedFlumpTool } from "../../define-tool.js";
import { getImportStatus } from "./getImportStatus.js";
import { stageChanges } from "./stageChanges.js";
import { stageImport } from "./stageImport.js";

/**
 * Write tools (E17 re-plan PR D, change-set spec PR C), behind the opt-in `write:stage` scope.
 * They stage an import batch or a change set and read it back; there is deliberately no tool that
 * commits, reverts or deletes. Only the user saves staged rows, in Flump.
 */
export const WRITE_TOOLS: ReadonlyArray<DefinedFlumpTool> = [
  stageImport,
  stageChanges,
  getImportStatus,
];
