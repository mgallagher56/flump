import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { useFormCheck } from "./useFormCheck";

const Form = () => {
  const { formRef, check, shown, reset } = useFormCheck();
  const [name, setName] = useState("");
  const error = shown(name === "" ? "Enter a name" : undefined);
  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        check();
      }}
    >
      <input aria-label="Note" />
      <input
        aria-invalid={error !== undefined}
        aria-label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      {error ? <p>{error}</p> : null}
      <button type="submit">Save</button>
      <button type="button" onClick={reset}>
        Reopen
      </button>
    </form>
  );
};

describe("useFormCheck", () => {
  it("says nothing until the form is sent, then names the fault and moves to its box", () => {
    render(<Form />);
    expect(screen.queryByText("Enter a name")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name")).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
  });

  it("drops the line as soon as the box is put right", () => {
    render(<Form />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Water" } });
    expect(screen.queryByText("Enter a name")).toBeNull();
  });

  it("says nothing again after a reset", () => {
    render(<Form />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect(screen.queryByText("Enter a name")).toBeNull();
  });
});
