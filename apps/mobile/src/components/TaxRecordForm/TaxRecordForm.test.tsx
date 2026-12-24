import type { ReadReceiptResponse, ReceiptReading } from "@flump/api-contract";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import type { ReceiptChange } from "../../data/receiptFiles";
import type { ReceiptReadingClient } from "../../data/receiptReading";
import type { TaxRecordValues } from "../../data/taxRecords";
import { chooseReceiptSource } from "../../testing/receiptSource";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { receiptReaderClient } from "../ReceiptReader/ReceiptReader.states";
import { SheetEditContext } from "../SheetModal/sheetEdit";
import { TaxRecordForm } from "./TaxRecordForm";
import type { TaxRecordFormProps } from "./TaxRecordForm";
import { taxRecordFormStates } from "./TaxRecordForm.states";

const draw = (props: TaxRecordFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <TaxRecordForm {...props} />
    </ThemeProvider>,
  );

const typeDate = async (
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  [d, m, y]: [string, string, string],
) => {
  for (const [part, value] of [
    ["day", d],
    ["month", m],
    ["year", y],
  ] as const) {
    await user.clear(screen.getByTestId(`${id}-${part}`));
    await user.type(screen.getByTestId(`${id}-${part}`), value);
  }
};

/** A filled-in add form, so Save sends. */
const fillIn = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByTestId("tax-record-form-name"), "Printer ink");
  await user.type(screen.getByTestId("tax-record-form-amount"), "40");
};

/** A chosen receipt: the JPEG to upload and the picker's copy it was made from. */
const file = (n: number) => ({
  uri: `file:///cache/ImageManipulator/${n}.jpg`,
  sourceUri: `file:///cache/ImagePicker/${n}.heic`,
  name: `till-${n}.jpg`,
  mimeType: "image/jpeg" as const,
});
const ready = (n: number) => ({ kind: "ready" as const, file: file(n) });

/** A promise the test settles when it chooses. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** A pick that never ends, as a large image still being made smaller. */
const neverSettles = () =>
  new Promise<never>(() => {
    // Never resolves.
  });

const choosingForm = (offline: boolean) => (
  <ThemeProvider scheme="light">
    <TaxRecordForm {...taxRecordFormStates.addWithReceipt} offline={offline} />
  </ThemeProvider>
);

async function savedLink(onSave: jest.Mock<undefined, [TaxRecordValues, ReceiptChange]>) {
  await userEvent.setup().press(screen.getByTestId("tax-record-form-save"));
  return onSave.mock.calls.at(-1)?.[0].accountId;
}

async function pickAccount(id: string) {
  const user = userEvent.setup();
  await user.press(screen.getByTestId("tax-record-form-linked-account"));
  await user.press(screen.getByTestId(`tax-record-form-linked-account-option-${id}`));
}

