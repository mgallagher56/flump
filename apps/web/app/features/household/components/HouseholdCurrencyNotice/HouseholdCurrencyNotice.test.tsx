import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";

// The shared setup stubs Link; this test needs the real one.
vi.mock("react-router", async () => await vi.importActual("react-router"));

import { HouseholdCurrencyNotice } from "./HouseholdCurrencyNotice";

describe("<HouseholdCurrencyNotice />", () => {
  it.each([
    ["Sam", /^You and Sam use different currencies/],
    [null, /^You and the other person use different currencies/],
  ])("names the other person when Flump knows their name (%s)", (otherName, words) => {
    render(
      <MemoryRouter>
        <HouseholdCurrencyNotice otherName={otherName} reason="ukOnly" />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(words)).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Manage your household" }).getAttribute("href")).toBe(
      "/app/settings?tab=household",
    );
  });

  it.each([
    ["noRates", "Exchange rates are not available"],
    ["ukOnly", "Household retirement is not shown"],
  ] as const)("says which figures are missing (%s)", (reason, title) => {
    render(
      <MemoryRouter>
        {reason === "noRates" ? (
          <HouseholdCurrencyNotice reason={reason} />
        ) : (
          <HouseholdCurrencyNotice otherName="Sam" reason={reason} />
        )}
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([title]);
  });
});
