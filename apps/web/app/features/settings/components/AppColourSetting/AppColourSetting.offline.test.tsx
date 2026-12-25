import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AppColourSetting } from "./AppColourSetting";

const connection = vi.hoisted(() => ({ lost: true }));
vi.mock("~/features/settings/components/OwnColourPicker/OwnColourPicker", () => ({
  get OwnColourPicker() {
    if (connection.lost) {
      throw new Error("Failed to fetch dynamically imported module");
    }
    return () => <p>The wheel</p>;
  },
}));

it("says when the wheel does not load, and opens it on another try", async () => {
  render(
    <RolloutFeaturesContext.Provider value={["appColours", "plus"]}>
      <AppColourSetting colour="#d5a0d8" hasPlus onSave={vi.fn()} />
    </RolloutFeaturesContext.Provider>,
  );
  expect((await screen.findByRole("alert")).textContent).toMatch(/could not open the colour wheel/);
  connection.lost = false;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("The wheel")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
