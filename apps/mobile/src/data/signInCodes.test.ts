import { createSignInCodes } from "./signInCodes";

const API = "https://api.test.invalid";
const SIGNED_IN = {
  accessToken: "access",
  refreshToken: "refresh",
  device: "new-pass",
  user: {
    object: "user",
    id: "user_1",
    email: "me@example.com",
    emailVerified: true,
    profilePictureUrl: null,
    firstName: null,
    lastName: null,
    lastSignInAt: null,
    createdAt: "2026-12-23T00:00:00.000Z",
    updatedAt: "2026-12-23T00:00:00.000Z",
    externalId: null,
  },
};

function setUp(status: number, body: unknown, saved: string | null = null) {
  const fetchImpl = jest.fn(async (_url: unknown, _init?: RequestInit) =>
    Response.json(body, { status }),
  );
  const pass = { read: () => saved, save: jest.fn(async () => {}), clear: async () => {} };
  const asked = () => {
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    return { url, body: init?.body ? JSON.parse(String(init.body)) : undefined };
  };
  return { codes: createSignInCodes(API, pass, fetchImpl), fetchImpl, pass, asked };
}

it("uses Flump's own screen only when the server says so", async () => {
  const checkUrl = "https://app.test.invalid/sign-in/check";
  const on = setUp(200, { on: true, checkUrl, isOpen: false });
  await expect(on.codes.mode()).resolves.toEqual({ checkUrl, isOpen: false });
  expect(on.asked().url).toBe(`${API}/v1/sign-in`);
  await expect(
    setUp(200, { on: false, checkUrl: null, isOpen: true }).codes.mode(),
  ).resolves.toBeNull();
  await expect(setUp(404, { message: "no" }).codes.mode()).resolves.toBeNull();
});

it("asks for a code with this phone's pass, and keeps the ticket", async () => {
  const { codes, asked } = setUp(200, { ticket: "t" }, "old-pass");
  await expect(codes.sendCode({ email: " me@example.com ", humanCheck: "human" })).resolves.toEqual(
    {
      ticket: "t",
    },
  );
  expect(asked()).toEqual({
    url: `${API}/v1/sign-in/code`,
    body: { email: "me@example.com", humanCheck: "human", device: "old-pass" },
  });
});

it("signs in with the ticket and the code, and keeps the new pass", async () => {
  const { codes, asked, pass } = setUp(200, SIGNED_IN);
  await expect(codes.checkCode({ ticket: "t", code: "123 456" })).resolves.toEqual({
    ok: true,
    tokens: { accessToken: "access", refreshToken: "refresh" },
  });
  expect(asked().body).toEqual({ ticket: "t", code: "123456" });
  expect(pass.save).toHaveBeenCalledWith("new-pass");
});

it("asks nothing for an address or a code that cannot be one", async () => {
  const { codes, fetchImpl } = setUp(200, {});
  await expect(codes.sendCode({ email: "no", humanCheck: "human" })).resolves.toEqual({
    problem: "email",
  });
  await expect(codes.checkCode({ ticket: "t", code: "12" })).resolves.toEqual({
    problem: "code_refused",
  });
  expect(fetchImpl).not.toHaveBeenCalled();
});

it.each([
  [429, "too_many", "too_many"],
  [400, "human_check", "human_check"],
  [500, "internal", "unavailable"],
])("turns a %s %s into its problem", async (status, code, problem) => {
  const { codes } = setUp(status, { message: "no", code });
  await expect(codes.sendCode({ email: "me@example.com", humanCheck: "human" })).resolves.toEqual({
    problem,
  });
});
