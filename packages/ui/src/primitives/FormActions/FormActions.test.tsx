import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { FormActions } from "./FormActions";

describe("FormActions", () => {
  it("keeps the main actions together in reading order, primary last", () => {
    const { container } = render(
      <FormActions>
        <button type="button">Cancel</button>
        <button type="submit">Save changes</button>
      </FormActions>,
    );
    const main = container.querySelector("[data-form-actions-main]");
    expect(Array.from(main?.children ?? []).map((el) => el.textContent)).toEqual([
      "Cancel",
      "Save changes",
    ]);
    expect(container.querySelector("[data-form-actions-leading]")).toBeNull();
  });

  it("puts a leading action in its own group, before the main group", () => {
    const { container } = render(
      <FormActions leading={<button type="button">Delete pot</button>}>
        <button type="button">Cancel</button>
        <button type="submit">Save changes</button>
      </FormActions>,
    );
    const root = container.querySelector("[data-form-actions]");
    const groups = Array.from(root?.children ?? []);
    expect(groups.map((el) => el.textContent)).toEqual(["Delete pot", "CancelSave changes"]);
    expect(groups[0]?.hasAttribute("data-form-actions-leading")).toBe(true);
    expect(groups[1]?.hasAttribute("data-form-actions-main")).toBe(true);
  });

  it("adds the caller's class to the root", () => {
    const { container } = render(
      <FormActions className="caller-class">
        <button type="submit">Add pot</button>
      </FormActions>,
    );
    expect(container.querySelector("[data-form-actions]")?.classList.contains("caller-class")).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Add pot" })).toBeTruthy();
  });
});
