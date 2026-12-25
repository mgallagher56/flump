import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AppColourSetting } from "./AppColourSetting";
import type { AppColourSettingProps } from "./AppColourSetting";

const show = (props: Partial<AppColourSettingProps> = {}) => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const all = { colour: null, hasPlus: true, onSave, ...props };
  render(
    <RolloutFeaturesContext.Provider value={["appColours", "plus"]}>
      <AppColourSetting {...all} />
    </RolloutFeaturesContext.Provider>,
  );
  return onSave;
};
const choice = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });

describe("<AppColourSetting />", () => {
  it("offers mint and the five other colours, and saves one as soon as it is picked", async () => {
    const onSave = show();
    expect(screen.getAllByRole("radio")).toHaveLength(6);
    expect(choice("Mint").checked).toBe(true);
    await userEvent.click(choice("Sky"));
    expect(onSave).toHaveBeenCalledWith({ appColour: "sky" });
    expect(screen.queryByTestId("plus-prompt")).toBeNull();
  });

  it("goes back to mint by saving no colour", async () => {
    const onSave = show({ colour: "rose" });
    expect(choice("Rose").checked).toBe(true);
    await userEvent.click(choice("Mint"));
    expect(onSave).toHaveBeenCalledWith({ appColour: null });
  });

  it("goes back and says so when the save fails", async () => {
    show({ onSave: vi.fn().mockRejectedValue(new Error("no")) });
    await userEvent.click(choice("Honey"));
    await waitFor(() => expect(choice("Mint").checked).toBe(true));
    expect(screen.getByRole("alert").textContent).toMatch(/could not/);
  });

  it("holds the other colours back without Flump Plus, and says where to get it", () => {
    show({ hasPlus: false });
    expect(choice("Mint").disabled).toBe(false);
    expect(choice("Violet").disabled).toBe(true);
    expect(screen.getByTestId("plus-prompt").textContent).toMatch(/part of Flump Plus/);
  });
});
