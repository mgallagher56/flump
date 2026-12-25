import type { BusinessOverviewResponse } from "@flump/api-contract";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { Alert, ScrollView } from "react-native";
import {
  ACME,
  DOMAIN_PAID,
  HOSTING,
  HOSTING_PAID,
  HOSTING_PAYMENT,
  TODAY,
  VERSION,
} from "../../data/businessTestData";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { ReceiptDevice } from "../../data/receiptFiles";
import { chooseReceiptSource } from "../../testing/receiptSource";
import { Business } from "./Business";

const LATER = "2026-12-20T12:00:00.000Z";
const FAILED = "We could not save that. Check your connection and try again.";
const FILE = {
  uri: "file:///cache/a.jpg",
  name: "till & co.jpg",
  mimeType: "image/jpeg" as const,
};
const HOSTING_URL = `/business/payments/${HOSTING_PAID}`;
const noop = () => undefined;
const down = () => fail("unavailable", 503);
const only = (id: string) => ({ ...ACME, payments: ACME.payments.filter((p) => p.id !== id) });

let held: BusinessOverviewResponse;
beforeEach(() => {
  held = ACME;
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

async function show(routes: Parameters<typeof fakeApi>[0] = {}) {
  const all = {
    "GET /user-profile": () => ({ currency: "GBP" }),
    "GET /business": () => held,
    ...routes,
  };
  const api = fakeApi(all);
  const uploads = fakeApi(all);
  const receipts: ReceiptDevice = {
    uploadApi: uploads.client,
    bytesOf: jest.fn(async () => new Blob(["x"])),
    pick: jest.fn<ReturnType<ReceiptDevice["pick"]>, []>(async () => ({
      kind: "picked",
      file: { uri: FILE.uri, name: FILE.name, mimeType: null, size: 1, source: "photos" },
    })),
    prepare: jest.fn<ReturnType<ReceiptDevice["prepare"]>, []>(async () => ({
      kind: "ready",
      file: FILE,
    })),
    download: jest.fn<ReturnType<ReceiptDevice["download"]>, []>(async () => ({
      kind: "ready",
      uri: "file:///cache/receipts/receipt-1.pdf",
    })),
    discard: jest.fn(async () => undefined),
    discardChosen: jest.fn(async () => undefined),
    open: jest.fn<ReturnType<ReceiptDevice["open"]>, []>(async () => "shared"),
  };
  const tree = withApi(
    <Business
      page="payments"
      offline={false}
      onRetry={noop}
      onSignOut={noop}
      onOpenPage={noop}
      webAppOrigin={null}
      now={() => new Date(`${TODAY}T12:00:00.000Z`)}
    />,
    api.client,
    testQueryClient(),
    receipts,
  );
  await render(tree.ui);
  const sent = () => api.calls.filter((c) => c.method !== "GET");
  return { sent, uploads: uploads.calls, receipts, user: userEvent.setup() };
}
type User = Awaited<ReturnType<typeof show>>["user"];

const form = (name: string) => screen.getByTestId(`business-payment-form-${name}`);
const repay = (name: string) => screen.getByTestId(`business-repay-form-${name}`);
const addFromHosting = async (user: User) => {
  await user.press(await screen.findByTestId("business-add-payment"));
  await user.press(form("cost"));
  await user.press(form(`cost-option-${HOSTING}`));
};
const chooseReceipt = async (user: User, press: "add" | "replace") => {
  await user.press(form(`receipt-${press}`));
  await chooseReceiptSource(user, "photos", "business-payment-form-receipt");
};
const openPayment = async (user: User, id: string) =>
  user.press(await screen.findByTestId(`business-payment-${id}`));

describe("Business payments", () => {
  it("charts the business's part of what was paid each month", async () => {
    await show();
    // November 103.40 + 60% of 180.00 = 211.40; December 4.60 + 50% of 9.60 = 9.40.
    expect(
      await screen.findByLabelText(
        "Paid each month. £220.80 paid from October 2026 to December 2026. The largest month was November 2026, at £211.40.",
      ),
    ).toBeOnTheScreen();
  });

  it("shows what is owed back, what has been paid and each payment's part for the business", async () => {
    await show();
    expect(await screen.findByLabelText("2 payments you made, £108.20")).toBeOnTheScreen();
    expect(screen.getByText("£220.80 paid so far, in 4 payments.")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "Domain, Paid 10 Dec 2026, priced at US$12.00, 50% of £9.60, £4.80, owed back to you",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "December hosting, Paid 3 Dec 2026 to Railway, with a receipt, £4.60",
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText("paid back 30 Nov 2026")).toBeOnTheScreen();
  });

  it("asks for nothing back when nothing is owed, and says there are no payments yet", async () => {
    held = { ...ACME, payments: [] };
    await show();
    expect(await screen.findByText("No payments yet")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-owed")).toBeNull();
  });

  it("keeps all but the latest eight behind Show all payments", async () => {
    held = {
      ...ACME,
      payments: Array.from({ length: 9 }, (_, i) => ({
        ...HOSTING_PAYMENT,
        id: `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
        name: `Payment ${i + 1}`,
      })),
    };
    const { user } = await show();
    expect(await screen.findByText("Payment 8")).toBeOnTheScreen();
    expect(screen.queryByText("Payment 9")).toBeNull();
    await user.press(screen.getByText("Show all payments"));
    expect(screen.getByText("Payment 9")).toBeOnTheScreen();
  });

  it("adds a payment, then its receipt for the version just saved", async () => {
    const { sent, uploads, receipts, user } = await show({
      "POST /business/payments": () => ({ payment: { ...HOSTING_PAYMENT, updatedAt: LATER } }),
      [`PUT ${HOSTING_URL}/receipt`]: () => ({ payment: HOSTING_PAYMENT }),
    });
    await addFromHosting(user);
    await chooseReceipt(user, "add");
    await user.press(form("submit"));
    expect(await screen.findByText("Payment added")).toBeOnTheScreen();
    expect(sent()).toMatchObject([
      { method: "POST", body: { costId: HOSTING, amount: 4.6, paidOn: TODAY } },
    ]);
    expect(uploads).toMatchObject([
      {
        method: "PUT",
        path: `${HOSTING_URL}/receipt`,
        ifMatch: `"${LATER}"`,
        upload: {
          contentType: "image/jpeg",
          headers: { "X-Receipt-Filename": "till%20%26%20co.jpg" },
        },
      },
    ]);
    expect(receipts.discardChosen).toHaveBeenCalledWith(FILE);
    expect(screen.queryByTestId("business-receipt-notice")).toBeNull();
  });

  it("keeps the key and the receipt through a lost answer, then never adds it twice", async () => {
    let answer: () => object = down;
    const { sent, uploads, receipts, user } = await show({
      "POST /business/payments": () => answer(),
      [`PUT ${HOSTING_URL}/receipt`]: () => ({ payment: HOSTING_PAYMENT }),
    });
    await addFromHosting(user);
    await chooseReceipt(user, "add");
    await user.press(form("submit"));
    expect(await screen.findByText(FAILED)).toBeOnTheScreen();
    expect(uploads).toHaveLength(0);
    expect(receipts.discardChosen).not.toHaveBeenCalled();
    answer = () => ({ payment: HOSTING_PAYMENT });
    await user.press(form("submit"));
    expect(await screen.findByText("Payment added")).toBeOnTheScreen();
    expect(uploads).toHaveLength(1);
    await addFromHosting(user);
    await user.press(form("submit"));
    await screen.findByText("Payment added");
    const [first, second, third] = sent().map((c) => c.idempotencyKey);
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it.each([
    [
      "the file is refused",
      () => fail("client", 413, "receipt_too_large"),
      /^We saved the record but not the receipt, because the file is too large/,
    ],
    [
      "the free receipts are used up",
      () => fail("client", 403, "plan_limit_reached"),
      /You have attached 20 receipts this tax year/,
    ],
    ["it changed meanwhile", () => fail("client", 412), /changed while its receipt was on the way/],
  ])("says on the page why a receipt did not save: %s", async (_name, answer, words) => {
    const { user } = await show({
      [`PATCH ${HOSTING_URL}`]: () => ({ payment: HOSTING_PAYMENT }),
      [`PUT ${HOSTING_URL}/receipt`]: answer,
    });
    await openPayment(user, HOSTING_PAID);
    await chooseReceipt(user, "replace");
    await user.press(form("submit"));
    expect(await screen.findByTestId("business-receipt-notice")).toHaveTextContent(words);
    expect(screen.getByText("Payment saved. Check its receipt.")).toBeOnTheScreen();
    // It stays until the next save.
    await openPayment(user, HOSTING_PAID);
    await user.press(form("cancel"));
    expect(screen.getByTestId("business-receipt-notice")).toBeOnTheScreen();
    await openPayment(user, HOSTING_PAID);
    await user.press(form("submit"));
    expect(await screen.findByText("Payment saved")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-receipt-notice")).toBeNull();
  });

  it("takes a stored receipt off after the payment saves", async () => {
    const { sent, user } = await show({
      [`PATCH ${HOSTING_URL}`]: () => ({ payment: HOSTING_PAYMENT }),
      [`DELETE ${HOSTING_URL}/receipt`]: () => ({ payment: HOSTING_PAYMENT }),
    });
    await openPayment(user, HOSTING_PAID);
    await user.press(form("receipt-remove"));
    await user.press(form("submit"));
    expect(await screen.findByText("Payment saved")).toBeOnTheScreen();
    expect(sent().map((c) => `${c.method} ${c.path}`)).toEqual([
      `PATCH ${HOSTING_URL}`,
      `DELETE ${HOSTING_URL}/receipt`,
    ]);
    expect(sent()[0]?.ifMatch).toBe(`"${VERSION}"`);
  });

  it("opens a stored receipt, and deletes its file when it closes", async () => {
    const { receipts, user } = await show();
    await openPayment(user, HOSTING_PAID);
    await user.press(form("receipt-view"));
    expect(await screen.findByText("Receipt for December hosting")).toBeOnTheScreen();
    expect(receipts.download).toHaveBeenCalledWith(`${HOSTING_URL}/receipt`, "application/pdf");
    await user.press(screen.getByTestId("tax-receipt-viewer-close"));
    expect(receipts.discard).toHaveBeenCalledWith("file:///cache/receipts/receipt-1.pdf");
    expect(form("name")).toBeOnTheScreen();
  });

  it("keeps what was typed when the payment was changed somewhere else, and saves over the latest", async () => {
    let first = true;
    const { sent, user } = await show({
      [`PATCH ${HOSTING_URL}`]: () => {
        if (!first) {
          return { payment: HOSTING_PAYMENT };
        }
        first = false;
        const payments = ACME.payments.map((p) =>
          p.id === HOSTING_PAID ? { ...p, updatedAt: LATER } : p,
        );
        held = { ...ACME, payments };
        return fail("client", 412);
      },
    });
    await openPayment(user, HOSTING_PAID);
    await user.type(form("notes"), "Card");
    await user.press(form("submit"));
    expect(await screen.findByText(/changed somewhere else/)).toBeOnTheScreen();
    expect(form("notes").props.value).toBe("Card");
    await user.press(form("submit"));
    expect(await screen.findByText("Payment saved")).toBeOnTheScreen();
    expect(sent().map((c) => c.ifMatch)).toEqual([`"${VERSION}"`, `"${LATER}"`]);
  });

  it("says a payment was deleted somewhere else", async () => {
    const { user } = await show({
      [`PATCH ${HOSTING_URL}`]: () => {
        held = only(HOSTING_PAID);
        return fail("client", 404);
      },
    });
    await openPayment(user, HOSTING_PAID);
    await user.press(form("submit"));
    expect(await screen.findByText(/^That payment was deleted somewhere else/)).toBeOnTheScreen();
  });

  it("asks before it deletes a payment and its receipt, and says so though the answer was lost", async () => {
    const { user } = await show({
      [`DELETE ${HOSTING_URL}`]: () => {
        held = only(HOSTING_PAID);
        return down();
      },
    });
    await openPayment(user, HOSTING_PAID);
    await user.press(form("delete"));
    const [title, message, buttons] = jest.mocked(Alert.alert).mock.calls.at(-1) ?? [];
    expect([title, message]).toEqual([
      "Delete December hosting?",
      "It goes for good, and so does its receipt.",
    ]);
    await act(async () => {
      buttons?.find((b) => b.text === "Delete payment")?.onPress?.();
    });
    expect(await screen.findByText("Payment deleted")).toBeOnTheScreen();
  });

  describe("marking as paid back", () => {
    const REPAY = "POST /business/payments/repaid";
    const repaid = {
      ...ACME,
      payments: ACME.payments.map((p) => ({ ...p, repaidOn: p.repaidOn ?? TODAY })),
    };

    it("sends the payments and the total that were on the page", async () => {
      const { sent, user } = await show({
        [REPAY]: () => {
          held = repaid;
          return { payments: [] };
        },
      });
      await user.press(await screen.findByTestId("business-repay"));
      expect(repay("owed")).toHaveTextContent("£108.20 for 2 payments");
      await user.press(repay("submit"));
      expect(await screen.findByText("Marked as paid back")).toBeOnTheScreen();
      expect(sent()[0]?.body).toEqual({
        paymentIds: [DOMAIN_PAID, ACME.payments[2]?.id],
        total: 108.2,
        repaidOn: TODAY,
      });
      expect(screen.queryByTestId("business-owed")).toBeNull();
    });

    it("says it is done, at the top of the page, though the answer was lost", async () => {
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(noop);
      const { user } = await show({
        [REPAY]: () => {
          held = repaid;
          return down();
        },
      });
      await user.press(await screen.findByTestId("business-repay"));
      scrollTo.mockClear();
      await user.press(repay("submit"));
      expect(await screen.findByText("Marked as paid back")).toBeOnTheScreen();
      expect(screen.queryByTestId("business-repay-form")).toBeNull();
      expect(screen.queryByText(FAILED)).toBeNull();
      expect(scrollTo).toHaveBeenCalled();
    });

    it.each([
      ["shows the new amount while something is still owed", only(DOMAIN_PAID), false],
      ["closes when nothing is left to mark", repaid, true],
    ])("a refusal %s", async (_name, latest, closes) => {
      const { user } = await show({
        [REPAY]: () => {
          held = latest;
          return fail("client", 409);
        },
      });
      await user.press(await screen.findByTestId("business-repay"));
      await user.press(repay("submit"));
      expect(await screen.findByText(/^What is owed back had already changed/)).toBeOnTheScreen();
      if (closes) {
        expect(screen.queryByTestId("business-repay-form")).toBeNull();
      } else {
        expect(repay("owed")).toHaveTextContent("£103.40 for 1 payment");
      }
    });
  });
});
