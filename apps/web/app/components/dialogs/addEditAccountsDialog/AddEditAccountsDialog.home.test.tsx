import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { newHomeForm } from "@flump/finance-engine";
import { fireEvent, within } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import customRender from "~/testUtils/customRender";
import AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

interface Mocks {
  mockUseLoaderData: Mock;
  mockFetcherSubmit: Mock;
  /** What the action last answered, the same object between renders as a real fetcher holds it. */
  fetcher: {
    data: null | { success: boolean; error?: string; refused?: true; savedEarlier?: boolean };
  };
}

const mocks = vi.hoisted((): Mocks => ({
  mockUseLoaderData: vi.fn(),
  mockFetcherSubmit: vi.fn(),
  fetcher: { data: null },
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: mocks.mockUseLoaderData,
    useRevalidator: () => ({ revalidate: vi.fn() }),
    useFetcher: () => ({
      submit: mocks.mockFetcherSubmit,
      state: "idle",
      data: mocks.fetcher.data,
    }),
  };
});

/** The last submit's fields, by name. */
interface Submitted {
  intent?: string;
  payload?: string;
  requestId?: string;
  tries?: string;
  propertyId?: string;
  mortgageIds?: string;
}
const submitted = (): Submitted => {
  const last: unknown = mocks.mockFetcherSubmit.mock.calls.at(-1)?.[0];
  if (typeof last !== "object" || last === null) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(last).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
};
/** The submitted request, as the engine built it. */
const payload = (): { kind?: unknown; body?: unknown } => {
  const parsed: unknown = JSON.parse(submitted().payload ?? "{}");
  return typeof parsed === "object" && parsed !== null ? { ...parsed } : {};
};
/** A field's value, as the person sees it. */
const valueOf = (el: HTMLElement | undefined): string =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value : "";

const home = {
  id: "p1",
  name: "Home",
  type: "Property",
  accountSubtype: "home",
  balance: 350_000,
  ownership: "sole",
  sharePercent: null,
  updatedAt: "2026-12-01T10:00:00.000Z",
};
const mortgage = {
  id: "m1",
  name: "Nationwide",
  type: "Mortgage",
  accountSubtype: "residential_mortgage",
  balance: -200_000,
  interestRate: 4.5,
  linkedAccountId: "p1",
  ownership: "sole",
  sharePercent: null,
  updatedAt: "2026-12-02T10:00:00.000Z",
};

beforeEach(() => {
  mocks.mockFetcherSubmit.mockReset();
  mocks.fetcher.data = null;
});

/** A select's option values, in order. */
const optionValues = (element: HTMLElement): Array<string> =>
  element instanceof HTMLSelectElement ? [...element.options].map((o) => o.value) : [];

const openAddHome = async (accounts: Array<unknown> = [], offersBuyToLet = true) => {
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts });
  const utils = customRender(<AddEditAccountsDialogBtn offersBuyToLet={offersBuyToLet} />);
  await utils.user.click(utils.getByText("Add account"));
  await utils.user.selectOptions(utils.getByLabelText("Account type"), "Property");
  return utils;
};

const openEdit = async (
  id: string,
  accounts: Array<unknown>,
  partnerMode = false,
  offersBuyToLet = true,
) => {
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts });
  const utils = customRender(
    <AddEditAccountsDialogBtn
      accountId={id}
      isEditAccount
      offersBuyToLet={offersBuyToLet}
      partnerMode={partnerMode}
    />,
  );
  await utils.user.click(utils.getByText("Edit"));
  return utils;
};

