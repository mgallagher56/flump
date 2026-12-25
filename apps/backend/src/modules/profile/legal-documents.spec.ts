import { LegalDocumentResponse } from "@flump/api-contract";
import { legalPage } from "@flump/business-details/legal-pages";
import { describe, expect, it } from "vite-plus/test";
import { legalDocumentResponse } from "./legal-documents";

describe.each(["terms", "privacy"] as const)("legalDocumentResponse(%s)", (key) => {
  const answer = legalDocumentResponse(key);
  const lines = answer.sections.flatMap((s) => s.blocks.flatMap((b) => b.lines));

  it("matches the contract and carries the page's own newest version", () => {
    expect(LegalDocumentResponse.parse(answer)).toEqual(answer);
    const { title, version, updated } = legalPage(key);
    expect(answer).toMatchObject({ title, version, updated });
  });

  it("sends words, never the marks they are written with", () => {
    const text = lines.map((runs) => runs.map((run) => run.text).join("")).join("\n");
    expect(text.length).toBeGreaterThan(2000);
    expect(text).not.toMatch(/\*\*|\]\(/);
  });

  it("links only to a page of the site, the web or an email", () => {
    const links = lines.flat().flatMap((run) => run.link ?? []);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toMatch(/^(\/[a-z]|https:\/\/|mailto:)/);
    }
  });

  it("every link to a section of either document finds it", () => {
    const ids = new Set(
      (["terms", "privacy"] as const).flatMap((k) =>
        legalDocumentResponse(k).sections.map((s) => `/${k}#${s.id}`),
      ),
    );
    for (const { link } of lines.flat()) {
      if (link && /^\/(terms|privacy)#/.test(link)) {
        expect(ids).toContain(link);
      }
    }
  });
});
