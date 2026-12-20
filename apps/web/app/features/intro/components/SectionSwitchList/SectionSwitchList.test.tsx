import { SECTION_SWITCH_KEYS } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SectionSwitchList } from "./SectionSwitchList";

describe("<SectionSwitchList />", () => {
  it("lists each switch given, in order, with the intro's words", () => {
    render(
      <SectionSwitchList
        idPrefix="test"
        isOn={(key) => key === "mortgage"}
        onChange={vi.fn()}
        switches={["tax", "mortgage"]}
      />,
    );
    const switches = screen.getAllByRole<HTMLInputElement>("switch");
    expect(switches.map((s) => s.id)).toEqual(["test-tax", "test-mortgage"]);
    expect(switches.map((s) => s.checked)).toEqual([false, true]);
    expect(screen.getByRole("switch", { name: "Self Assessment" })).toBeDefined();
    expect(
      screen.getByText(
        "Records by tax year and an estimate of your bill, to fill in your return with HMRC yourself.",
      ),
    ).toBeDefined();
  });

  it("says which switch changed and to what", () => {
    const onChange = vi.fn();
    render(
      <SectionSwitchList
        idPrefix="test"
        isOn={() => false}
        onChange={onChange}
        switches={SECTION_SWITCH_KEYS}
      />,
    );
    fireEvent.click(screen.getByTestId("test-invoicing"));
    expect(onChange).toHaveBeenCalledWith("invoicing", true);
  });

  it("disables every switch while saving", () => {
    render(
      <SectionSwitchList
        disabled
        idPrefix="test"
        isOn={() => false}
        onChange={vi.fn()}
        switches={SECTION_SWITCH_KEYS}
      />,
    );
    expect(screen.getAllByRole<HTMLInputElement>("switch").every((s) => s.disabled)).toBe(true);
  });
});
