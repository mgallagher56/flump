import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, test, vi } from "vite-plus/test";
import { NetWorthBasisLine } from "./NetWorthBasisLine";
import type { NetWorthBasisLineProps } from "./NetWorthBasisLine";

// The shared setup renders Link as bare text; these tests check the real link targets.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const setup = (props: NetWorthBasisLineProps) =>
  render(
    <MemoryRouter>
      <NetWorthBasisLine {...props} />
    </MemoryRouter>,
  );

describe("<NetWorthBasisLine />", () => {
  test("renders nothing when nothing is left out", () => {
    const { container } = setup({ leftOut: [] });
    expect(container.textContent).toBe("");
  });

  test("names one left-out item and links to the choices", () => {
    setup({ leftOut: ["studentLoan"] });
    expect(screen.getByTestId("net-worth-basis-line").textContent).toBe(
      "Not counting your student loan. Change what counts",
    );
    expect(screen.getByRole("link", { name: "Change what counts" }).getAttribute("href")).toBe(
      "/app/settings?tab=general#net-worth",
    );
  });

  test("joins items in the fixed order with commas and or", () => {
    setup({ leftOut: ["property", "mortgage", "studentLoan"] });
    expect(screen.getByTestId("net-worth-basis-line").textContent).toContain(
      "Not counting your property, mortgage or student loan.",
    );
  });

  test("the missing home value ask replaces the line, one notice only", () => {
    setup({ leftOut: ["studentLoan", "homeValueMissing"] });
    const line = screen.getByTestId("net-worth-basis-line");
    expect(line.textContent).toBe(
      "A mortgaged property is not counted until you add its value. Add an estimate",
    );
    expect(screen.getByRole("link", { name: "Add an estimate" }).getAttribute("href")).toBe(
      "/app/accounts?add=property",
    );
    expect(screen.queryByRole("link", { name: "Change what counts" })).toBeNull();
  });

  test("alwaysShowLink keeps the link when nothing is left out, with no sentence", () => {
    setup({ leftOut: [], alwaysShowLink: true, id: "accounts-basis" });
    expect(screen.getByTestId("accounts-basis").textContent).toBe("Change what counts");
  });

  test("shows no link when no net worth choice applies to the user's accounts", () => {
    setup({ leftOut: [], alwaysShowLink: true, choicesAvailable: false, id: "accounts-basis" });
    expect(screen.queryByTestId("accounts-basis")).toBeNull();
    expect(screen.queryByRole("link", { name: "Change what counts" })).toBeNull();
  });

  test("never shows a figure", () => {
    setup({ leftOut: ["property", "mortgage"] });
    expect(screen.getByTestId("net-worth-basis-line").textContent).not.toMatch(/\d|£/);
  });
});
