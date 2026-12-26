import { SaveBusinessPaymentRequest } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ACME, HOSTING, IDLE, PEOPLE, PRIYA, SAM, TODAY } from "../../business.fixtures";
import { BusinessPaymentDialog } from "./BusinessPaymentDialog";

type Props = ComponentProps<typeof BusinessPaymentDialog>;
const open = (over: Partial<Props> = {}) => {
  const onSave = vi.fn<Props["onSave"]>();
  render(
    <BusinessPaymentDialog
      open
      costs={ACME.costs}
      currency="GBP"
      faces={{ ownerName: null, people: [], memberId: null }}
      formKey="a"
      payment="new"
      state={IDLE}
      today={TODAY}
      onCancel={vi.fn()}
      onDelete={vi.fn()}
      onSave={onSave}
      {...over}
    />,
  );
  return { user: userEvent.setup(), onSave };
};
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name, { exact: false });
const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const press = (name: string) => screen.getByRole("button", { name });
const PDF = new File(["%PDF"], "bill.pdf", { type: "application/pdf" });
const [OWED, LAPTOP] = ACME.payments;

describe("<BusinessPaymentDialog />", () => {
  it("fills in the form from the cost, and sends it with its receipt", async () => {
    const { user, onSave } = open();
    await user.selectOptions(field("Which cost is it for?"), "Hosting");
    expect([box("What was it for?").value, box("Paid to").value]).toEqual(["Hosting", "Railway"]);
    await user.click(screen.getByRole("radio", { name: "Me" }));
    await user.upload(field("Upload a file"), PDF);
    await screen.findByText("bill.pdf");
    await user.click(press("Save"));
    const [payload, receipt] = onSave.mock.lastCall ?? [];
    expect(SaveBusinessPaymentRequest.parse(payload)).toEqual({
      costId: HOSTING,
      name: "Hosting",
      paidTo: "Railway",
      amount: 4.6,
      original: null,
      paidOn: TODAY,
      paidBy: "owner",
      sharePercent: null,
      repaidOn: null,
      notes: null,
    });
    expect(receipt).toBe(PDF);
  });

  it("changes what the last cost filled in, and keeps what was typed", async () => {
    const { user } = open();
    const pick = field("Which cost is it for?");
    await user.selectOptions(pick, "Hosting");
    await user.clear(box("What was it for?"));
    await user.type(box("What was it for?"), "December");
    await user.selectOptions(pick, "None of these");
    await user.selectOptions(pick, "App store");
    expect(box("What was it for?").value).toBe("December");
    expect(box("Paid to").value).toBe("Apple");
    expect(box("Amount").value).toBe("99");
    expect(field("Currency").value).toBe("USD");
  });

  it("names who paid once there are other people, the reader first", async () => {
    const faces = { ownerName: "Alex", people: PEOPLE, memberId: PRIYA };
    const { user, onSave } = open({ faces, payment: { ...OWED, paidByMemberId: null } });
    const who = field("Who paid?");
    expect([...who.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
      "The business",
      "Me",
      "Alex",
      "Sam",
    ]);
    const sent = async (choice: string) => {
      await user.selectOptions(who, choice);
      await user.click(press("Save"));
      return SaveBusinessPaymentRequest.parse(onSave.mock.lastCall?.[0]);
    };
    expect(await sent("Alex")).toMatchObject({ paidBy: "owner", paidByMemberId: null });
    expect(await sent("Me")).toMatchObject({ paidBy: "owner", paidByMemberId: PRIYA });
    expect(await sent("Sam")).toMatchObject({ paidBy: "owner", paidByMemberId: SAM });
    expect(await sent("The business")).not.toHaveProperty("paidByMemberId");
  });

  it("leaves a new payment of the reader's own to the server, which knows who owns it by then", async () => {
    const faces = { ownerName: "Alex", people: PEOPLE, memberId: null };
    const { user, onSave } = open({ faces });
    await user.type(field("What was it for?"), "Train");
    await user.type(box("Amount"), "5");
    await user.selectOptions(field("Who paid?"), "Me");
    await user.click(press("Save"));
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ paidBy: "owner" });
    expect(onSave.mock.lastCall?.[0]).not.toHaveProperty("paidByMemberId");
    await user.selectOptions(field("Who paid?"), "Priya");
    await user.click(press("Save"));
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ paidByMemberId: PRIYA });
  });

  it("holds back a payment with no name, amount or date", async () => {
    const { user, onSave } = open();
    fireEvent.change(field("Date paid"), { target: { value: "" } });
    await user.click(press("Save"));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter what it was for.")).toBeDefined();
    expect(screen.getByText("Enter the full date it was paid.")).toBeDefined();
  });

  it("drops the date it was paid back once the business is said to have paid", async () => {
    const { user, onSave } = open({ payment: { ...OWED, repaidOn: "2026-12-10" } });
    expect(field("Date the business paid it back").value).toBe("2026-12-10");
    await user.click(screen.getByRole("radio", { name: "The business" }));
    await user.click(press("Save"));
    expect(onSave.mock.lastCall?.[0]).toMatchObject({ paidBy: "business", repaidOn: null });
    expect(onSave.mock.lastCall?.[1]).toBeNull();
  });

  it("opens the saved receipt, and says when it is to come off", async () => {
    const { user, onSave } = open({ payment: OWED });
    const view = screen.getByRole("link", { name: "View hosting december.pdf" });
    expect(view.getAttribute("href")).toBe(`/app/business/receipts/${OWED.id}`);
    await user.click(press("Remove receipt"));
    expect(screen.queryByRole("link")).toBeNull();
    await user.click(press("Save"));
    expect(onSave.mock.lastCall?.[1]).toBe("remove");
  });

  it("forgets a file chosen and removed before saving", async () => {
    const { user, onSave } = open({ payment: LAPTOP });
    await user.upload(field("Upload a file"), PDF);
    await user.click(await screen.findByRole("button", { name: "Remove receipt" }));
    await user.click(press("Save"));
    expect(onSave.mock.lastCall?.[1]).toBeNull();
  });

  it("says why a file cannot be used", async () => {
    open();
    const wrong = new File(["x"], "notes.txt", { type: "text/plain" });
    fireEvent.change(field("Upload a file"), { target: { files: [wrong] } });
    expect(await screen.findByText("Use a PNG, JPEG, WebP or PDF file.")).toBeDefined();
  });

  it("saves a payment whose cost has gone as one for none of them", async () => {
    const { user, onSave } = open({ payment: OWED, costs: ACME.costs.slice(1) });
    await user.click(press("Save"));
    expect(onSave.mock.lastCall?.[0].costId).toBeNull();
  });
});
