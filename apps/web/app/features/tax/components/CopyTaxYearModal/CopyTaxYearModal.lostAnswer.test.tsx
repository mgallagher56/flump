import { COPY_TAX_YEAR, finishCopying, restNotCopied } from "@flump/copy/taxYearTools";
import type { TaxRecord } from "@flump/finance-engine";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { FC } from "react";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { taxRecordFixture } from "~/test/fixtures/contractResponses";
import customRender from "~/testUtils/customRender";
import { taxAction } from "../../taxActions.server";
import { CopyTaxYearModal } from "./CopyTaxYearModal";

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
      const [now, setNow] = useState<{ state: string; data?: object }>({ state: "idle" });
      const submit = async (sent: Record<string, string>) => {
        setNow((was) => ({ ...was, state: "submitting" }));
        const form = new FormData();
        for (const [name, value] of Object.entries(sent)) {
          form.append(name, value);
        }
        setNow({ state: "idle", data: await route.post(form) });
      };
      return { ...now, submit };
    },
  };
});

type Loss = "none" | "answer" | "request" | "refused" | "cut";

const status: { last?: number } = {};

const server = {
  saved: new Array<string>(),
  answers: new Map<string, string>(),
  losses: new Array<Loss>(),
};

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

const copyRoute = (key: string, sent: string): Response => {
  const known = server.answers.get(key);
  if (known !== undefined) {
    return known === sent
      ? json([], 201, { "Idempotent-Replayed": "true" })
      : json({ statusCode: 422, code: "idempotency_key_reused", message: "used" }, 422);
  }
  const { records }: { records: Array<{ name: string; amount: number }> } = JSON.parse(sent);
  server.saved.push(...records.map((r) => `${r.name} ${r.amount}`));
  server.answers.set(key, sent);
  return json([], 201);
};

const rent = (n: number): TaxRecord => ({
  ...taxRecordFixture,
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  name: `Rent ${n}`,
  type: "income",
  source: "rental",
  category: "rental_income",
  amount: 100,
  frequency: "monthly",
  date: "2025-04-06",
  endDate: null,
  notes: null,
});

const Page: FC<{ records: Array<TaxRecord> }> = ({ records }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <CopyTaxYearModal
        open={open}
        onClose={() => setOpen(false)}
        records={records}
        availableYears={["2025/26", "2026/27"]}
        initialSourceYear="2025/26"
        initialTargetYear="2026/27"
      />
    </>
  );
};

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const copy = async () => {
  await press("Copy records");
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Copy records", busy: true })).toBeNull(),
  );
};
const alertText = () => screen.queryByRole("alert")?.textContent;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  server.saved = [];
  server.answers.clear();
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
    status.last = answer.init?.status;
    return answer.data;
  };
  globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const loss = server.losses.shift() ?? "none";
    if (loss === "request") {
      return new Response("{}", { status: 504 });
    }
    if (loss === "refused") {
      return json({ statusCode: 400, code: "validation_failed", message: "no" }, 400);
    }
    const key = new Headers(init?.headers).get("Idempotency-Key") ?? "";
    const answer = copyRoute(key, typeof init?.body === "string" ? init.body : "");
    if (loss === "cut") {
      return new Response("[", { status: 201 });
    }
    return loss === "answer" ? new Response("{}", { status: 504 }) : answer;
  });
});

const TRY_AGAIN = "That did not work because of a problem on our side. Try again in a moment.";
const rents = [rent(1), rent(2)];
const both = ["Rent 1 100", "Rent 2 100"];
const setAmount = async (name: string, amount: string) => {
  const field = screen.getByLabelText(`New amount for ${name}`);
  await userEvent.clear(field);
  await userEvent.type(field, amount);
};

