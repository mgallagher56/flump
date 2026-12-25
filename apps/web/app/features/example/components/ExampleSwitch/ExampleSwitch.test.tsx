import { exampleDetails } from "@flump/example/details";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { ExampleSwitch } from "./ExampleSwitch";

const show = () => {
  const onPick = vi.fn();
  render(
    <ExampleSwitch
      chosen="mortgage"
      details={exampleDetails("mortgage")}
      offered={["renting", "mortgage"]}
      onPick={onPick}
    />,
  );
  return { onPick, chosen: screen.getByRole("button", { name: "Mortgage" }) };
};
const details = () => screen.queryByRole("heading", { name: "Employed with a mortgage" });

it("opens the chosen example's figures, and closes them on a second press", () => {
  const { onPick, chosen } = show();
  expect(chosen.getAttribute("aria-current")).toBe("true");
  expect(details()).toBeNull();
  fireEvent.click(chosen);
  expect(chosen.getAttribute("aria-expanded")).toBe("true");
  expect(details()).toBeTruthy();
  expect(screen.getByRole("group", { name: "Example shown" }).textContent).toContain(
    "£35,000 a year",
  );
  fireEvent.click(chosen);
  expect(details()).toBeNull();
  expect(onPick).not.toHaveBeenCalled();
});

it("closes on Escape, back on the button", () => {
  const { chosen } = show();
  fireEvent.click(chosen);
  fireEvent.keyDown(chosen, { key: "Escape" });
  expect(details()).toBeNull();
  expect(document.activeElement).toBe(chosen);
});

it("switches to another example, closing the details", () => {
  const { onPick, chosen } = show();
  fireEvent.click(chosen);
  fireEvent.click(screen.getByRole("button", { name: "Renting" }));
  expect(onPick).toHaveBeenCalledWith("renting");
  expect(details()).toBeNull();
});