describe("adding a home or property", () => {
  test("the type select offers one Home or property entry and no Mortgage", async () => {
    const { getByLabelText } = await openAddHome();
    const select = getByLabelText("Account type");
    const options = select instanceof HTMLSelectElement ? [...select.options] : [];
    expect(options.find((o) => o.value === "Property")?.text).toBe("Home or property");
    expect(options.map((o) => o.value)).not.toContain("Mortgage");
  });

  test("a home owned outright, switch off, adds the property alone", async () => {
    const { getByLabelText, getAllByText, user } = await openAddHome();
    await user.type(getByLabelText("Name"), "Flat 2");
    fireEvent.change(getByLabelText("What it is worth (optional)"), {
      target: { value: "240000" },
    });
    await user.click(getAllByText("Add account").at(-1));
    expect(submitted().intent).toBe("saveHome");
    expect(payload()).toEqual({
      kind: "savePair",
      body: {
        property: {
          fields: {
            name: "Flat 2",
            accountSubtype: "home",
            balance: 240_000,
            ownership: "sole",
            sharePercent: null,
          },
        },
      },
    });
  });

  test("with a mortgage and a value, both are added linked, and the equity line shows", async () => {
    const { getByLabelText, getAllByText, getByRole, getByTestId, user } = await openAddHome();
    await user.type(getByLabelText("Name"), "Home");
    await user.click(getByRole("switch", { name: "There is a mortgage on it" }));
    fireEvent.change(getByLabelText("What it is worth (optional)"), {
      target: { value: "300000" },
    });
    fireEvent.change(getByLabelText("Amount owed"), { target: { value: "200000" } });
    // 300,000 - 200,000 = 100,000.
    expect(getByTestId("home-equity-line").textContent).toContain("£100,000");
    await user.click(getAllByText("Add account").at(-1));
    expect(payload()).toMatchObject({
      kind: "savePair",
      body: {
        mortgage: {
          fields: { name: "Mortgage", accountSubtype: "residential_mortgage", balance: -200_000 },
        },
        property: { fields: { name: "Home", balance: 300_000, ownership: "sole" } },
      },
    });
  });

  test("with the landlord switch off, a new property is a home and offers no rental", async () => {
    const { getByLabelText } = await openAddHome([], false);
    expect(optionValues(getByLabelText("Home or rental"))).toEqual(["home"]);
  });

  test("a rental's mortgage is buy to let", async () => {
    const { getByLabelText, getAllByText, getByRole, user } = await openAddHome();
    await user.type(getByLabelText("Name"), "Flat we let");
    await user.selectOptions(getByLabelText("Home or rental"), "rental");
    await user.click(getByRole("switch", { name: "There is a mortgage on it" }));
    fireEvent.change(getByLabelText("What it is worth (optional)"), {
      target: { value: "180000" },
    });
    await user.click(getAllByText("Add account").at(-1));
    expect(payload()).toMatchObject({
      kind: "savePair",
      body: {
        mortgage: { fields: { accountSubtype: "btl_mortgage" } },
        property: { fields: { accountSubtype: "rental" } },
      },
    });
  });

  test("a mortgage with no value is added alone, and the form says so", async () => {
    const { getAllByText, getByRole, getByTestId, queryByTestId, user, getByLabelText } =
      await openAddHome();
    expect(queryByTestId("home-form-no-value-note")).toBeNull();
    await user.click(getByRole("switch", { name: "There is a mortgage on it" }));
    expect(getByTestId("home-form-no-value-note").textContent).toBe(
      "With no value typed, the mortgage is saved on its own. Add the value later to link them.",
    );
    fireEvent.change(getByLabelText("Amount owed"), { target: { value: "150000" } });
    await user.click(getAllByText("Add account").at(-1));
    expect(payload()).toMatchObject({
      kind: "savePair",
      body: { mortgage: { fields: { name: "Mortgage", balance: -150_000 } } },
    });
    expect(payload().body).not.toHaveProperty("property");
  });

  test("asks for a name before it saves a property", async () => {
    const { getAllByText, getByText, user } = await openAddHome();
    await user.click(getAllByText("Add account").at(-1));
    expect(getByText("Enter a name")).toBeDefined();
    expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
  });

  test("an add asked for as a Mortgage opens with the mortgage switched on", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts: [] });
    const { getByRole, getByText, user } = customRender(
      <AddEditAccountsDialogBtn initialType="Mortgage" />,
    );
    await user.click(getByText("Add account"));
    expect(getByRole("switch", { name: "There is a mortgage on it" })).toHaveProperty(
      "checked",
      true,
    );
  });
});

