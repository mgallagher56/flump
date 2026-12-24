import {
  BadRequestException,
  ConflictException,
  HttpException,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { reportException } from "../observability/report";
import { ApiExceptionFilter, describeException, requestIdOf } from "./api-exception.filter";

vi.mock("../observability/report", () => ({ reportException: vi.fn() }));

const GENERIC = {
  status: 500,
  code: "internal_error",
  message: "Something went wrong. Please try again.",
};
const CONFLICT = {
  status: 409,
  code: "conflict",
  message: "This conflicts with something that already exists. Reload and try again.",
};
const BUSY = {
  status: 503,
  code: "service_unavailable",
  message: "The service is busy. Please try again shortly.",
  headers: { "Retry-After": "2" },
};
const UNREADABLE = {
  status: 400,
  code: "validation_failed",
  message: "The request could not be read.",
};
const NOT_JSON = {
  status: 400,
  code: "invalid_json",
  message: "The request body is not valid JSON.",
};
const TOO_LARGE = {
  status: 413,
  code: "payload_too_large",
  message: "The request body is too large.",
};
const NOT_JSON_TYPE = {
  status: 415,
  code: "unsupported_media_type",
  message: "The request body must be JSON.",
};

const parserError = (fields: object, error = new Error("parser words")) =>
  Object.assign(error, { type: "some.type", expose: true }, fields);

describe("requestIdOf", () => {
  const all = { "x-request-id": "client-1", "x-railway-request-id": "railway-1" };

  it.each([
    ["the middleware's id first", { requestId: "own-1", headers: all }, "own-1"],
    ["then the client's header", { headers: all }, "client-1"],
    ["then Railway's", { headers: { "x-railway-request-id": "railway-1" } }, "railway-1"],
    ["nothing without any", { headers: {} }, undefined],
    ["nothing without headers", {}, undefined],
    ["nothing without a request", undefined, undefined],
    ["nothing for an id that is not text", { requestId: 123 }, undefined],
    ["64 characters", { requestId: "a".repeat(64) }, "a".repeat(64)],
    ["not 65", { requestId: "a".repeat(65) }, undefined],
  ])("takes %s", (_, request, expected) => {
    expect(requestIdOf(request)).toBe(expected);
  });
});

describe("describeException", () => {
  it("cuts a message, and each text of an issue, at 300 characters", () => {
    const long = `${"m".repeat(300)}!`;
    const cut = "m".repeat(300);
    expect(
      describeException(
        new BadRequestException({
          message: long,
          issues: [{ path: long, code: long, message: long }],
        }),
      ),
    ).toEqual({
      status: 400,
      code: "validation_failed",
      message: cut,
      issues: [{ path: cut, code: cut, message: cut }],
    });
  });

  it("lists the first 20 issues", () => {
    const issues = Array.from({ length: 21 }, (_, n) => ({
      path: `body.f${n}`,
      code: "too_big",
      message: `Issue ${n}`,
    }));
    expect(describeException(new BadRequestException({ message: "Bad", issues })).issues).toEqual(
      issues.slice(0, 20),
    );
  });

  it("drops an issue without a text path and code, and words one without a message", () => {
    const issues = [
      null,
      { path: "body.a", message: "No code" },
      { code: "invalid_type", message: "No path" },
      { path: 5, code: "invalid_type" },
      { path: "body.b", code: 5 },
      { path: "body.c", code: "invalid_type" },
      { path: "body.d", code: "too_small", message: 5 },
    ];
    expect(describeException(new BadRequestException({ message: "Bad", issues })).issues).toEqual([
      { path: "body.c", code: "invalid_type", message: "invalid_type" },
      { path: "body.d", code: "too_small", message: "too_small" },
    ]);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a number", 5],
    ["an empty object", {}],
    ["a status with no http-errors marks", { status: 404 }],
    ["a type that is not text", { type: 5, expose: true, status: 404 }],
    ["no type", { expose: true, status: 404 }],
    ["an error not marked as the client's", { type: "x", status: 404 }],
    ["marks with no status", { type: "x", expose: true }],
    ["another database code", { driverError: { code: "42P01" } }],
  ])("answers %s with the generic 500", (_, exception) => {
    expect(describeException(exception)).toEqual(GENERIC);
  });

  it.each([
    ["a status", { status: 413 }, TOO_LARGE],
    ["a statusCode alone", { statusCode: 415 }, NOT_JSON_TYPE],
    ["the status before the statusCode", { status: 413, statusCode: 415 }, TOO_LARGE],
    ["400, the lowest", { status: 400 }, UNREADABLE],
    [
      "a status with no wording of its own",
      { status: 499 },
      { status: 499, code: "bad_request", message: "The request could not be processed." },
    ],
  ])("reads %s from a body-parser error", (_, fields, expected) => {
    expect(describeException(parserError(fields))).toEqual(expected);
  });

  it("calls only a 400 syntax error invalid JSON", () => {
    expect(describeException(parserError({ status: 400 }, new SyntaxError("x")))).toEqual(NOT_JSON);
    expect(describeException(parserError({ status: 413 }, new SyntaxError("x")))).toEqual(
      TOO_LARGE,
    );
  });

  it.each([
    ["the driver's error", { driverError: { code: "23505" } }, CONFLICT],
    ["the driver's before its own", { driverError: { code: "57014" }, code: "23505" }, BUSY],
    ["its own when the driver has none", { driverError: {}, code: "23505" }, CONFLICT],
    ["its own when the driver's is null", { driverError: null, code: "23505" }, CONFLICT],
    ["its own when the driver's is text", { driverError: "57014", code: "23505" }, CONFLICT],
    ["a bare error", { code: "40P01" }, BUSY],
  ])("reads the Postgres code from %s", (_, exception, expected) => {
    expect(describeException(exception)).toEqual(expected);
  });

  it("rewrites only the framework's own wording, never a named error's", () => {
    const named = { code: "stale_row", message: "Send JSON next time" };
    expect(describeException(new BadRequestException(named))).toEqual({ status: 400, ...named });
    expect(describeException(new ConflictException("The JSON file is in use"))).toEqual({
      status: 409,
      code: "conflict",
      message: "The JSON file is in use",
    });

    const route = { code: "route_gone", message: "Cannot GET /x" };
    expect(describeException(new NotFoundException(route))).toEqual({ status: 404, ...route });
    expect(describeException(new ConflictException("Cannot GET /x")).message).toBe("Cannot GET /x");
    expect(describeException(new NotFoundException("You Cannot GET that")).message).toBe(
      "You Cannot GET that",
    );
    expect(describeException(new NotFoundException("Cannot DELETE /x")).message).toBe("Not found");

    const large = { code: "receipt_too_large", message: "The receipt is over 5 MB." };
    expect(describeException(new PayloadTooLargeException(large))).toEqual({
      status: 413,
      ...large,
    });
    expect(describeException(new UnsupportedMediaTypeException("charset"))).toEqual(NOT_JSON_TYPE);
  });
});

const answer = (exception: unknown, request: object = { requestId: "req-1" }) => {
  const headers: Record<string, string> = {};
  const json = vi.fn<(body: unknown) => void>();
  const status = vi.fn<(code: number) => { json: typeof json }>(() => ({ json }));
  const response = {
    status,
    setHeader: (name: string, value: string) => {
      headers[name] = value;
    },
  };
  new ApiExceptionFilter().catch(exception, new ExecutionContextHost([request, response]));
  return { status: status.mock.calls, body: json.mock.calls, headers };
};

describe("ApiExceptionFilter", () => {
  let error: ReturnType<typeof vi.fn<(message: unknown, stack?: unknown) => void>>;

  beforeEach(() => {
    vi.mocked(reportException).mockClear();
    error = vi.fn<(message: unknown, stack?: unknown) => void>();
    vi.spyOn(Logger.prototype, "error").mockImplementation(error);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("throws the same error on where there is no HTTP response", () => {
    const thrown = new Error("from a socket");
    const host = new ExecutionContextHost([]);
    host.setType("ws");
    expect(() => new ApiExceptionFilter().catch(thrown, host)).toThrow(thrown);
    expect(reportException).not.toHaveBeenCalled();
  });

  it("sets no id header for a request that has an id", () => {
    expect(answer(new NotFoundException("Gone"))).toEqual({
      status: [[404]],
      body: [[{ code: "not_found", message: "Gone", requestId: "req-1" }]],
      headers: {},
    });
  });

  it("makes an id when there is none, and reports the error without one", () => {
    const thrown = new Error("boom");
    const { body, headers } = answer(thrown, {});
    expect(body).toEqual([
      [
        {
          code: "internal_error",
          message: GENERIC.message,
          requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        },
      ],
    ]);
    expect(body[0]?.[0]).toHaveProperty("requestId", headers["x-request-id"]);
    expect(vi.mocked(reportException).mock.calls).toEqual([[thrown, undefined]]);
  });

  it.each([
    ["a deliberate 503", new ServiceUnavailableException("Later"), [], 1],
    ["a deliberate 500", new HttpException("Broken", 500), [], 1],
    ["a clash of unique values", { code: "23505" }, [], 0],
    ["a broken data rule", { code: "23514" }, [], 1],
    ["a body too large", parserError({ status: 413 }), [], 0],
    ["a thrown text", "just text", [["just text", expect.stringContaining("just text")]], 1],
  ])("logs and reports as it should: %s", (_, exception, logged, reports) => {
    answer(exception);
    expect(error.mock.calls).toEqual(logged);
    expect(reportException).toHaveBeenCalledTimes(reports);
  });
});
