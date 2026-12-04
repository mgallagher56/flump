/**
 * Saves CSV text as a file the browser downloads. Everything happens on the device: the text is
 * wrapped in a Blob, offered through a temporary link, and the object URL is revoked on the next
 * task (revoking in the same tick has cancelled downloads in some Safari and Firefox versions), so
 * nothing is uploaded and nothing stays in memory. A UTF-8 byte order mark leads the
 * file so spreadsheet apps read names with accents correctly.
 */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
