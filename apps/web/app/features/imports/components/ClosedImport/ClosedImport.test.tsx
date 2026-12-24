import {
  CHANGE_EXPIRED_BATCH,
  DISCARDED_BATCH,
  EXPIRED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ClosedImport } from "./ClosedImport";
import type { ClosedImportProps } from "./ClosedImport";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderClosed = (props: ClosedImportProps) =>
  render(
    <MemoryRouter>
      <ClosedImport {...props} />
    </MemoryRouter>,
  );

describe("ClosedImport", () => {
  it.each([
    [EXPIRED_BATCH, "Review import", "This import has expired"],
    [CHANGE_EXPIRED_BATCH, "Review changes", "These changes have expired"],
    [DISCARDED_BATCH, "Review import", "You discarded this import"],
  ])("says what became of it, and leaves the focus alone on opening", (batch, title, words) => {
    renderClosed({ batch });
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeDefined();
    expect(screen.getByText(words)).toBeDefined();
    expect(document.activeElement).toBe(document.body);
  });

  it("takes the focus when it closed under the person", () => {
    renderClosed({ batch: DISCARDED_BATCH, isJustClosed: true });
    expect(document.activeElement?.textContent).toContain("You discarded this import");
  });
});
