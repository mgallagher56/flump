import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { useAlertInView } from "./useAlertInView";

const Picker = () => {
  const alert = useAlertInView("pick-error");
  return (
    <>
      {alert.isShown ? (
        <p role="alert" {...alert.alertProps}>
          Pick one
        </p>
      ) : null}
      <button type="button" onClick={alert.show}>
        Save
      </button>
      <button type="button" onClick={alert.reset}>
        Close
      </button>
    </>
  );
};

describe("useAlertInView", () => {
  it("shows the line and moves to it on every press, then starts again after a reset", () => {
    render(<Picker />);
    expect(screen.queryByRole("alert")).toBeNull();
    const save = screen.getByRole("button", { name: "Save" });
    fireEvent.click(save);
    expect(document.activeElement).toBe(screen.getByRole("alert"));
    save.focus();
    fireEvent.click(save);
    expect(document.activeElement).toBe(screen.getByRole("alert"));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
