import { RECORD_FORM } from "@flump/copy/selfAssessment";
import type { CalculatedInterestOffer, TaxRecord } from "@flump/finance-engine";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { FC } from "react";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { taxRecordFixture } from "~/test/fixtures/contractResponses";
import { taxAction } from "../taxActions.server";
import { useTaxRecordEditor } from "./useTaxRecordEditor";

vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
  requireAccessToken: () => "tok",
}));
vi.mock("~/services/root-features.server", () => ({ loadRootFeatures: async () => [] }));

const route = vi.hoisted(() => ({
  post: async (_form: FormData): Promise<object> => ({}),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useFetcher: () => {
      const [now, setNow] = useState<{ state: string; data?: object }>({
        state: "idle",
      });
      const submit = async (sent: FormData | Record<string, string>) => {
        setNow((was) => ({ ...was, state: "submitting" }));
        const form = sent instanceof FormData ? sent : new FormData();
        if (!(sent instanceof FormData)) {
          for (const [name, value] of Object.entries(sent)) {
            form.append(name, value);
          }
        }
        setNow({ state: "idle", data: await route.post(form) });
      };
      return { ...now, submit };
    },
  };
});

type Row = typeof taxRecordFixture;
type Loss = "none" | "answer" | "request";

const server = {
  rows: new Map<string, Row>(),
  answers: new Map<string, { sent: string; row: Row }>(),
  receipts: new Array<string>(),
  losses: new Array<Loss>(),
  clock: 0,
};

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

const version = () => {
  server.clock += 1;
  return new Date(Date.UTC(2026, 11, 24, 10, 0, server.clock)).toISOString();
};

const handle = (method: string, path: string, headers: Headers, sent: string): Response => {
  if (method === "POST") {
    const key = headers.get("Idempotency-Key") ?? "";
    const known = server.answers.get(key);
    if (known) {
      return known.sent === sent
        ? json(known.row, 201, { "Idempotent-Replayed": "true" })
        : json({ statusCode: 422, code: "idempotency_key_reused", message: "used" }, 422);
    }
    const id = `00000000-0000-4000-8000-${String(server.rows.size + 1).padStart(12, "0")}`;
    const row: Row = { ...taxRecordFixture, ...JSON.parse(sent), id, updatedAt: version() };
    server.rows.set(id, row);
    server.answers.set(key, { sent, row });
    return json(row, 201);
  }
  const row = server.rows.get(path.split("/")[3] ?? "");
  if (!row || headers.get("If-Match") !== `"${row.updatedAt}"`) {
    return json({ statusCode: 412, code: "precondition_failed", message: "changed" }, 412);
  }
  const next: Row = { ...row, ...(method === "PATCH" && JSON.parse(sent)), updatedAt: version() };
  server.rows.set(row.id, next);
  if (method === "PUT") {
    server.receipts.push(row.id);
  }
  return json(next, 200);
};

const saved = () => [...server.rows.values()].map((row) => [row.name, row.amount]);

const interest = (amount: number, accountId = "11111111-1111-4111-8111-111111111111") =>
  ({
    kind: "savings_interest",
    accountId,
    accountName: "Saver",
    ratePct: 4,
    amount,
    sharePercent: 100,
    ratePeriods: [],
    usesRatePeriods: false,
    usesAccountRate: true,
    accountRatePct: 4,
    accountVersion: null,
  }) satisfies CalculatedInterestOffer;

const NONE: Array<TaxRecord> = [];

const Page: FC<{ offer?: CalculatedInterestOffer; records?: Array<TaxRecord> }> = ({
  offer = interest(40),
  records = NONE,
}) => {
  const editor = useTaxRecordEditor({ records, taxYear: "2026/27" });
  return (
    <>
      <button type="button" onClick={() => editor.openAdd("self-employed", "income")}>
        Open
      </button>
      <button type="button" onClick={() => editor.addCalculated(offer)}>
        Add figure
      </button>
      <p data-testid="saving" id="saving">
        {editor.saving ? "saving" : "still"}
      </p>
      {editor.saveOutcome.error && !editor.isRecordDialogOpen ? (
        <p role="alert">{editor.saveOutcome.error}</p>
      ) : null}
      {editor.receiptNotice ? <p role="alert">{editor.receiptNotice}</p> : null}
      {editor.dialogs}
    </>
  );
};

const press = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name }));
  await waitFor(() => expect(screen.getByTestId("saving").textContent).toBe("still"));
};
const type = async (label: RegExp, text: string) => {
  const field = within(await screen.findByRole("dialog")).getByLabelText(label);
  await userEvent.clear(field);
  await userEvent.type(field, text);
};
const open = async (name: string, amount: string) => {
  await press("Open");
  await type(/^Name/, name);
  await type(/^Amount/, amount);
};
const alertText = () => screen.queryByRole("alert")?.textContent;

const TRY_AGAIN = "That did not work because of a problem on our side. Try again in a moment.";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  server.rows.clear();
  server.answers.clear();
  server.receipts = [];
  server.losses = [];
  route.post = async (form) => {
    const request = new Request("http://localhost/app/self-assessment", { method: "POST" });
    request.formData = async () => form;
    const answer = await taxAction({
      request,
      url: new URL(request.url),
      pattern: "/app/self-assessment",
      params: {},
      context: new RouterContextProvider(),
    });
    return answer.data;
  };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const loss = server.losses.shift() ?? "none";
    const lost = new Response("{}", { status: 504 });
    if (loss === "request") {
      return lost;
    }
    const { pathname } = new URL(String(input), "http://backend");
    const sent = typeof init?.body === "string" ? init.body : "";
    const answer = handle(init?.method ?? "GET", pathname, new Headers(init?.headers), sent);
    return loss === "answer" ? lost : answer;
  });
});

