import { FEATURE_KEYS } from "@flump/api-contract";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { GoalsInOrderLink } from "./GoalsInOrderLink";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const profile: { enabledPages: Array<string> } = { enabledPages: [] };
vi.mock("~/hooks/useUserProfile", () => ({ useUserProfile: () => ({ profile }) }));

const link = (without: string | null, enabledPages = ["budget"]) => {
  profile.enabledPages = enabledPages;
  const features = FEATURE_KEYS.filter((key) => key !== without);
  render(
    <MemoryRouter>
      <RolloutFeaturesContext value={features}>
        <GoalsInOrderLink />
      </RolloutFeaturesContext>
    </MemoryRouter>,
  );
  return screen.queryByRole("link", { name: "See your goals and debts in order" });
};

it("opens the section on Year plan", () => {
  expect(link(null)?.getAttribute("href")).toBe("/app/year-plan#goals-in-order");
});

it.each(["yearPlan", "goalsInOrder"])("is not there while %s is off", (area) => {
  expect(link(area)).toBeNull();
});

it("is not there when the person has Budget turned off", () => {
  expect(link(null, ["savings"])).toBeNull();
});
