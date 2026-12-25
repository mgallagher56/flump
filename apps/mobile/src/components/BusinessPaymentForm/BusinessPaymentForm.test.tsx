import { cleanup, render, screen, userEvent } from "@testing-library/react-native";
import { ACME, HOSTING, PRIYA } from "../../data/businessTestData";
import { chooseReceiptSource } from "../../testing/receiptSource";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessPaymentForm } from "./BusinessPaymentForm";
import type { BusinessPaymentFormProps } from "./BusinessPaymentForm";
import { businessPaymentFormStates } from "./BusinessPaymentForm.states";

const f = (name: string) => `business-payment-form-${name}`;
const field = (name: string) => screen.getByTestId(f(name));
const SOFTWARE = ACME.costs[1]?.id ?? "";
const APP_STORE = ACME.costs[4]?.id ?? "";
const KEEP = { kind: "keep" };

async function show(over: Partial<BusinessPaymentFormProps> = {}) {
  const props = {
    ...businessPaymentFormStates.add,
    onSave: jest.fn(),
    onDelete: jest.fn(),
    onInvalid: jest.fn(),
    onCancel: jest.fn(),
    ...over,
  };
  await render(
    <ThemeProvider scheme="light">
      <BusinessPaymentForm {...props} />
    </ThemeProvider>,
  );
  const user = userEvent.setup();
  const pickCost = async (id: string) => {
    await user.press(field("cost"));
    await user.press(screen.getByTestId(f(`cost-option-${id}`)));
  };
  return { props, user, pickCost };
}

describe("BusinessPaymentForm", () => {
  it("asks which of several people paid, the reader being Me", async () => {
    const { props, user } = await show({ ...businessPaymentFormStates.shared, onSave: jest.fn() });
    expect(field("who-paid")).toHaveTextContent(/Me/);
    await user.press(field("who-paid"));
    await user.press(field(`who-paid-option-${PRIYA}`));
    await user.press(field("submit"));
    expect(props.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ paidBy: "owner", paidByMemberId: PRIYA }),
      KEEP,
    );
  });

  it("leaves a new payment of the reader's own to the server, which knows who owns it by then", async () => {
    const { props, user } = await show({
      ...businessPaymentFormStates.shared,
      payment: null,
      onSave: jest.fn(),
    });
    await user.type(field("name"), "Train");
    await user.type(field("amount"), "5");
    await user.press(field("who-paid"));
    await user.press(field("who-paid-option-owner"));
    await user.press(field("submit"));
    const [sent] = jest.mocked(props.onSave).mock.lastCall ?? [];
    expect(sent).toMatchObject({ paidBy: "owner" });
    expect(sent).not.toHaveProperty("paidByMemberId");
  });

  it("needs what it was for, an amount and a full date", async () => {
    const { props, user } = await show();
    await user.clear(field("date-year"));
    await user.press(field("submit"));
    expect(screen.getByText("Enter what it was for.")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeOnTheScreen();
    expect(screen.getByText("Enter the full date it was paid.")).toBeOnTheScreen();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("fills in what the chosen cost says, and saves it as paid today by the business", async () => {
    const { props, user, pickCost } = await show();
    await pickCost(HOSTING);
    await user.press(field("submit"));
    expect(props.onSave).toHaveBeenCalledWith(
      {
        costId: HOSTING,
        name: "Hosting",
        paidTo: "Railway",
        amount: 4.6,
        original: null,
        paidOn: "2026-12-22",
        paidBy: "business",
        sharePercent: null,
        repaidOn: null,
        notes: null,
      },
      KEEP,
    );
  });

  it("another cost replaces what the last one filled in, and nothing that was typed", async () => {
    const { pickCost, user } = await show();
    await pickCost(APP_STORE);
    expect(field("amount").props.value).toBe("99");
    await user.clear(field("name"));
    await user.type(field("name"), "Developer fee");
    await pickCost("none");
    await pickCost(SOFTWARE);
    expect(field("name").props.value).toBe("Developer fee");
    expect(field("paid-to").props.value).toBe("");
    expect(field("amount").props.value).toBe("180");
    expect(field("share").props.value).toBe("60");
  });

  it("asks when it was paid back only for a payment the person made", async () => {
    const { props, user, pickCost } = await show();
    await pickCost(HOSTING);
    expect(screen.queryByTestId(f("repaid"))).toBeNull();
    await user.press(field("paid-by-owner"));
    await user.type(field("repaid-day"), "3");
    await user.press(field("submit"));
    expect(screen.getByText("Enter a full date, or leave it empty.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    // Half a date goes with its field, and is not held against the form when it comes back.
    await user.press(field("paid-by-business"));
    await user.press(field("paid-by-owner"));
    await user.press(field("submit"));
    expect(props.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ paidBy: "owner", repaidOn: null }),
      KEEP,
    );
  });

  it("sends a chosen receipt, and takes a stored one off", async () => {
    const file = { uri: "file:///cache/a.jpg", name: "a.jpg", mimeType: "image/jpeg" as const };
    const [, payment = null] = ACME.payments;
    const { props, user } = await show({
      payment,
      pickReceipt: async () => ({ kind: "ready", file }),
    });
    expect(screen.getByText("railway.pdf")).toBeOnTheScreen();
    await user.press(field("receipt-replace"));
    await chooseReceiptSource(user, "photos", f("receipt"));
    await user.press(field("submit"));
    expect(props.onSave).toHaveBeenLastCalledWith(expect.anything(), { kind: "upload", file });
    await user.press(field("receipt-remove"));
    await user.press(field("submit"));
    expect(props.onSave).toHaveBeenLastCalledWith(expect.anything(), { kind: "clear" });
  });

  it("opens an edit on what is saved, and saves it unchanged", async () => {
    for (const payment of ACME.payments) {
      const {
        id: _id,
        createdAt: _made,
        updatedAt: _version,
        receiptFilename: _file,
        receiptMimeType: _type,
        paidByMemberId: _payer,
        ...fields
      } = payment;
      const { props, user } = await show({ payment });
      await user.press(field("submit"));
      expect(props.onSave).toHaveBeenCalledWith(fields, KEEP);
      await cleanup();
    }
  });

  it.each(Object.entries(businessPaymentFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessPaymentForm {...props} />);
    },
  );
});