describe("copying a tax year", () => {
  it("stays open and says so when the copy fails, then copies the records once", async () => {
    customRender(<Page records={rents} />);
    await press("Open");
    server.losses = ["answer"];
    await copy();
    expect(alertText()).toContain(TRY_AGAIN);
    await copy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.saved).toEqual(both);
  });

  it("nothing landed: the copy again is the first, with what changed", async () => {
    customRender(<Page records={rents} />);
    await press("Open");
    server.losses = ["request"];
    await copy();
    await setAmount("Rent 2", "150");
    await copy();
    expect(server.saved).toEqual(["Rent 1 100", "Rent 2 150"]);
  });

  it("changed after a copy that landed: copies nothing more and says so", async () => {
    customRender(<Page records={rents} />);
    await press("Open");
    server.losses = ["answer"];
    await copy();
    await setAmount("Rent 2", "150");
    await copy();
    expect(alertText()).toContain(COPY_TAX_YEAR.savedEarlier);
    expect(screen.getByRole("button", { name: "Copy records" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(server.saved).toEqual(both);
  });

  it("closed and opened again after a copy that landed: says so, and the next copy is its own", async () => {
    customRender(<Page records={rents} />);
    await press("Open");
    server.losses = ["answer"];
    await copy();
    await press("Cancel");
    await press("Open");
    expect(alertText()).toBeUndefined();
    await copy();
    expect(alertText()).toContain(COPY_TAX_YEAR.savedEarlier);
    expect(server.saved).toEqual(both);
    await press("Cancel");
    await press("Open");
    await copy();
    expect(server.saved).toEqual([...both, ...both]);
  });

  it.each(["answer", "request"] as const)(
    "a long copy that stopped part way (lost %s) copies the rest on the next press",
    async (loss) => {
      const post = route.post;
      const many = Array.from({ length: 501 }, (_, n) => ({ name: `Rent ${n}`, amount: 1 }));
      route.post = async (form) => {
        form.set("records", JSON.stringify(many));
        form.set("capPreviousRecordIds", "[]");
        return post(form);
      };
      customRender(<Page records={rents} />);
      await press("Open");
      server.losses = ["none", loss];
      await copy();
      expect(alertText()).toContain(finishCopying(500, 501));
      await copy();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(server.saved).toHaveLength(501);
    },
  );

  it("a long copy whose first answer was lost carries on, and a shorter one is not called done", async () => {
    const many = Array.from({ length: 501 }, (_, n) => ({ name: `Rent ${n}`, amount: 1 }));
    const form = new FormData();
    form.set("intent", "bulk-create-transactions");
    form.set("records", JSON.stringify(many));
    form.set("requestId", "copy-1");
    server.losses = ["answer"];
    expect(await route.post(form)).toMatchObject({ success: false, error: TRY_AGAIN });
    const shorter = new FormData();
    for (const [name, value] of form) {
      shorter.append(name, value);
    }
    shorter.set("records", JSON.stringify(many.slice(0, 500)));
    expect(await route.post(shorter)).toMatchObject({ savedEarlier: true });
    form.set("sameAsEveryTry", "1");
    expect(await route.post(form)).toEqual({ success: true });
    expect(server.saved).toHaveLength(501);
  });

  it("a long copy whose rest was refused asks for a change, and takes it", async () => {
    const many = Array.from({ length: 501 }, (_, n) => ({ name: `Rent ${n}`, amount: 1 }));
    const form = new FormData();
    form.set("intent", "bulk-create-transactions");
    form.set("records", JSON.stringify(many));
    form.set("requestId", "copy-1");
    server.losses = ["none", "refused"];
    expect(await route.post(form)).toEqual({ success: false, error: restNotCopied(500, 501) });
    many[500] = { name: "Office", amount: 1 };
    form.set("records", JSON.stringify(many));
    expect(await route.post(form)).toEqual({ success: true });
    expect(server.saved.slice(500)).toEqual(["Office 1"]);
  });

  it.each([1, 501])("a cut off answer to %i records is not answered as a success", async (n) => {
    const form = new FormData();
    form.set("intent", "bulk-create-transactions");
    form.set("requestId", "copy-1");
    form.set("records", JSON.stringify(Array.from({ length: n }, () => ({ name: "Rent" }))));
    server.losses = n === 1 ? ["cut"] : ["none", "cut"];
    expect(await route.post(form)).toMatchObject({ success: false });
    expect(status.last).toBe(502);
  });

  it("says a retry is the same only when nothing else was tried", async () => {
    customRender(<Page records={rents} />);
    await press("Open");
    const said = new Array<boolean>();
    route.post = async (form) => {
      said.push(form.has("sameAsEveryTry"));
      return { success: false, error: TRY_AGAIN };
    };
    await copy();
    await copy();
    await setAmount("Rent 2", "150");
    await copy();
    await copy();
    expect(said).toEqual([false, true, false, false]);
  });

  it("cannot be closed while the copy is on its way", async () => {
    customRender(<Page records={rents} />);
    await press("Open");
    const post = route.post;
    let land: () => void = vi.fn();
    route.post = async (form) => {
      const answer = await post(form);
      await new Promise<void>((resolve) => {
        land = resolve;
      });
      return answer;
    };
    await press("Copy records");
    await waitFor(() => expect(server.saved).toEqual(both));
    await press("Cancel");
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeDefined();
    land();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
