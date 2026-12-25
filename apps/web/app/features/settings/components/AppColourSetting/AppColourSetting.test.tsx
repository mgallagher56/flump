import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  it("offers mint, five other colours and your own, and saves a named one as soon as it is picked", async () => {
    const onSave = show();
    expect(screen.getAllByRole("radio")).toHaveLength(7);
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
    await userEvent.click(choice("Orchid"));
    await waitFor(() => expect(choice("Mint").checked).toBe(true));
    expect(screen.getByRole("alert").textContent).toMatch(/could not/);
  });

  it("opens the wheel for your own colour, and saves it only from its button", async () => {
    const onSave = show({ colour: "sky" });
    expect(screen.queryByTestId("colour-wheel")).toBeNull();
    await userEvent.click(choice("Your own"));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(await screen.findByRole("slider", { name: "Colour" }), {
      target: { value: "325" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Use this colour" }));
    expect(onSave).toHaveBeenCalledWith({ appColour: expect.stringMatching(/^#[0-9a-f]{6}$/) });
  });

  it("opens on the person's own colour, and closes the wheel for a named one", async () => {
    const onSave = show({ colour: "#d5a0d8" });
    expect(choice("Your own").checked).toBe(true);
    const save = await screen.findByRole<HTMLButtonElement>("button", { name: "Use this colour" });
    expect(save.disabled).toBe(true);
    await userEvent.click(choice("Sky"));
    expect(onSave).toHaveBeenCalledWith({ appColour: "sky" });
  });

  it("holds the other colours back without Flump Plus, and says where to get it", () => {
    show({ hasPlus: false });
    expect(choice("Mint").disabled).toBe(false);
    expect(choice("Violet").disabled).toBe(true);
    expect(choice("Your own").disabled).toBe(true);
    expect(screen.getByTestId("plus-prompt").textContent).toMatch(/part of Flump Plus/);
  });
});