describe("TaxRecordForm", () => {
  it("adds a record with web's fields: the values it gives, not linked, and nothing about receipts", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    expect(screen.getByRole("header", { name: /^Add (income|expense)$/ })).toBeOnTheScreen();
    await user.type(screen.getByTestId("tax-record-form-name"), "Design work");
    await user.type(screen.getByTestId("tax-record-form-amount"), "2000");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith(
      {
        name: "Design work",
        source: "self-employed",
        type: "income",
        category: "self_employed_income",
        amount: 2000,
        date: "2026-04-06",
        frequency: "monthly",
        endDate: "",
        notes: "",
        accountId: null,
      },
      { kind: "keep" },
    );
  });

  it("refuses a blank name and a £0 amount in web's words, and sends nothing", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave, onInvalid });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-amount"), "0");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(screen.getByText("Enter a name for this record.")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount above £0.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
  });

  it("refuses a date outside the supported tax years in web's words", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-name"), "Old job");
    await user.type(screen.getByTestId("tax-record-form-amount"), "100");
    // 5 April 2020 is the day before the first supported year (2020/21) starts.
    await typeDate(user, "tax-record-form-date", ["5", "4", "2020"]);
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(
      screen.getByText("Enter a date between 6 April 2020 and 5 April 2028."),
    ).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    // 6 April 2020, its first day, is taken.
    await typeDate(user, "tax-record-form-date", ["6", "4", "2020"]);
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ date: "2020-04-06" }), {
      kind: "keep",
    });
  });

  it("an amount is sent to the penny: a third decimal is refused, as web rounds to 2 places", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-name"), "Boiler repair");
    await user.type(screen.getByTestId("tax-record-form-amount"), "245.505");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(screen.getByTestId("tax-record-form-amount"));
    await user.type(screen.getByTestId("tax-record-form-amount"), "245.50");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amount: 245.5 }), {
      kind: "keep",
    });
  });

  it("a half-typed end date says so under the field and blocks Save; a whole one or none is sent", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-name"), "Design work");
    await user.type(screen.getByTestId("tax-record-form-amount"), "2000");
    // Day and month only: not a date, and never sent as "carries on".
    await user.type(screen.getByTestId("tax-record-form-end-date-day"), "5");
    await user.type(screen.getByTestId("tax-record-form-end-date-month"), "4");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(
      screen.getByText("Enter a date between 6 April 2020 and 5 April 2028."),
    ).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(screen.getByTestId("tax-record-form-end-date-year"), "2027");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ endDate: "2027-04-05" }), {
      kind: "keep",
    });
    expect(screen.queryByText("Enter a date between 6 April 2020 and 5 April 2028.")).toBeNull();
    // A one-off has no end date, so what was typed there no longer counts.
    await user.clear(screen.getByTestId("tax-record-form-end-date-year"));
    await user.press(screen.getByTestId("tax-record-form-frequency-one-off"));
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ frequency: "one-off", endDate: "" }),
      { kind: "keep" },
    );
  });

  it("a one-off has a Date and no end date; a regular record says Per payment and has one", async () => {
    await draw(taxRecordFormStates.add);
    expect(screen.getByText("Per payment")).toBeOnTheScreen();
    expect(screen.getByText("First payment")).toBeOnTheScreen();
    expect(screen.getByText("End date (optional)")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("tax-record-form-frequency-one-off"));
    expect(screen.queryByText("Per payment")).toBeNull();
    expect(screen.queryByText("End date (optional)")).toBeNull();
    expect(screen.getAllByText("Date").length).toBeGreaterThanOrEqual(1);
  });

  it("changing the source starts its first category; a new PAYE record cannot be salary", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("tax-record-form-source-paye"));
    await user.press(screen.getByRole("button", { name: "Category and notes" }));
    expect(screen.queryByTestId("tax-record-form-category-paye_salary")).toBeNull();
    expect(screen.getByText("Bonus and overtime")).toBeOnTheScreen();
    await user.type(screen.getByTestId("tax-record-form-name"), "Bonus");
    await user.type(screen.getByTestId("tax-record-form-amount"), "500");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ source: "paye", category: "paye_bonus" }),
      { kind: "keep" },
    );
  });

  it("web's hint under a category that needs one", async () => {
    await draw(taxRecordFormStates.add);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("tax-record-form-source-savings"));
    await user.press(screen.getByTestId("tax-record-form-type-expense"));
    await user.press(screen.getByRole("button", { name: "Category and notes" }));
    expect(
      screen.getByText(
        "Kept for your records. Fees are not taken off savings interest or dividends for Income Tax.",
      ),
    ).toBeOnTheScreen();
  });

  describe("the linked account", () => {
    it("starts on the saved one, offers only accounts that fit, and saves the one picked", async () => {
      const onSave = jest.fn<undefined, [TaxRecordValues, ReceiptChange]>();
      await draw({ ...taxRecordFormStates.editLinked, onSave });
      expect(screen.getByText("Flat A")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "The property or mortgage this record is for. Its share on Accounts is used.",
        ),
      ).toBeOnTheScreen();
      // The saved record has notes, so "Category and notes" starts open.
      expect(screen.getByTestId("tax-record-form-notes")).toHaveDisplayValue(
        "Agent pays on the 6th",
      );
      await userEvent.setup().press(screen.getByTestId("tax-record-form-linked-account"));
      expect(screen.queryByTestId("tax-record-form-linked-account-option-easy-access")).toBeNull();
      await userEvent
        .setup()
        .press(screen.getByTestId("tax-record-form-linked-account-option-flat-a-mortgage"));
      expect(await savedLink(onSave)).toBe("flat-a-mortgage");
    });

    it("keeps the saved link when its account has not been read", async () => {
      const onSave = jest.fn<undefined, [TaxRecordValues, ReceiptChange]>();
      const { initial } = taxRecordFormStates.editLinked;
      await draw({ ...taxRecordFormStates.editLinked, accounts: [], onSave });
      expect(initial.accountId).not.toBeNull();
      expect(await savedLink(onSave)).toBe(initial.accountId);
    });

    it("clears the link when Not linked is picked", async () => {
      const onSave = jest.fn<undefined, [TaxRecordValues, ReceiptChange]>();
      await draw({ ...taxRecordFormStates.editLinked, onSave });
      await pickAccount("none");
      expect(await savedLink(onSave)).toBeNull();
    });

    it("clears a link that does not fit the source changed to", async () => {
      const onSave = jest.fn<undefined, [TaxRecordValues, ReceiptChange]>();
      await draw({ ...taxRecordFormStates.editLinked, onSave });
      const user = userEvent.setup();
      await user.press(screen.getByTestId("tax-record-form-source-savings"));
      expect(screen.getByText("Not linked")).toBeOnTheScreen();
      expect(screen.getByText("The account this income comes from.")).toBeOnTheScreen();
      expect(await savedLink(onSave)).toBeNull();
    });

    it("is not asked for on self-employed income", async () => {
      await draw({ ...taxRecordFormStates.add, accounts: taxRecordFormStates.editLinked.accounts });
      expect(screen.queryByTestId("tax-record-form-linked-account")).toBeNull();
    });
  });

  describe("Add and start another", () => {
    it("sends the record its own way, and not a blank one", async () => {
      const onSave = jest.fn();
      const onSaveAndAddAnother = jest.fn();
      await draw({ ...taxRecordFormStates.add, onSave, onSaveAndAddAnother });
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "Add and start another" }));
      expect(onSaveAndAddAnother).not.toHaveBeenCalled();
      await user.type(screen.getByTestId("tax-record-form-name"), "Design work");
      await user.type(screen.getByTestId("tax-record-form-amount"), "2000");
      await user.press(screen.getByRole("button", { name: "Add and start another" }));
      expect(onSaveAndAddAnother).toHaveBeenCalledTimes(1);
      expect(onSave).not.toHaveBeenCalled();
    });

    it("names the record before it, and is not offered while editing", async () => {
      await draw(taxRecordFormStates.addAnother);
      expect(screen.getByText("Design work added. Add the next record.")).toBeOnTheScreen();
      await screen.unmount();
      await draw({ ...taxRecordFormStates.editLinked, onSaveAndAddAnother: jest.fn() });
      expect(screen.queryByRole("button", { name: "Add and start another" })).toBeNull();
    });
  });

  it("edit offers Delete, which asks the screen", async () => {
    const onDelete = jest.fn();
    await draw({ ...taxRecordFormStates.editLinked, onDelete });
    await userEvent.setup().press(screen.getByTestId("tax-record-form-delete"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("offline: says so, and Save sends nothing", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.offline, onSave });
    expect(screen.getByTestId("tax-record-form-offline")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).not.toHaveBeenCalled();
  });

  describe("filled in from its receipt", () => {
    const READING = {
      merchant: "Bell Hardware",
      date: "2026-07-14",
      amount: 29.74,
      currency: "GBP",
      category: "travel_costs",
    };
    /** The form with a read the test ends, and its receipt chosen. */
    const withReceipt = async (props: Partial<TaxRecordFormProps> = {}) => {
      const read = deferred<ReadReceiptResponse>();
      const client = {
        ...receiptReaderClient(true),
        read: jest.fn<Promise<ReadReceiptResponse>, Parameters<ReceiptReadingClient["read"]>>(
          () => read.promise,
        ),
      };
      const onSave = jest.fn();
      await draw({
        ...taxRecordFormStates.addFromReceipt,
        receiptReading: client,
        onSave,
        ...props,
      });
      const user = userEvent.setup();
      await user.press(screen.getByTestId("tax-record-form-receipt-add"));
      await chooseReceiptSource(user, "photos");
      const answer = (over: Partial<ReceiptReading> = {}) =>
        act(async () => read.resolve({ status: "read", reading: { ...READING, ...over } }));
      return { client, onSave, user, answer };
    };

    it("fills in one payment on the receipt's date to check, and saves only on Save", async () => {
      const { onSave, user, answer } = await withReceipt();
      await user.press(screen.getByTestId("receipt-reader-fill"));
      // Save waits for the read.
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave).not.toHaveBeenCalled();
      await answer();
      expect(screen.getByTestId("receipt-reader-line")).toHaveTextContent(
        "Filled in the name, amount, date and category. Check them before you save.",
      );
      expect(screen.getByTestId("tax-record-form-category")).toBeOnTheScreen();
      expect(screen.getByTestId("tax-record-form-date-month").props.value).toBe("7");
      expect(onSave).not.toHaveBeenCalled();
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave.mock.calls).toEqual([
        [
          {
            name: "Bell Hardware",
            source: "self-employed",
            type: "expense",
            category: "travel_costs",
            amount: 29.74,
            date: "2026-07-14",
            frequency: "one-off",
            endDate: "",
            notes: "",
            accountId: null,
          },
          { kind: "upload", file: expect.objectContaining({ name: "till.jpg" }) },
        ],
      ]);
    });

    it("keeps what the person entered, a half-typed amount and date included", async () => {
      const { user, answer } = await withReceipt();
      await user.type(screen.getByTestId("tax-record-form-name"), "Shelves");
      await user.type(screen.getByTestId("tax-record-form-amount"), "12.345");
      await user.clear(screen.getByTestId("tax-record-form-date-day"));
      await user.press(screen.getByTestId("receipt-reader-fill"));
      await answer();
      expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Shelves");
      expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("12.345");
      expect(screen.getByTestId("tax-record-form-date-month").props.value).toBe("4");
      expect(screen.getByTestId("receipt-reader-line")).toHaveTextContent(
        "Filled in the category. Check it before you save.",
      );
    });

    it("clears the starting date it could not read, and never takes another currency's total", async () => {
      const { user, answer } = await withReceipt();
      await user.press(screen.getByTestId("receipt-reader-fill"));
      await answer({ date: null, amount: null, currency: "EUR" });
      expect(screen.getByTestId("tax-record-form-date-day").props.value).toBe("");
      expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("");
      expect(screen.getByTestId("receipt-reader-line")).toHaveTextContent(
        "Filled in the name and category. Check them before you save. This receipt is not in pounds, so add the amount in pounds yourself. We could not read the date.",
      );
    });

    it("another receipt starts again: the read before it is dropped, and its amount does not stay", async () => {
      const { client, user, answer } = await withReceipt({
        pickReceipt: jest.fn(async () => ready(2)).mockImplementationOnce(async () => ready(1)),
      });
      await user.press(screen.getByTestId("receipt-reader-fill"));
      await answer();
      expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("29.74");
      const replace = async () => {
        await user.press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user, "photos");
      };
      await replace();
      client.read.mockResolvedValueOnce({
        status: "read",
        reading: { ...READING, amount: null, currency: "EUR" },
      });
      await user.press(screen.getByTestId("receipt-reader-fill"));
      expect(client.read.mock.lastCall?.[0]).toEqual(file(2));
      expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("");

      client.read.mockImplementationOnce(neverSettles);
      await user.press(screen.getByTestId("receipt-reader-fill"));
      await user.press(screen.getByTestId("tax-record-form-type-income"));
      expect(client.read.mock.lastCall?.[2].aborted).toBe(true);
    });

    it("keeps what is typed while the receipt is read", async () => {
      const { user, answer } = await withReceipt();
      await user.press(screen.getByTestId("receipt-reader-fill"));
      await user.type(screen.getByTestId("tax-record-form-amount"), "12");
      await answer();
      expect(screen.getByTestId("tax-record-form-amount").props.value).toBe("12");
      expect(screen.getByTestId("tax-record-form-name").props.value).toBe("Bell Hardware");
    });

    it("keeps a PDF with the expense, and does not send it to be read", async () => {
      const file = {
        uri: "file:///cache/bill.pdf",
        name: "bill.pdf",
        mimeType: "application/pdf",
      } as const;
      const { client, onSave, user } = await withReceipt({
        initial: { ...taxRecordFormStates.addFromReceipt.initial, name: "Bill", amount: 25 },
        pickReceipt: async () => ({ kind: "ready", file }),
      });
      expect(screen.getByTestId("receipt-reader-line")).toHaveTextContent(
        "AI reads photos of receipts, not PDFs. Fill in the form yourself.",
      );
      expect(screen.queryByTestId("receipt-reader-fill")).toBeNull();
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(JSON.stringify(onSave.mock.calls)).toContain("bill.pdf");
      expect(client.read).not.toHaveBeenCalled();
    });

    it.each([
      ["first on an expense it can fill in", taxRecordFormStates.addFromReceipt, true],
      ["last without reading", taxRecordFormStates.addWithReceipt, false],
    ])("puts the receipt %s", async (_where, props, first) => {
      await draw(props);
      const order = screen
        .getAllByTestId(/^tax-record-form-(name|receipt)$/)
        .map((node) => String(node.props.testID));
      expect(order[0] === "tax-record-form-receipt").toBe(first);
    });

    it.each<[string, Partial<TaxRecordFormProps>]>([
      ["reading is off", { receiptReading: null }],
      ["the record is income", { initial: taxRecordFormStates.add.initial }],
      ["a saved record is being edited", { mode: "edit" }],
    ])("offers no reading when %s", async (_why, props) => {
      await withReceipt(props);
      expect(screen.getByText("till.jpg")).toBeOnTheScreen();
      expect(screen.queryByTestId("receipt-reader")).toBeNull();
    });
  });

  describe("the receipt", () => {
    const READY = {
      kind: "ready",
      file: { uri: "file:///cache/1.jpg", name: "till.jpg", mimeType: "image/jpeg" },
    } as const;

    it("has no receipt part without the pickers", async () => {
      await draw(taxRecordFormStates.add);
      expect(screen.queryByTestId("tax-record-form-receipt")).toBeNull();
    });

    it("Add receipt offers the camera, the photos and the files with Cancel, and shows web's hint", async () => {
      await draw(taxRecordFormStates.addWithReceipt);
      expect(screen.getByText("Receipt (optional)")).toBeOnTheScreen();
      expect(
        screen.getByText("An image, or a PDF up to 4 MB. We make images smaller before saving."),
      ).toBeOnTheScreen();
      const user = userEvent.setup();
      await user.press(screen.getByTestId("tax-record-form-receipt-add"));
      for (const label of ["Take a photo", "Choose a photo", "Choose a file", "Cancel"]) {
        expect(
          within(screen.getByTestId("tax-record-form-receipt-source-sheet")).getByRole("button", {
            name: label,
          }),
        ).toBeOnTheScreen();
      }
      await user.press(screen.getByTestId("tax-record-form-receipt-source-cancel"));
      expect(screen.queryByTestId("tax-record-form-receipt-source")).toBeNull();
    });

    it("a chosen file shows its name and Save sends it as an upload", async () => {
      const onSave = jest.fn();
      const pickReceipt = jest.fn(async () => READY);
      await draw({ ...taxRecordFormStates.addWithReceipt, pickReceipt, onSave });
      const user = userEvent.setup();
      await fillIn(user);
      await user.press(screen.getByTestId("tax-record-form-receipt-add"));
      await chooseReceiptSource(user, "photos");
      expect(pickReceipt).toHaveBeenCalledWith("photos");
      expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: "Printer ink" }), {
        kind: "upload",
        file: READY.file,
      });
    });

    it("a refused file shows web's words and Save keeps the receipt as it was", async () => {
      const onSave = jest.fn();
      const pickReceipt = jest.fn(async () => ({
        kind: "refused" as const,
        error: "Use a PNG, JPEG, WebP or PDF file.",
      }));
      await draw({ ...taxRecordFormStates.addWithReceipt, pickReceipt, onSave });
      const user = userEvent.setup();
      await fillIn(user);
      await user.press(screen.getByTestId("tax-record-form-receipt-add"));
      await chooseReceiptSource(user, "files");
      expect(await screen.findByText("Use a PNG, JPEG, WebP or PDF file.")).toBeOnTheScreen();
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave).toHaveBeenCalledWith(expect.anything(), { kind: "keep" });
    });

    it("Save waits while an image is made smaller, and says the file is being got ready", async () => {
      const onSave = jest.fn();
      const pickReceipt = jest.fn(neverSettles);
      await draw({ ...taxRecordFormStates.addWithReceipt, pickReceipt, onSave });
      const user = userEvent.setup();
      await fillIn(user);
      await user.press(screen.getByTestId("tax-record-form-receipt-add"));
      await chooseReceiptSource(user, "camera");
      expect(screen.getByTestId("tax-record-form-receipt-status")).toHaveTextContent(
        "Getting the file ready.",
      );
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave).not.toHaveBeenCalled();
    });

    it("a receipt being got ready, or removed, holds the sheet against a pull", async () => {
      const edited = jest.fn();
      const inSheet = (props: TaxRecordFormProps) =>
        render(
          <ThemeProvider scheme="light">
            <SheetEditContext.Provider value={edited}>
              <TaxRecordForm {...props} />
            </SheetEditContext.Provider>
          </ThemeProvider>,
        );
      const user = userEvent.setup();
      await inSheet({ ...taxRecordFormStates.addWithReceipt, pickReceipt: jest.fn(neverSettles) });
      await user.press(screen.getByTestId("tax-record-form-receipt-add"));
      expect(edited).not.toHaveBeenCalled();
      await chooseReceiptSource(user, "camera");
      expect(edited).toHaveBeenCalledTimes(1);
      await screen.unmount();
      await inSheet(taxRecordFormStates.editWithReceipt);
      await user.press(screen.getByTestId("tax-record-form-receipt-remove"));
      expect(edited).toHaveBeenCalledTimes(2);
    });

    it("a stored receipt shows its name and View receipt; Remove receipt makes Save clear it", async () => {
      const onSave = jest.fn();
      const onViewReceipt = jest.fn();
      await draw({ ...taxRecordFormStates.editWithReceipt, onSave, onViewReceipt });
      expect(screen.getByText("ink-receipt.jpg")).toBeOnTheScreen();
      const user = userEvent.setup();
      await user.press(screen.getByTestId("tax-record-form-receipt-view"));
      expect(onViewReceipt).toHaveBeenCalledTimes(1);
      await user.press(screen.getByTestId("tax-record-form-receipt-remove"));
      expect(screen.queryByText("ink-receipt.jpg")).toBeNull();
      expect(screen.getByTestId("tax-record-form-receipt-add")).toBeOnTheScreen();
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave).toHaveBeenCalledWith(expect.anything(), { kind: "clear" });
    });

    it("a stored receipt left alone is kept; Replace sends the new file", async () => {
      const onSave = jest.fn();
      const pickReceipt = jest.fn(async () => READY);
      await draw({ ...taxRecordFormStates.editWithReceipt, onSave, pickReceipt });
      const user = userEvent.setup();
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave).toHaveBeenLastCalledWith(expect.anything(), { kind: "keep" });
      await user.press(screen.getByTestId("tax-record-form-receipt-replace"));
      await chooseReceiptSource(user, "camera");
      expect(await screen.findByText("till.jpg")).toBeOnTheScreen();
      // A new file is not the stored one: nothing to view until it is saved.
      expect(screen.queryByTestId("tax-record-form-receipt-view")).toBeNull();
      await user.press(screen.getByTestId("tax-record-form-save"));
      expect(onSave).toHaveBeenLastCalledWith(expect.anything(), {
        kind: "upload",
        file: READY.file,
      });
    });

    describe("the files it chose", () => {
      it("removes the chosen file when it is replaced, keeping the new one", async () => {
        const discardReceipt = jest.fn();
        const pickReceipt = jest
          .fn()
          .mockResolvedValueOnce(ready(1))
          .mockResolvedValueOnce(ready(2));
        await draw({ ...taxRecordFormStates.addWithReceipt, pickReceipt, discardReceipt });
        const user = userEvent.setup();
        await user.press(screen.getByTestId("tax-record-form-receipt-add"));
        await chooseReceiptSource(user, "photos");
        expect(await screen.findByText("till-1.jpg")).toBeOnTheScreen();
        expect(discardReceipt).not.toHaveBeenCalled();
        await user.press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user, "files");
        expect(await screen.findByText("till-2.jpg")).toBeOnTheScreen();
        expect(discardReceipt).toHaveBeenCalledTimes(1);
        expect(discardReceipt).toHaveBeenCalledWith(file(1));
      });

      it("keeps the chosen file when the replacement is refused", async () => {
        const discardReceipt = jest.fn();
        const pickReceipt = jest
          .fn()
          .mockResolvedValueOnce(ready(1))
          .mockResolvedValueOnce({ kind: "refused", error: "Use a PNG, JPEG, WebP or PDF file." });
        await draw({ ...taxRecordFormStates.addWithReceipt, pickReceipt, discardReceipt });
        const user = userEvent.setup();
        await user.press(screen.getByTestId("tax-record-form-receipt-add"));
        await chooseReceiptSource(user, "photos");
        expect(await screen.findByText("till-1.jpg")).toBeOnTheScreen();
        await user.press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user, "files");
        expect(await screen.findByText("Use a PNG, JPEG, WebP or PDF file.")).toBeOnTheScreen();
        expect(discardReceipt).not.toHaveBeenCalled();
      });

      it("removes the chosen file when Remove receipt is pressed, and only that once", async () => {
        const discardReceipt = jest.fn();
        const pickReceipt = jest.fn(async () => ready(1));
        const view = await draw({
          ...taxRecordFormStates.addWithReceipt,
          pickReceipt,
          discardReceipt,
        });
        const user = userEvent.setup();
        await user.press(screen.getByTestId("tax-record-form-receipt-add"));
        await chooseReceiptSource(user, "photos");
        expect(await screen.findByText("till-1.jpg")).toBeOnTheScreen();
        await user.press(screen.getByTestId("tax-record-form-receipt-remove"));
        expect(discardReceipt).toHaveBeenCalledTimes(1);
        expect(discardReceipt).toHaveBeenCalledWith(file(1));
        // Nothing is chosen any more, so closing the form removes nothing more.
        await view.unmount();
        expect(discardReceipt).toHaveBeenCalledTimes(1);
      });

      it("removes the chosen file when the form closes without saving", async () => {
        const discardReceipt = jest.fn();
        const pickReceipt = jest.fn(async () => ready(1));
        const view = await draw({
          ...taxRecordFormStates.addWithReceipt,
          pickReceipt,
          discardReceipt,
        });
        const user = userEvent.setup();
        await user.press(screen.getByTestId("tax-record-form-receipt-add"));
        await chooseReceiptSource(user, "photos");
        expect(await screen.findByText("till-1.jpg")).toBeOnTheScreen();
        await view.unmount();
        expect(discardReceipt).toHaveBeenCalledTimes(1);
        expect(discardReceipt).toHaveBeenCalledWith(file(1));
      });

      it("removes nothing on close when no file was chosen", async () => {
        const discardReceipt = jest.fn();
        const view = await draw({ ...taxRecordFormStates.addWithReceipt, discardReceipt });
        await view.unmount();
        expect(discardReceipt).not.toHaveBeenCalled();
      });

      it("removes a file that came in after the form closed", async () => {
        const discardReceipt = jest.fn();
        const pending = deferred<ReturnType<typeof ready>>();
        const pickReceipt = jest.fn(() => pending.promise);
        const view = await draw({
          ...taxRecordFormStates.addWithReceipt,
          pickReceipt,
          discardReceipt,
        });
        const user = userEvent.setup();
        await user.press(screen.getByTestId("tax-record-form-receipt-add"));
        await chooseReceiptSource(user, "photos");
        await view.unmount();
        expect(discardReceipt).not.toHaveBeenCalled();
        await act(async () => {
          pending.resolve(ready(1));
        });
        expect(discardReceipt).toHaveBeenCalledTimes(1);
        expect(discardReceipt).toHaveBeenCalledWith(file(1));
      });

      it("removes a file whose pick was overtaken by Remove receipt", async () => {
        const discardReceipt = jest.fn();
        const pending = deferred<ReturnType<typeof ready>>();
        const pickReceipt = jest.fn(() => pending.promise);
        await draw({ ...taxRecordFormStates.editWithReceipt, pickReceipt, discardReceipt });
        const user = userEvent.setup();
        await user.press(screen.getByTestId("tax-record-form-receipt-replace"));
        await chooseReceiptSource(user, "photos");
        await user.press(screen.getByTestId("tax-record-form-receipt-remove"));
        await act(async () => {
          pending.resolve(ready(1));
        });
        expect(discardReceipt).toHaveBeenCalledTimes(1);
        expect(discardReceipt).toHaveBeenCalledWith(file(1));
        expect(screen.queryByText("till-1.jpg")).toBeNull();
      });
    });

    it("a connection lost while choosing closes the choice, and it stays closed once back", async () => {
      const { rerender } = await render(choosingForm(false));
      await userEvent.setup().press(screen.getByTestId("tax-record-form-receipt-add"));
      expect(screen.getByTestId("tax-record-form-receipt-source")).toBeOnTheScreen();
      await rerender(choosingForm(true));
      expect(screen.queryByTestId("tax-record-form-receipt-source")).toBeNull();
      await rerender(choosingForm(false));
      expect(screen.queryByTestId("tax-record-form-receipt-source")).toBeNull();
    });

    it("offline, the receipt buttons are off", async () => {
      await draw({ ...taxRecordFormStates.editWithReceipt, offline: true });
      for (const id of ["replace", "remove"]) {
        expect(screen.getByTestId(`tax-record-form-receipt-${id}`)).toBeDisabled();
      }
    });
  });

  it.each(Object.entries(taxRecordFormStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<TaxRecordForm {...props} />);
  });
});
