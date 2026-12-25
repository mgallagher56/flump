import { appColours } from "@flump/tokens/app-colours";
import { wheelColour, wheelPoint } from "@flump/tokens/own-colour";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AppColourSetting } from "./AppColourSetting";
import type { AppColourSettingProps } from "./AppColourSetting";

const element = (props: AppColourSettingProps) => (
  <RolloutFeaturesContext.Provider value={["appColours", "plus"]}>
    <AppColourSetting {...props} />
  </RolloutFeaturesContext.Provider>
);
const show = (props: Partial<AppColourSettingProps> = {}) => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const all = { colour: null, hasPlus: true, onSave, ...props };
  render(element(all));
  return onSave;
};
const choice = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });

const saveOwn = () => screen.findByRole<HTMLButtonElement>("button", { name: "Use this colour" });

describe("<AppColourSetting />", () => {
  it("offers mint, five other colours and your own, and saves a named one as soon as it is picked", async () => {
    const onSave = show();
    expect(screen.getAllByRole("radio")).toHaveLength(7);
    expect(choice("Mint").checked).toBe(true);
    await userEvent.click(choice("Sky"));
    expect(onSave).toHaveBeenCalledWith({ appColour: "sky" });
    expect(screen.queryByTestId("plus-prompt")).toBeNull();
  });

  it("is tinted like the other sections with a card on Settings", () => {
    show();
    const seal = screen.getByTestId("settings-colour").querySelector("[data-tile-tone]");
    expect(seal?.getAttribute("data-tile-tone")).toBe("accent");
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
    const { strength } = wheelPoint(appColours.sky.swatch[1]);
    expect(onSave).toHaveBeenCalledWith({ appColour: wheelColour({ hue: 325, strength }) });
  });

  it("opens on the person's own colour, closes the wheel for a named one, and keeps the colour to go back to", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(element({ colour: "#d5a0d8", hasPlus: true, onSave }));
    expect(choice("Your own").checked).toBe(true);
    expect((await saveOwn()).disabled).toBe(true);
    await userEvent.click(choice("Sky"));
    expect(onSave).toHaveBeenCalledWith({ appColour: "sky" });
    rerender(element({ colour: "sky", hasPlus: true, onSave }));
    expect(screen.queryByTestId("colour-wheel")).toBeNull();
    await userEvent.click(choice("Your own"));
    await userEvent.click(await saveOwn());
    expect(onSave).toHaveBeenLastCalledWith({ appColour: "#d5a0d8" });
  });

  it("holds the other colours back without Flump Plus, and says where to get it", () => {
    show({ hasPlus: false });
    expect(choice("Mint").disabled).toBe(false);
    expect(choice("Violet").disabled).toBe(true);
    expect(choice("Your own").disabled).toBe(true);
    expect(screen.getByTestId("plus-prompt").textContent).toMatch(/part of Flump Plus/);
  });

  it("keeps the picked colour on the wheel and says so when saving it fails", async () => {
    show({ colour: "#d5a0d8", onSave: vi.fn().mockRejectedValue(new Error("no")) });
    const hue = await screen.findByRole<HTMLInputElement>("slider", { name: "Colour" });
    fireEvent.change(hue, { target: { value: "90" } });
    await userEvent.click(screen.getByRole("button", { name: "Use this colour" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not/);
    expect(hue.value).toBe("90");
  });
});
