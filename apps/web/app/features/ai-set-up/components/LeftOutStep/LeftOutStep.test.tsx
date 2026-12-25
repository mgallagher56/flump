import type { LeftOutAnswer } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { NO_LEFT_OUT_VALUES } from "@flump/finance-engine/onboarding";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { SAVED_IMPORT } from "../../testing";
import { LeftOutStep } from "./LeftOutStep";
import type { LeftOutStepProps } from "./LeftOutStep";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const exit = { label: "Save and exit", onExit: vi.fn(), isSaving: false, error: null };
const onFinish = vi.fn();
const Step = ({
  leftOut,
  ukRules,
  error,
}: Pick<LeftOutStepProps, "leftOut" | "ukRules" | "error">) => {
  const [typed, setTyped] = useState(NO_LEFT_OUT_VALUES);
  return (
    <LeftOutStep
      batch={SAVED_IMPORT}
      error={error}
      exit={exit}
      isSaving={false}
      leftOut={leftOut}
      onFinish={onFinish}
      onType={setTyped}
      typed={typed}
      ukRules={ukRules}
    />
  );
};
const show = (leftOut: Array<LeftOutAnswer>, ukRules = true, error: string | null = null) =>
  render(
    <MemoryRouter>
      <Step error={error} leftOut={leftOut} ukRules={ukRules} />
    </MemoryRouter>,
  );
const finish = () => fireEvent.click(screen.getByRole("button", { name: AI_SET_UP.finish.finish }));

beforeEach(() => vi.clearAllMocks());

it("asks only for what the file left out", () => {
  show(["region"]);
  expect(screen.queryByLabelText("Your age")).toBeNull();
  expect(screen.queryByLabelText("Yearly salary before tax")).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "Scotland" }));
  finish();
  expect(onFinish).toHaveBeenCalledWith({ ...NO_LEFT_OUT_VALUES, taxRegion: "SCOTLAND" });
});

it("asks for take-home pay outside the UK, without words about tax", () => {
  show(["takeHome", "age"], false);
  expect(screen.getByLabelText("Monthly take-home pay")).toBeDefined();
  expect(screen.getByText(AI_SET_UP.finish.descriptionOutsideUk)).toBeDefined();
});

it("goes back to an age that cannot be right in place of saving it", () => {
  show(["age"]);
  const age = screen.getByLabelText("Your age");
  fireEvent.change(age, { target: { value: "7" } });
  finish();
  expect(onFinish).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(age);
});

it("with nothing left out has only the way to finish", () => {
  show([], true, AI_SET_UP.finish.failed);
  expect(screen.getByText(AI_SET_UP.finish.nothingLeft)).toBeDefined();
  expect(screen.queryByRole("button", { name: AI_SET_UP.finish.skip })).toBeNull();
  expect(screen.getByText(AI_SET_UP.finish.failed)).toBeDefined();
  finish();
  expect(onFinish).toHaveBeenCalledWith(NO_LEFT_OUT_VALUES);
});
