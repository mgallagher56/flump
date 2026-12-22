import { FEATURE_KEYS, featureAllowedInCountry } from "@flump/api-contract";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { OutsideUk } from "~/testUtils/outsideUk";
import {
  PHONE_TABS_DESCRIPTION,
  PHONE_TABS_ERROR,
  PhoneTabsSetting,
  placePhoneTab,
} from "./PhoneTabsSetting";
import type { PhoneTabsSettingProps } from "./PhoneTabsSetting";

const toast = vi.fn();
vi.mock("@repo/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/ui")>()),
  useOptionalToast: () => ({ toast }),
}));

const setup = (props: Partial<PhoneTabsSettingProps> = {}) => {
  const onSave = props.onSave ?? vi.fn().mockResolvedValue(undefined);
  const utils = render(
    <PhoneTabsSetting enabledPages={[]} phoneTabs={null} onSave={onSave} {...props} />,
  );
  return { onSave, ...utils };
};

const slot = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const labels = () => Array.from(slot("Second tab").options).map((o) => o.textContent);
const values = () => ["Second tab", "Third tab", "Fourth tab"].map((name) => slot(name).value);

describe("<PhoneTabsSetting />", () => {
  beforeEach(() => toast.mockClear());

  test("a Phone tabs section anchored at #settings-phone-tabs with its description", () => {
    setup();
    const section = screen.getByRole("region", { name: "Phone tabs" });
    expect(section.id).toBe("settings-phone-tabs");
    expect(section.textContent).toContain(PHONE_TABS_DESCRIPTION);
  });

  test("nothing saved: Budget, Pay and Savings, and the default button is off", () => {
    setup();
    expect(values()).toEqual(["budget", "takeHome", "savings"]);
    expect(screen.getByRole("button", { name: "Use the default tabs" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  test("offers every page with the bar's labels, marking switched-off pages", () => {
    // [] is the default set: everything but Self Assessment, which is opt-in.
    setup();
    expect(Array.from(slot("Second tab").options).map((o) => o.textContent)).toEqual([
      "Accounts",
      "Budget",
      "Income",
      "Tax (switched off)",
      "Savings",
      "Pension",
      "Retirement",
      "Debt",
      "Mortgage",
    ]);
  });

  test("offers Work log only with the invoicing switch on, or when already picked", () => {
    const { unmount } = setup({ enabledPages: ["accounts", "budget", "invoicing"] });
    expect(labels()).toContain("Work log");
    unmount();
    // Self Assessment alone no longer brings Work log (owner, 16 Dec 2026).
    const withTax = setup({ enabledPages: ["accounts", "budget", "tax"] });
    expect(labels()).not.toContain("Work log");
    withTax.unmount();
    const employed = setup();
    expect(labels()).not.toContain("Work log");
    employed.unmount();
    // Picked before the invoicing switch went off: kept, marked like any switched-off page.
    setup({ phoneTabs: ["invoicing", "accounts", "budget"] });
    expect(labels()).toContain("Work log (switched off)");
  });

  test("shows the saved pick", () => {
    setup({ phoneTabs: ["debt", "pension", "mortgage"] });
    expect(values()).toEqual(["debt", "pension", "mortgage"]);
    expect(screen.queryByTestId("phone-tabs-switched-off")).toBeNull();
  });

  test("saves a new page straight away and says Saved", async () => {
    const { onSave } = setup();
    await userEvent.selectOptions(slot("Third tab"), "debt");
    expect(onSave).toHaveBeenCalledWith({ phoneTabs: ["budget", "debt", "savings"] });
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Saved", tone: "positive" }));
    expect(values()).toEqual(["budget", "debt", "savings"]);
  });

  test("picking a page another tab has swaps the two, so no page shows twice", async () => {
    const { onSave } = setup({ phoneTabs: ["accounts", "budget", "takeHome"] });
    await userEvent.selectOptions(slot("Second tab"), "takeHome");
    expect(onSave).toHaveBeenCalledWith({ phoneTabs: ["takeHome", "budget", "accounts"] });
    expect(values()).toEqual(["takeHome", "budget", "accounts"]);
  });

  test("Use the default tabs saves null", async () => {
    const { onSave } = setup({ phoneTabs: ["debt", "pension", "mortgage"] });
    await userEvent.click(screen.getByRole("button", { name: "Use the default tabs" }));
    expect(onSave).toHaveBeenCalledWith({ phoneTabs: null });
    expect(values()).toEqual(["budget", "takeHome", "savings"]);
  });

  test("says when a picked page is switched off", () => {
    setup({ phoneTabs: ["tax", "accounts", "budget"], enabledPages: ["accounts", "budget"] });
    expect(values()).toEqual(["tax", "accounts", "budget"]);
    expect(screen.getByTestId("phone-tabs-switched-off").textContent).toMatch(/switched off/);
  });

  test("goes back and says so when the save fails", async () => {
    setup({
      phoneTabs: ["debt", "pension", "mortgage"],
      onSave: vi.fn().mockRejectedValue(new Error("failed")),
    });
    await userEvent.selectOptions(slot("Fourth tab"), "budget");
    expect((await screen.findByRole("alert")).textContent).toBe(PHONE_TABS_ERROR);
    expect(values()).toEqual(["debt", "pension", "mortgage"]);
    expect(toast).not.toHaveBeenCalled();
  });

  test("follows a new saved pick from the profile", () => {
    const { rerender, onSave } = setup({ phoneTabs: null });
    rerender(
      <PhoneTabsSetting
        enabledPages={[]}
        phoneTabs={["savings", "debt", "budget"]}
        onSave={onSave}
      />,
    );
    expect(values()).toEqual(["savings", "debt", "budget"]);
  });
});

describe("placePhoneTab", () => {
  test("puts a new page in the slot", () => {
    expect(placePhoneTab(["accounts", "budget", "takeHome"], 2, "debt")).toEqual([
      "accounts",
      "budget",
      "debt",
    ]);
  });

  test("swaps with the slot that already has the page", () => {
    expect(placePhoneTab(["accounts", "budget", "takeHome"], 0, "budget")).toEqual([
      "budget",
      "accounts",
      "takeHome",
    ]);
  });

  test("picking the page a slot already has changes nothing", () => {
    expect(placePhoneTab(["accounts", "budget", "takeHome"], 1, "budget")).toEqual([
      "accounts",
      "budget",
      "takeHome",
    ]);
  });
});

describe("<PhoneTabsSetting /> outside the UK", () => {
  test("a saved tab for a UK-only page shows as the page that takes its place", () => {
    // The backend turns the UK-only areas off for the person's country.
    const features = FEATURE_KEYS.filter((key) => featureAllowedInCountry(key, "IE"));
    render(
      <RolloutFeaturesContext.Provider value={features}>
        <PhoneTabsSetting
          enabledPages={[]}
          phoneTabs={["pension", "debt", "savings"]}
          onSave={vi.fn()}
        />
      </RolloutFeaturesContext.Provider>,
      { wrapper: OutsideUk },
    );
    expect(values()).toEqual(["debt", "savings", "budget"]);
    expect(labels().some((label) => /pension|tax/i.test(label ?? ""))).toBe(false);
  });
});
