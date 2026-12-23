import { FEATURE_KEYS } from "@flump/api-contract";
import { nowOffNote, SAVE, WHAT_YOU_USE } from "@flump/copy/settings";
import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { UserProfileUpdate } from "~/hooks/useUserProfile";
import { WhatYouUseTab } from "./WhatYouUseTab";
import type { WhatYouUseTabProps } from "./WhatYouUseTab";

const NOTHING_ON = {
  enabledPages: ["accounts", "budget"],
  dashboardWidgets: ["accounts"],
  partnerMode: false,
  country: "GB",
} satisfies WhatYouUseTabProps["profile"];

/** The tab over a profile that keeps what is saved, as the Settings page's does. */
function Tab({
  profile = NOTHING_ON,
  features = FEATURE_KEYS,
  save = vi.fn().mockResolvedValue(undefined),
}: {
  profile?: WhatYouUseTabProps["profile"];
  features?: WhatYouUseTabProps["features"];
  save?: (update: UserProfileUpdate) => Promise<void>;
}) {
  const [saved, setSaved] = useState(profile);
  return (
    <ToastProvider>
      <WhatYouUseTab
        features={features}
        profile={saved}
        onSave={async (update) => {
          await save(update);
          setSaved((now) => Object.assign({}, now, update));
        }}
      />
    </ToastProvider>
  );
}

const idsIn = (group: string) =>
  within(screen.getByRole("region", { name: group }))
    .getAllByRole("switch")
    .map((node) => node.id.replace("section-switch-", ""));
const flip = (name: string | RegExp) => fireEvent.click(screen.getByRole("switch", { name }));

describe("<WhatYouUseTab />", () => {
  it("lists every switch in its group, Group expenses marked New", () => {
    render(<Tab />);
    expect(idsIn("Your money")).toEqual(["debt", "mortgage", "pension"]);
    expect(idsIn("Work and property")).toEqual(["tax", "invoicing", "landlord", "business"]);
    expect(idsIn("With other people")).toEqual(["splitCosts", "partner"]);
    expect(screen.getAllByText("New")).toHaveLength(1);
    expect(screen.getByRole("switch", { name: "Group expenses New" })).toBeDefined();
    expect(screen.getByText(WHAT_YOU_USE.always)).toBeDefined();
  });

  it("leaves out switches whose area is closed or not for the country, and a group with none", () => {
    render(<Tab features={["debt"]} />);
    expect(idsIn("Your money")).toEqual(["debt"]);
    expect(screen.queryByRole("region", { name: "Work and property" })).toBeNull();
    expect(idsIn("With other people")).toEqual(["partner"]);
  });

  it("offers no UK-only switch outside the UK", () => {
    render(<Tab profile={{ ...NOTHING_ON, country: "IE" }} />);
    expect(idsIn("Your money")).toEqual(["debt", "mortgage"]);
    expect(idsIn("Work and property")).toEqual(["invoicing", "business"]);
  });

  it.each([
    ["Self Assessment", "tax"],
    ["Cards and loans", "debt"],
    ["Pension and retirement", "pension"],
  ])("switches %s on straight away, on the menu and on Home", async (name, key) => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(<Tab save={save} />);
    flip(name);
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        enabledPages: ["accounts", "budget", key],
        dashboardWidgets: ["accounts", key],
      }),
    );
    expect(await screen.findByText("Saved")).toBeDefined();
    expect(screen.queryByText(/^Now /)).toBeNull();
  });

  it("switches one that is not a page on the page list only", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(<Tab save={save} />);
    flip("Work log and invoicing");
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ enabledPages: ["accounts", "budget", "invoicing"] }),
    );
  });

  it("switched off, it says what is kept, until another switch changes", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(
      <Tab
        profile={{
          ...NOTHING_ON,
          enabledPages: ["accounts", "tax", "debt"],
          dashboardWidgets: ["tax"],
        }}
        save={save}
      />,
    );
    flip("Self Assessment");
    expect(await screen.findByText(nowOffNote("tax", "web"))).toBeDefined();
    expect(save).toHaveBeenCalledWith({
      enabledPages: ["accounts", "debt"],
      dashboardWidgets: [],
    });
    flip("Cards and loans");
    expect(await screen.findByText(nowOffNote("debt", "web"))).toBeDefined();
    expect(screen.queryByText(nowOffNote("tax", "web"))).toBeNull();
  });

  it("says nothing of reminders while they are not open to the person", async () => {
    render(
      <Tab features={["debt"]} profile={{ ...NOTHING_ON, enabledPages: ["accounts", "debt"] }} />,
    );
    flip("Cards and loans");
    expect(await screen.findByText(WHAT_YOU_USE.nowOff.debt)).toBeDefined();
  });

  it("keeps the default pages on when nothing is stored yet", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(<Tab profile={{ ...NOTHING_ON, enabledPages: [], dashboardWidgets: [] }} save={save} />);
    expect(
      screen.getByRole<HTMLInputElement>("switch", { name: "Home and mortgage" }).checked,
    ).toBe(true);
    flip("Landlord and buy to let");
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "landlord"],
      }),
    );
  });

  it("Partner mode saves its own field", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(<Tab save={save} />);
    flip("Partner mode");
    await waitFor(() => expect(save).toHaveBeenCalledWith({ partnerMode: true }));
  });

  it("a failed save names the switch, in its group, and changes nothing", async () => {
    render(<Tab save={vi.fn().mockRejectedValue(new Error("boom"))} />);
    flip("Landlord and buy to let");
    const alert = await screen.findByTestId("what-you-use-error");
    expect(alert.textContent).toBe(SAVE.sectionFailed.landlord);
    expect(screen.getByRole("region", { name: "Work and property" }).contains(alert)).toBe(true);
    const toggle = screen.getByTestId<HTMLInputElement>("section-switch-landlord");
    expect([toggle.checked, toggle.disabled]).toEqual([false, false]);
  });
});