describe("adding from another page", () => {
  test("with an action, the home form posts to it (Mortgage adds in place, saved by Accounts)", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts: [] });
    const { getByLabelText, getAllByText, getByText, user } = customRender(
      <AddEditAccountsDialogBtn action="/app/accounts?index" initialType="Mortgage" />,
    );
    await user.click(getByText("Add account"));
    await user.type(getByLabelText("Name"), "Home");
    await user.click(getAllByText("Add account").at(-1));
    expect(mocks.mockFetcherSubmit.mock.calls.at(-1)?.[1]).toEqual({
      method: "POST",
      action: "/app/accounts?index",
    });
  });
});

describe("editing a home and its mortgage", () => {
  test.each(["p1", "m1"])("opening either row (%s) opens the same pair", async (id) => {
    const { getByLabelText, queryByLabelText, queryByRole } = await openEdit(id, [home, mortgage]);
    expect(valueOf(getByLabelText("Name"))).toBe("Home");
    expect(valueOf(getByLabelText("What it is worth (optional)"))).toContain("350,000");
    expect(valueOf(getByLabelText("Mortgage name"))).toBe("Nationwide");
    expect(valueOf(getByLabelText("Amount owed"))).toContain("200,000");
    // An edit has no type select, and a saved mortgage no switch.
    expect(queryByLabelText("Account type")).toBeNull();
    expect(queryByRole("switch", { name: "There is a mortgage on it" })).toBeNull();
  });

  test("saving sends both rows' changes in one request, each at its version", async () => {
    const { getByLabelText, getByText, user } = await openEdit("m1", [home, mortgage]);
    fireEvent.change(getByLabelText("What it is worth (optional)"), {
      target: { value: "360000" },
    });
    fireEvent.change(getByLabelText("Amount owed"), { target: { value: "198500" } });
    await user.click(getByText("Save"));
    expect(payload()).toEqual({
      kind: "savePair",
      body: {
        property: {
          accountId: "p1",
          expectedUpdatedAt: "2026-12-01T10:00:00.000Z",
          fields: { balance: 360_000 },
        },
        mortgage: {
          accountId: "m1",
          expectedUpdatedAt: "2026-12-02T10:00:00.000Z",
          fields: { balance: -198_500 },
        },
      },
    });
  });

  test("a home with no mortgage offers the switch, and turning it on adds a linked mortgage", async () => {
    const { getByLabelText, getByRole, getByText, user } = await openEdit("p1", [home]);
    await user.click(getByRole("switch", { name: "There is a mortgage on it" }));
    fireEvent.change(getByLabelText("Amount owed"), { target: { value: "100000" } });
    await user.click(getByText("Save"));
    expect(payload()).toMatchObject({
      kind: "savePair",
      body: {
        property: { accountId: "p1", fields: {} },
        mortgage: { fields: { name: "Mortgage", balance: -100_000 } },
      },
    });
  });

  test("Delete the mortgage asks first, names it, and deletes only the mortgage", async () => {
    const { getByRole, getByText, user } = await openEdit("p1", [home, mortgage]);
    await user.click(getByRole("button", { name: "Delete the mortgage" }));
    const dialog = getByRole("dialog");
    expect(within(dialog).getByText("Delete Nationwide?")).toBeDefined();
    expect(
      getByText(
        "Its balance history will be deleted too. The property stays. This cannot be undone. To keep the history, close the account instead.",
      ),
    ).toBeDefined();
    await user.click(getByRole("button", { name: "Delete mortgage" }));
    // No property id: the property stays.
    expect(submitted()).toEqual({ intent: "deleteHome", propertyId: "", mortgageIds: "m1" });
  });

  test("the form's Delete names both rows and deletes the pair", async () => {
    const { getByRole, getByText, user } = await openEdit("m1", [home, mortgage]);
    await user.click(getByRole("button", { name: "Delete" }));
    expect(within(getByRole("dialog")).getByText("Delete Home and Nationwide?")).toBeDefined();
    expect(
      getByText(
        "Both balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead.",
      ),
    ).toBeDefined();
    await user.click(getByRole("button", { name: "Delete both" }));
    expect(submitted()).toEqual({ intent: "deleteHome", propertyId: "p1", mortgageIds: "m1" });
  });

  const second = {
    ...mortgage,
    id: "m2",
    name: "Barclays",
    updatedAt: "2026-12-03T10:00:00.000Z",
  };

  test("a property with two mortgages names the other, and Delete names and deletes all three", async () => {
    const { getByRole, getByTestId, getByText, user } = await openEdit("p1", [
      home,
      mortgage,
      second,
    ]);
    expect(getByTestId("home-form-other-mortgages").textContent).toBe(
      "Barclays is also on this property. Edit it from its own row.",
    );
    await user.click(getByRole("button", { name: "Delete" }));
    expect(
      within(getByRole("dialog")).getByText("Delete Home, Nationwide and Barclays?"),
    ).toBeDefined();
    expect(
      getByText(
        "All three balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead.",
      ),
    ).toBeDefined();
    await user.click(getByRole("button", { name: "Delete all three" }));
    expect(submitted()).toEqual({ intent: "deleteHome", propertyId: "p1", mortgageIds: "m1,m2" });
  });

  test("with the landlord switch off, a saved rental keeps its kind", async () => {
    const rental = { ...home, accountSubtype: "rental" };
    const { getByLabelText } = await openEdit("p1", [rental, mortgage], false, false);
    expect(optionValues(getByLabelText("Home or rental"))).toEqual(["home", "rental"]);
    expect(valueOf(getByLabelText("Home or rental"))).toBe("rental");
  });

  test("a kind change reaches every mortgage on the property", async () => {
    const { getByLabelText, getByText, user } = await openEdit("m2", [home, mortgage, second]);
    expect(valueOf(getByLabelText("Mortgage name"))).toBe("Barclays");
    await user.selectOptions(getByLabelText("Home or rental"), "rental");
    await user.click(getByText("Save"));
    expect(payload()).toMatchObject({
      kind: "savePair",
      body: {
        property: { accountId: "p1", fields: { accountSubtype: "rental" } },
        mortgage: { accountId: "m2", fields: { accountSubtype: "btl_mortgage" } },
        otherMortgages: [
          {
            accountId: "m1",
            expectedUpdatedAt: "2026-12-02T10:00:00.000Z",
            fields: { accountSubtype: "btl_mortgage" },
          },
        ],
      },
    });
  });

  test("an unlinked property opens alone, and an unchanged save links nothing", async () => {
    const loose = { ...mortgage, linkedAccountId: null };
    const { getByLabelText, getByText, queryByLabelText, user } = await openEdit("p1", [
      home,
      loose,
    ]);
    expect(valueOf(getByLabelText("Which mortgage is on it"))).toBe("");
    expect(queryByLabelText("Mortgage name")).toBeNull();
    await user.click(getByText("Save"));
    expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
  });

  test("an unlinked mortgage's Delete names and deletes only the mortgage", async () => {
    const loose = { ...mortgage, linkedAccountId: null };
    const { getByRole, user } = await openEdit("m1", [home, loose]);
    await user.click(getByRole("button", { name: "Delete" }));
    await user.click(getByRole("button", { name: "Delete Nationwide" }));
    expect(submitted()).toEqual({ intent: "deleteHome", propertyId: "", mortgageIds: "m1" });
  });

  test("a pair held in different shares keeps both and says so (decision 14 B)", async () => {
    const { getByTestId, getAllByLabelText, getByText, user } = await openEdit("p1", [
      { ...home, ownership: "joint", sharePercent: 50 },
      mortgage,
    ]);
    expect(getByTestId("home-form-shares-differ")).toBeDefined();
    expect(getAllByLabelText("Ownership").map(valueOf)).toEqual(["joint", "sole"]);
    // An unrelated change leaves both shares as they are.
    fireEvent.change(getAllByLabelText("Amount owed")[0] ?? document.body, {
      target: { value: "199000" },
    });
    await user.click(getByText("Save"));
    expect(payload()).toEqual({
      kind: "savePair",
      body: {
        mortgage: {
          accountId: "m1",
          expectedUpdatedAt: "2026-12-02T10:00:00.000Z",
          fields: { balance: -199_000 },
        },
      },
    });
  });
});

