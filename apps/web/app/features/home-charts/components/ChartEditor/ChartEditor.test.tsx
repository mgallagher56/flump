import { newHomeChart } from "@flump/api-contract";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import { ChartEditor } from "./ChartEditor";
import type { ChartEditorProps } from "./ChartEditor";

const show = (props: Partial<ChartEditorProps> = {}) => {
  const onSave = vi.fn(async () => true);
  const onOpenChange = vi.fn();
  render(
    <ChartEditor
      isNew
      open
      chart={newHomeChart("steps", "s")}
      data={exampleHomeCharts()}
      returnFocusTo={() => null}
      onOpenChange={onOpenChange}
      onSave={onSave}
      {...props}
    />,
    { wrapper: withRootLoader({ features: ["homeCharts"] }) },
  );
  return { onSave, onOpenChange, user: userEvent.setup() };
};

describe("ChartEditor", () => {
  it("saves the choices made and closes", async () => {
    const { user, onSave, onOpenChange } = show();
    await user.click(screen.getByRole("checkbox", { name: "Property" }));
    await user.click(screen.getByRole("radio", { name: "Table" }));
    await user.click(screen.getByRole("button", { name: "Add to Home" }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: "s", leftOut: ["property"], view: "table" }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("follows each choice in the preview", async () => {
    const { user } = show();
    await user.click(screen.getByRole("checkbox", { name: "Property" }));
    expect(screen.getByRole("figure").textContent).toContain("Property is left out.");
  });

  it("changes nothing when cancelled", async () => {
    const { user, onSave, onOpenChange } = show({ isNew: false });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("opens on single accounts when the chart leaves one out", () => {
    show({ chart: { ...newHomeChart("steps", "s"), leftOut: ["loan"] } });
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Car loan" }).checked).toBe(
      false,
    );
  });
});
