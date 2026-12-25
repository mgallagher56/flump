import type { YearPlanFacts } from "@flump/finance-engine";
import { OrbAreaProvider } from "@repo/ui";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { HOUSEHOLD_FACTS, HOUSEHOLD_LINES } from "../../fixtures";
import { YearPlanPage } from "./YearPlanPage";
import type { YearPlanPageProps } from "./YearPlanPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const onStartChange = vi.fn();
const show = (facts: Partial<YearPlanFacts> = {}, over: Partial<YearPlanPageProps> = {}) =>
  render(
    <MemoryRouter>
      <YearPlanPage
        facts={{ ...HOUSEHOLD_FACTS, ...facts }}
        showsMoneyInOut
        ukRules
        yearStart={{ month: 1, onChange: onStartChange, error: null }}
        {...over}
      />
    </MemoryRouter>,
  );
const months = () => within(screen.getByRole("list", { name: "Month by month" }));
const opener = (name: string) => months().getByRole("button", { name: new RegExp(name) });

it("estimates what is set aside from next month, apart from what is left over", () => {
  show();
  const hero = screen.getByTestId("year-plan-ending").textContent;
  // 150 x 11 = 1,650; 200 x 11 - 1,260 = 940
  expect(hero).toContain("£1,650");
  expect(hero).toContain("Estimate");
  expect(hero).toContain("Set aside by the end of December 2027.");
  expect(document.getElementById("year-plan-left-over")?.textContent).toBe("£940");
});

it("opens a short month to say where the difference could come from", async () => {
  show();
  expect(opener("March 2027").textContent).toContain("Car insurance £600");
  expect(opener("March 2027").textContent).toContain("Short by £400");
  await userEvent.click(opener("March 2027"));
  const detail = within(screen.getByRole("region", { name: "March 2027" }));
  expect(detail.getByText("£400 left over from earlier months, if you keep it.")).toBeDefined();
  expect(detail.getByText("Rent")).toBeDefined();
  await userEvent.click(opener("April 2027"));
  expect(screen.queryByRole("region", { name: "March 2027" })).toBeNull();
});

it("spreads the bills, or moves on a year, without saving anything", async () => {
  show();
  await userEvent.click(screen.getByRole("radio", { name: "Spread over the year" }));
  // 1,260 / 12 = 105 a month.
  expect(opener("March 2027").textContent).toContain("£95 left over");
  await userEvent.click(screen.getByRole("button", { name: "The year after" }));
  expect(opener("March 2028")).toBeDefined();
  expect(document.querySelector("[aria-live=polite]")?.textContent).toBe(
    "January to December 2028",
  );
  expect(onStartChange).not.toHaveBeenCalled();
});

it("hands on the month the year starts", async () => {
  show();
  await userEvent.selectOptions(screen.getByLabelText("When your year starts"), "4");
  expect(onStartChange).toHaveBeenLastCalledWith(4);
  await userEvent.selectOptions(
    screen.getByLabelText("When your year starts"),
    "The next 12 months",
  );
  expect(onStartChange).toHaveBeenLastCalledWith(null);
});

it("marks months gone by as worked out from today's budget", () => {
  show({ thisMonth: "2027-06" });
  expect(opener("March 2027").textContent).toContain("From your budget as it is now");
  expect(opener("March 2027").textContent).toContain("Short by £400");
  expect(opener("July 2027").textContent).not.toContain("From your budget");
});

it("adds the year up by group, and opens a group to its lines", async () => {
  show();
  const table = within(screen.getByRole("table", { name: "Money in and out" }));
  expect(table.getByRole("row", { name: "Money in £28,800" })).toBeDefined();
  expect(table.getByRole("row", { name: "Housing £11,400 44%" })).toBeDefined();
  expect(table.getByRole("row", { name: "Left over £1,140" })).toBeDefined();
  await userEvent.click(table.getByRole("button", { name: "Bills" }));
  expect(table.getByRole("row", { name: "Car insurance £600" })).toBeDefined();
  expect(
    screen.getByText("Rent is the largest single entry over the year at £11,400."),
  ).toBeDefined();
});

it("leaves money in and out off while its switch is off", () => {
  show({}, { showsMoneyInOut: false });
  expect(screen.queryByTestId("money-in-out")).toBeNull();
});

it("names the entry that is not set, and shows no total", () => {
  const loan = HOUSEHOLD_LINES.map((line) =>
    line.id === "rent" ? { ...line, linked: "housing" as const, notSet: true as const } : line,
  );
  show({ lines: loan });
  const said = "Rent is not set in your budget, so there is no total for the year.";
  expect(screen.getAllByText(said)).toHaveLength(2);
  expect(opener("March 2027").textContent).toContain("Not set");
  expect(document.body.textContent).not.toContain("£0");
});

it("asks for a budget first when there is none", () => {
  show({ lines: [] });
  expect(screen.getByRole("link", { name: "Go to Budget" }).getAttribute("href")).toBe(
    "/app/budget",
  );
});

const showEmptyInApp = () =>
  render(
    <MemoryRouter>
      <OrbAreaProvider value="budget">
        <YearPlanPage
          facts={{ ...HOUSEHOLD_FACTS, lines: [] }}
          showsMoneyInOut
          ukRules
          yearStart={{ month: 1, onChange: onStartChange, error: null }}
        />
      </OrbAreaProvider>
    </MemoryRouter>,
  );

it("draws the budget picture on the empty page in the app, once its file is here", async () => {
  const { container } = showEmptyInApp();
  expect(screen.getByRole("link", { name: "Go to Budget" })).toBeDefined();
  await waitFor(() =>
    expect(container.querySelector('svg[data-scene="feature-budget"]')).not.toBeNull(),
  );
});

it("keeps the words and the link when the picture cannot be fetched", async () => {
  const PICTURE = "../YearPlanEmptyPicture/YearPlanEmptyPicture";
  vi.resetModules();
  vi.doMock(PICTURE, () => {
    throw new TypeError("Failed to fetch dynamically imported module");
  });
  const offline = await import("./YearPlanPage");
  const ui = await import("@repo/ui");
  const router = await import("react-router");
  const { container } = render(
    <router.MemoryRouter>
      <ui.OrbAreaProvider value="budget">
        <offline.YearPlanPage
          facts={{ ...HOUSEHOLD_FACTS, lines: [] }}
          showsMoneyInOut
          ukRules
          yearStart={{ month: 1, onChange: onStartChange, error: null }}
        />
      </ui.OrbAreaProvider>
    </router.MemoryRouter>,
  );
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect(screen.getByRole("link", { name: "Go to Budget" })).toBeDefined();
  expect(container.querySelector("#year-plan-empty-illustration")).not.toBeNull();
  expect(container.querySelector("svg[data-scene]")).toBeNull();
  vi.doUnmock(PICTURE);
});

it("says when a choice of start could not be saved", () => {
  show({}, { yearStart: { month: null, onChange: onStartChange, error: "Not saved" } });
  expect(screen.getByText("Not saved")).toBeDefined();
});

it("says why left over is not known when no money comes in", () => {
  show({ lines: HOUSEHOLD_LINES.filter((line) => !line.isIncome) });
  expect(
    screen.getByText("There is no money in on your budget, so what is left over is not known."),
  ).toBeDefined();
});