/** Types a new name and saves; the action answers `error`, and the page reads `reloaded`. */
/** Every submit's fields, oldest first. */
const sentSaves = (): Array<Submitted> =>
  mocks.mockFetcherSubmit.mock.calls.map((call: Array<unknown>): Submitted => call[0] ?? {});

const refusedThenSaved = async (error: string, reloaded: Array<unknown>) => {
  const utils = await openEdit("p1", [home, mortgage]);
  const name = utils.getByLabelText("Name");
  await utils.user.clear(name);
  await utils.user.type(name, "Cottage");
  await utils.user.click(utils.getByRole("button", { name: "Save" }));
  mocks.fetcher.data = { success: false, error };
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts: reloaded });
  utils.rerender(<AddEditAccountsDialogBtn accountId="p1" isEditAccount />);
  const said = utils.getByRole("alert").textContent;
  await utils.user.click(utils.getByRole("button", { name: "Save" }));
  return { said, sent: mocks.mockFetcherSubmit.mock.calls.length };
};

describe("saving again after a refused save", () => {
  const LATER = "2026-12-05T10:00:00.000Z";
  test("changed somewhere else: the next save sends the version read again, and what was typed", async () => {
    const outcome = await refusedThenSaved(CONFLICT_MESSAGE, [
      { ...home, balance: 315_000, updatedAt: LATER },
      mortgage,
    ]);
    expect(outcome).toEqual({ said: CONFLICT_MESSAGE, sent: 2 });
    expect(payload().body).toEqual({
      property: { accountId: "p1", expectedUpdatedAt: LATER, fields: { name: "Cottage" } },
    });
  });

  test("a link moved elsewhere: says to open the form again, and never saves over it", async () => {
    const outcome = await refusedThenSaved(CONFLICT_MESSAGE, [
      { ...home, updatedAt: LATER },
      { ...mortgage, linkedAccountId: "p2", updatedAt: LATER },
    ]);
    expect(outcome).toEqual({ said: ACCOUNT_FORM.homeConflict, sent: 1 });
  });

  test("adding a mortgage: never sent again after a refusal, as an earlier try may have saved it", async () => {
    const utils = await openEdit("p1", [home]);
    await utils.user.click(utils.getByRole("switch", { name: "There is a mortgage on it" }));
    await utils.user.click(utils.getByRole("button", { name: "Save" }));
    mocks.fetcher.data = { success: false, error: CONFLICT_MESSAGE };
    // The accounts could not be read again, so the mortgage is not seen.
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts: [home] });
    utils.rerender(<AddEditAccountsDialogBtn accountId="p1" isEditAccount />);
    expect(utils.getByRole("alert").textContent).toBe(ACCOUNT_FORM.homeConflict);
    await utils.user.click(utils.getByRole("button", { name: "Save" }));
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);

    // Without the mortgage the home can be saved. If that fails some other way, the mortgage still
    // cannot be added from here.
    await utils.user.type(utils.getByLabelText("Name"), " 2");
    await utils.user.click(utils.getByRole("switch", { name: "There is a mortgage on it" }));
    await utils.user.click(utils.getByRole("button", { name: "Save" }));
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(2);
    mocks.fetcher.data = { success: false, error: "Flump could not be reached." };
    utils.rerender(<AddEditAccountsDialogBtn accountId="p1" isEditAccount />);
    await utils.user.click(utils.getByRole("switch", { name: "There is a mortgage on it" }));
    expect(utils.getByRole("alert").textContent).toBe(ACCOUNT_FORM.homeConflict);
    await utils.user.click(utils.getByRole("button", { name: "Save" }));
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(2);
  });

  test("closed before the answer: a home that saved spends its key, so the next is another", async () => {
    const utils = await openAddHome();
    await utils.user.type(utils.getByLabelText("Name"), "Flat");
    await utils.user.click(utils.getAllByText("Add account").at(-1));
    await utils.user.click(utils.getByRole("button", { name: "Cancel" }));
    mocks.fetcher.data = { success: true };
    utils.rerender(<AddEditAccountsDialogBtn />);
    await utils.user.click(utils.getByText("Add account"));
    await utils.user.selectOptions(utils.getByLabelText("Account type"), "Property");
    await utils.user.type(utils.getByLabelText("Name"), "Cottage");
    await utils.user.click(utils.getAllByText("Add account").at(-1));
    const [first, second] = sentSaves();
    expect(second?.requestId).not.toBe(first?.requestId);
  });

  test("opened again before the answer: the key is kept, so the next save finds out", async () => {
    const utils = await openAddHome();
    const add = async (name: string) => {
      await utils.user.type(utils.getByLabelText("Name"), name);
      await utils.user.click(utils.getAllByText("Add account").at(-1));
    };
    await add("Flat");
    await utils.user.click(utils.getByRole("button", { name: "Cancel" }));
    await utils.user.click(utils.getByText("Add account"));
    await utils.user.selectOptions(utils.getByLabelText("Account type"), "Property");
    mocks.fetcher.data = { success: true };
    utils.rerender(<AddEditAccountsDialogBtn />);
    await add("Flat");
    const [first, second] = sentSaves();
    expect(second?.requestId).toBe(first?.requestId);
    // Told that one landed, so the next home has a key of its own.
    mocks.fetcher.data = { success: true };
    utils.rerender(<AddEditAccountsDialogBtn />);
    await utils.user.click(utils.getByText("Add account"));
    await utils.user.selectOptions(utils.getByLabelText("Account type"), "Property");
    await add("Cottage");
    expect(submitted().requestId).not.toBe(first?.requestId);
  });

  test("another pair chosen after a lost answer: still sent, as the link may have landed", async () => {
    const alone = { ...mortgage, linkedAccountId: null };
    const { getByLabelText, getByRole, rerender, user } = await openEdit("m1", [home, alone]);
    const link = () => getByLabelText("Which property is this mortgage on");
    await user.selectOptions(link(), "p1");
    await user.click(getByRole("button", { name: "Save" }));
    mocks.fetcher.data = { success: false, error: "Flump could not be reached." };
    rerender(<AddEditAccountsDialogBtn accountId="m1" isEditAccount />);
    await user.selectOptions(link(), "");
    await user.click(getByRole("button", { name: "Save" }));
    expect(sentSaves()).toHaveLength(2);
    expect(payload()).toEqual({
      kind: "savePair",
      body: { mortgage: { accountId: "m1", expectedUpdatedAt: mortgage.updatedAt, fields: {} } },
    });
  });

  test("put back as it opened after a lost answer: still sent, as the change may have landed", async () => {
    const { getByLabelText, getByRole, rerender, user } = await openEdit("p1", [home, mortgage]);
    const rename = async (name: string) => {
      await user.clear(getByLabelText("Name"));
      await user.type(getByLabelText("Name"), name);
      await user.click(getByRole("button", { name: "Save" }));
    };
    await rename("Cottage");
    mocks.fetcher.data = { success: false, error: "Flump could not be reached." };
    rerender(<AddEditAccountsDialogBtn accountId="p1" isEditAccount />);
    await rename(home.name);
    expect(sentSaves()).toHaveLength(2);
    expect(payload()).toEqual({
      kind: "savePair",
      body: {
        property: { accountId: "p1", expectedUpdatedAt: home.updatedAt, fields: {} },
      },
    });
  });

  test.each([
    ["Property", "Saving"],
    ["Saving", "Property"],
  ])(
    "a %s add changed to %s after a lost answer: says so and saves nothing more",
    async (from, to) => {
      const utils = await openAddHome();
      const type = () => utils.getByLabelText("Account type");
      await utils.user.selectOptions(type(), from);
      await utils.user.type(utils.getByLabelText("Name"), "Flat");
      await utils.user.click(utils.getAllByText("Add account").at(-1));
      expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);
      mocks.fetcher.data = { success: false, error: "Flump could not be reached." };
      utils.rerender(<AddEditAccountsDialogBtn />);
      await utils.user.selectOptions(type(), to);
      expect(utils.getByRole("alert").textContent).toBe(ACCOUNT_FORM.saveUnheard);
      await utils.user.click(utils.getAllByText("Add account").at(-1));
      expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);
      // Opened again, the form saves.
      await utils.user.click(utils.getByRole("button", { name: "Cancel" }));
      await utils.user.click(utils.getByText("Add account"));
      expect(utils.queryByRole("alert")).toBeNull();
      await utils.user.selectOptions(type(), to);
      await utils.user.type(utils.getByLabelText("Name"), "Flat");
      await utils.user.click(utils.getAllByText("Add account").at(-1));
      expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(2);
    },
  );

  test.each([
    ["Property", "Saving"],
    ["Saving", "Property"],
  ])("a %s add refused outright, then changed to %s: saved as that", async (from, to) => {
    const utils = await openAddHome();
    const type = () => utils.getByLabelText("Account type");
    const press = () => utils.user.click(utils.getAllByText("Add account").at(-1));
    await utils.user.selectOptions(type(), from);
    await utils.user.type(utils.getByLabelText("Name"), "Flat");
    await press();
    mocks.fetcher.data = { success: false, error: "Not open to you yet.", refused: true };
    utils.rerender(<AddEditAccountsDialogBtn />);
    await utils.user.selectOptions(type(), to);
    expect(utils.queryByText(ACCOUNT_FORM.saveUnheard)).toBeNull();
    await press();
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(2);
  });

  test("a lost answer, then a refusal, then another type: the first may still have landed", async () => {
    const utils = await openAddHome();
    const press = () => utils.user.click(utils.getAllByText("Add account").at(-1));
    await utils.user.type(utils.getByLabelText("Name"), "Flat");
    await press();
    mocks.fetcher.data = { success: false, error: "Flump could not be reached." };
    utils.rerender(<AddEditAccountsDialogBtn />);
    await press();
    mocks.fetcher.data = { success: false, error: "Check the details.", refused: true };
    utils.rerender(<AddEditAccountsDialogBtn />);
    await utils.user.selectOptions(utils.getByLabelText("Account type"), "Saving");
    expect(utils.getByRole("alert").textContent).toBe(ACCOUNT_FORM.saveUnheard);
  });

  test("an add keeps its key when the form is closed, until it is known to have landed", async () => {
    const utils = await openAddHome();
    const add = async (name: string) => {
      await utils.user.type(utils.getByLabelText("Name"), name);
      await utils.user.click(utils.getAllByText("Add account").at(-1));
    };
    const reopen = async () => {
      await utils.user.click(utils.getByRole("button", { name: "Cancel" }));
      await utils.user.click(utils.getByText("Add account"));
      await utils.user.selectOptions(utils.getByLabelText("Account type"), "Property");
    };
    await add("Flat");
    mocks.fetcher.data = { success: false, error: "Flump could not be reached." };
    utils.rerender(<AddEditAccountsDialogBtn />);
    await reopen();
    await add("Cottage");
    const [first, second] = sentSaves();
    expect(second?.requestId).toBe(first?.requestId);
    // The backend refused the key: the first one had landed. Nothing more is sent from here.
    mocks.fetcher.data = {
      success: false,
      error: ACCOUNT_FORM.savedEarlier,
      savedEarlier: true,
    };
    utils.rerender(<AddEditAccountsDialogBtn />);
    expect(utils.getByRole("alert").textContent).toBe(ACCOUNT_FORM.savedEarlier);
    await utils.user.click(utils.getAllByText("Add account").at(-1));
    expect(sentSaves()).toHaveLength(2);
    await reopen();
    await add("Cottage");
    expect(sentSaves()).toHaveLength(3);
    expect(submitted().requestId).not.toBe(first?.requestId);
  });

  test("any other failure: the same request again, so one that did save is replayed", async () => {
    await refusedThenSaved("Flump could not be reached.", [
      { ...home, updatedAt: LATER },
      mortgage,
    ]);
    const [first, second] = sentSaves();
    expect(second?.payload).toBe(first?.payload);
    expect(second?.requestId).toBe(first?.requestId);
    // With the earlier try, so one that landed is found even when the form has changed since.
    expect(JSON.parse(first?.tries ?? "")).toEqual([]);
    expect(JSON.parse(second?.tries ?? "")).toMatchObject([
      { body: { property: { fields: { name: "Cottage" } } }, state: { name: "Cottage" } },
    ]);
  });
});