describe("adding a record after a save whose answer was lost", () => {
  it("the same save again is one record", async () => {
    render(<Page />);
    await open("Design work", "40");
    server.losses = ["answer"];
    await press("Add income");
    expect(alertText()).toBe(TRY_AGAIN);
    await press("Add income");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saved()).toEqual([["Design work", 40]]);
  });

  it("a changed save is a change to the record that landed", async () => {
    render(<Page />);
    await open("Design work", "40");
    server.losses = ["answer"];
    await press("Add income");
    await type(/^Amount/, "45");
    await press("Add income");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saved()).toEqual([["Design work", 45]]);
  });

  it("nothing landed: the changed save is the first", async () => {
    render(<Page />);
    await open("Design work", "40");
    server.losses = ["request"];
    await press("Add income");
    await type(/^Amount/, "45");
    await press("Add income");
    expect(saved()).toEqual([["Design work", 45]]);
  });

  it("stops, and says so, when the change on top of it was lost too", async () => {
    render(<Page />);
    await open("Design work", "40");
    server.losses = ["answer"];
    await press("Add income");
    await type(/^Amount/, "45");
    server.losses = ["none", "none", "answer"];
    await press("Add income");
    expect(alertText()).toBe(TRY_AGAIN);
    await press("Add income");
    expect(alertText()).toBe(RECORD_FORM.savedEarlier);
    for (const name of ["Add income", "Add and start another"]) {
      expect(screen.getByRole("button", { name }).hasAttribute("disabled")).toBe(true);
    }
    expect(saved()).toEqual([["Design work", 45]]);

    await press("Cancel");
    await open("Logo", "90");
    await press("Add income");
    expect(saved()).toEqual([
      ["Design work", 45],
      ["Logo", 90],
    ]);
  });

  it("a form closed and opened again never changes the record that landed", async () => {
    render(<Page />);
    await open("Design work", "40");
    server.losses = ["answer"];
    await press("Add income");
    await press("Cancel");
    await open("Logo", "90");
    await press("Add income");
    expect(alertText()).toBe(RECORD_FORM.savedEarlier);
    expect(saved()).toEqual([["Design work", 40]]);
  });

  it("add and start another: the retry is one record, and the next is its own", async () => {
    render(<Page />);
    await open("Design work", "40");
    server.losses = ["answer"];
    await press("Add and start another");
    await press("Add and start another");
    expect(saved()).toEqual([["Design work", 40]]);
    await type(/^Name/, "Design work");
    await type(/^Amount/, "40");
    await press("Add income");
    expect(saved()).toEqual([
      ["Design work", 40],
      ["Design work", 40],
    ]);
  });

  it("a receipt goes to the one record, also after a change", async () => {
    for (const amount of ["40", "45"]) {
      server.rows.clear();
      server.receipts = [];
      const page = render(<Page />);
      await open("Design work", "40");
      const pdf = new File(["%PDF-1.4"], "invoice.pdf", { type: "application/pdf" });
      await userEvent.upload(screen.getByLabelText("Upload a file"), pdf);
      await screen.findByText("invoice.pdf");
      server.losses = ["answer"];
      await press("Add income");
      await type(/^Amount/, amount);
      await press("Add income");
      expect(alertText()).toBeUndefined();
      expect(saved()).toEqual([["Design work", Number(amount)]]);
      expect(server.receipts).toEqual([...server.rows.keys()]);
      page.unmount();
    }
  });

  it("an add that lands after the form was closed leaves the next one its own", async () => {
    render(<Page />);
    await open("Design work", "40");
    const post = route.post;
    let land: () => void = vi.fn();
    route.post = async (form) => {
      const answer = await post(form);
      await new Promise<void>((resolve) => {
        land = resolve;
      });
      return answer;
    };
    await userEvent.click(screen.getByRole("button", { name: "Add income" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(saved()).toEqual([["Design work", 40]]));
    await press("Open");
    route.post = post;
    land();
    await type(/^Name/, "Logo");
    await type(/^Amount/, "90");
    await press("Add income");
    expect(alertText()).toBeUndefined();
    expect(saved()).toEqual([
      ["Design work", 40],
      ["Logo", 90],
    ]);
  });
});

describe("adding a worked-out figure after a save whose answer was lost", () => {
  it("is one record, at the figure as it is now", async () => {
    const page = render(<Page />);
    server.losses = ["answer"];
    await press("Add figure");
    expect(alertText()).toBe(TRY_AGAIN);
    page.rerender(<Page offer={interest(45)} />);
    await press("Add figure");
    expect(alertText()).toBeUndefined();
    expect(saved()).toEqual([["Saver interest (estimate)", 45]]);
  });

  it("does not stand in the way of another figure or a typed record", async () => {
    const page = render(<Page />);
    server.losses = ["answer"];
    await press("Add figure");
    page.rerender(<Page offer={interest(70, "22222222-2222-4222-8222-222222222222")} />);
    await press("Add figure");
    await open("Design work", "40");
    await press("Add income");
    expect(saved()).toEqual([
      ["Saver interest (estimate)", 40],
      ["Saver interest (estimate)", 70],
      ["Design work", 40],
    ]);
  });

  it("is not said to be added when its record was read and deleted since", async () => {
    const offer = interest(40, "33333333-3333-4333-8333-333333333333");
    const page = render(<Page offer={offer} />);
    server.losses = ["answer"];
    await press("Add figure");
    server.rows.clear();
    page.rerender(<Page offer={offer} records={[]} />);
    await press("Add figure");
    expect(alertText()).toBe(RECORD_FORM.alreadyAdded);
    await press("Add figure");
    expect(alertText()).toBeUndefined();
    expect(saved()).toEqual([["Saver interest (estimate)", 40]]);
  });
});
