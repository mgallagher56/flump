import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { AddReviewForm, CHECKED_BY_ERROR, LINK_ERROR } from "./AddReviewForm";

const TODAY = "2026-12-16";

const renderForm = (props: Partial<Parameters<typeof AddReviewForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(
    <AddReviewForm
      featureName="Budget"
      idPrefix="budget-review"
      today={TODAY}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  return { onSubmit };
};

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Record step" }));

describe("<AddReviewForm />", () => {
  it("sends the step, the name, today's date and the trimmed link and note", () => {
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText("Step"), { target: { value: "accessibility" } });
    fireEvent.change(screen.getByLabelText(/^Checked by/), { target: { value: "  Marc " } });
    fireEvent.change(screen.getByLabelText(/^Link/), {
      target: { value: " https://example.com/run/1 " },
    });
    fireEvent.change(screen.getByLabelText(/^Note/), { target: { value: " Axe clean " } });
    submit();
    expect(onSubmit).toHaveBeenCalledWith({
      step: "accessibility",
      checkedBy: "Marc",
      checkedOn: TODAY,
      link: "https://example.com/run/1",
      note: "Axe clean",
    });
  });

  it("asks for a name and sends nothing without one", () => {
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^Checked by/), { target: { value: "   " } });
    submit();
    expect(screen.getByText(CHECKED_BY_ERROR)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("refuses a link that is not https and accepts an empty one", () => {
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^Checked by/), { target: { value: "Marc" } });
    fireEvent.change(screen.getByLabelText(/^Link/), { target: { value: "http://example.com" } });
    submit();
    expect(screen.getByText(LINK_ERROR)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^Link/), { target: { value: "" } });
    submit();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ link: "", note: "" }));
  });

  it("shows the save's error and holds the button while saving", () => {
    const { onSubmit } = renderForm({ pending: true, error: "That did not work." });
    expect(screen.getByText("That did not work.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Saving…" })).toHaveProperty("disabled", true);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
