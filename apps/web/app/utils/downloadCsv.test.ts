import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { downloadCsv } from "./downloadCsv";

describe("downloadCsv", () => {
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  afterEach(() => {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
    vi.restoreAllMocks();
  });

  it("offers the text as a named file, then removes the link and revokes the URL", async () => {
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => {
      blob = b;
      return "blob:csv";
    });
    const revoke = vi.fn();
    URL.revokeObjectURL = revoke;
    const clicked: Array<{ href: string; download: string | null; inDocument: boolean }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({
        href: this.getAttribute("href") ?? "",
        download: this.getAttribute("download"),
        inDocument: document.body.contains(this),
      });
    });

    vi.useFakeTimers();
    try {
      downloadCsv("history.csv", "Account,Group\r\nSaver,Savings");
      expect(clicked).toEqual([{ href: "blob:csv", download: "history.csv", inDocument: true }]);
      expect(document.querySelector("a[download]")).toBeNull();
      // Revoked on the next task, not in the click's own tick.
      expect(revoke).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(revoke).toHaveBeenCalledWith("blob:csv");
    } finally {
      vi.useRealTimers();
    }
    expect(blob?.type).toBe("text/csv;charset=utf-8");
    if (!blob) {
      throw new Error("no file was offered");
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // The UTF-8 byte order mark is EF BB BF, then the text.
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe("Account,Group\r\nSaver,Savings");
  });
});
