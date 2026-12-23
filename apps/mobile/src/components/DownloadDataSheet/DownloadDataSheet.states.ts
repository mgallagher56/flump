import type { DownloadDataSheetProps } from "./DownloadDataSheet";

const noop = () => undefined;
const base = { visible: true, onClose: noop, onDownload: noop } as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const downloadDataSheetStates = {
  idle: { ...base, state: "idle" },
  preparing: { ...base, state: "pending", format: "csv" },
  shared: { ...base, state: "shared" },
  failed: { ...base, state: "failed" },
} satisfies Record<string, DownloadDataSheetProps>;
