import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { FC } from "react";
import { describe, expect, it } from "vite-plus/test";
import { ReceiptField } from "./ReceiptField";
import { useReceiptFocus } from "./useReceiptFocus";

const Demo: FC<{ error?: string }> = ({ error }) => {
  const [filename, setFilename] = useState<string | null>(null);
  const focusReceipt = useReceiptFocus("demo", filename);
  return (
    <ReceiptField
      busy={false}
      error={error}
      filename={filename}
      idPrefix="demo"
      label="Receipt"
      mimeType={null}
      preparing={false}
      onFile={(e) => {
        focusReceipt("remove");
        setFilename(e.target.files?.[0]?.name ?? null);
      }}
      onRemove={() => {
        focusReceipt("upload");
        setFilename(null);
      }}
    />
  );
};
const FILE = new File(["%PDF"], "bill.pdf", { type: "application/pdf" });

describe("<ReceiptField />", () => {
  it("keeps the keyboard's place as a file is chosen and removed", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.upload(screen.getByLabelText("Upload a file"), FILE);
    expect(screen.getByText("bill.pdf")).toBeDefined();
    const remove = screen.getByRole("button", { name: "Remove receipt" });
    expect(document.activeElement).toBe(remove);
    await user.click(remove);
    expect(document.activeElement).toBe(screen.getByLabelText("Upload a file"));
  });

  it("reads a refusal out with both ways to add a file", () => {
    render(<Demo error="Too big." />);
    expect(screen.getByRole("alert").textContent).toBe("Too big.");
    for (const name of ["Upload a file", "Take a photo"]) {
      const input = screen.getByLabelText(name);
      expect(input.getAttribute("aria-describedby")).toBe("demo-label demo-error");
      expect(input.getAttribute("aria-invalid")).toBe("true");
    }
  });
});
