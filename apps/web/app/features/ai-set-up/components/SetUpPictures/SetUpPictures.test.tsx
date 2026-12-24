import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { AnswersNote, FilePath, FileSheet } from "./SetUpPictures";

it("keeps the example figures from being read out as the person's own", () => {
  const { container } = render(
    <>
      <FileSheet />
      <AnswersNote />
    </>,
  );
  expect([...container.children].every((one) => one.getAttribute("aria-hidden") === "true")).toBe(
    true,
  );
});

it("says in order where the file goes, naming the app", () => {
  render(<FilePath app="your AI app" />);
  const stops = within(screen.getByRole("list")).getAllByRole("listitem");
  expect(stops.map((stop) => stop.lastElementChild?.textContent)).toEqual([
    "You share it",
    "Reads your file",
    "You check it",
  ]);
  expect(screen.getByText("Your AI app")).toBeDefined();
});
