import { buildInvoicesCsvExport } from "@flump/finance-engine/invoicing";
import { MEMORY_CACHE, memoryCsvShare } from "../testing/memoryCsvShare";
import { EXPORT_FOLDER } from "./exportData";
import { shareCsvExport } from "./invoicingExport";

const FOLDER = `${MEMORY_CACHE}${EXPORT_FOLDER}/`;
const ARTIFACT = buildInvoicesCsvExport([], "2026-11-21");

describe("shareCsvExport (E12 S23 PR D)", () => {
  it("writes the engine's CSV to the exports folder, shares it, and deletes it when the sheet closes", async () => {
    const { deps, files, shared } = memoryCsvShare();
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("shared");
    expect(deps.files.makeDirectory).toHaveBeenCalledWith(FOLDER);
    expect(shared).toEqual([
      {
        uri: `${FOLDER}invoices-2026-11-21.csv`,
        // A byte order mark first, as web's download, so spreadsheet apps read accents.
        text: `\uFEFF${ARTIFACT.content}`,
        options: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
      },
    ]);
    expect(files.size).toBe(0);
  });

  it("deletes the file when the share sheet fails, and says it failed", async () => {
    const { deps, files } = memoryCsvShare();
    deps.share.share = jest.fn(async () => {
      throw new Error("sheet refused");
    });
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("failed");
    expect(files.size).toBe(0);
  });

  it("deletes the file when no share sheet is available", async () => {
    const { deps, files, shared } = memoryCsvShare({ available: false });
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("failed");
    expect(shared).toEqual([]);
    expect(files.size).toBe(0);
  });

  it("fails without sharing when the file cannot be written", async () => {
    const { deps, shared } = memoryCsvShare({ writeFails: true });
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("failed");
    expect(shared).toEqual([]);
    expect(deps.files.remove).toHaveBeenCalledWith(`${FOLDER}invoices-2026-11-21.csv`);
  });

  it("writes nothing off a phone, or for a name the engine would not make", async () => {
    const offPhone = memoryCsvShare();
    expect(
      await shareCsvExport(
        { ...offPhone.deps, files: { ...offPhone.deps.files, cacheDirectory: null } },
        ARTIFACT,
      ),
    ).toBe("failed");
    expect(offPhone.deps.files.writeText).not.toHaveBeenCalled();

    const badName = memoryCsvShare();
    expect(await shareCsvExport(badName.deps, { fileName: "../escape.csv", content: "a" })).toBe(
      "failed",
    );
    expect(badName.deps.files.writeText).not.toHaveBeenCalled();
  });
});
