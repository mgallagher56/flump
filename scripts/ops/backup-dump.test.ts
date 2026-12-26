import { afterAll, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isolatedPath } from "../lib/fake-bin";

const SCRIPT = resolve(import.meta.dir, "backup-dump.sh");
const PGURL = "postgres://prod_user:s3cretprodpw@prod.example.com:5432/flump";

const work = mkdtempSync(join(tmpdir(), "backup-dump-test-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

function stub(name: string, body: string): string {
  const path = join(work, name);
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path, 0o755);
  return path;
}

// pg_dump stand-in: writes fake dump bytes; fails (echoing the URL, as a real tool might) when
// STUB_DUMP_FAIL=1. pg_restore --list stand-in: three TABLE DATA entries.
const stubDump = stub(
  "pg_dump-stub",
  `echo "$*|\${PGPASSWORD-unset}" >>"\${STUB_LOG:-/dev/null}"
if [ "\${STUB_DUMP_FAIL:-0}" = 1 ]; then echo "connection to $1 failed ($PGPASSWORD)" >&2; exit 1; fi
echo "-- fake dump"`,
);
const stubList = stub(
  "pg_restore-stub",
  `cat >/dev/null
printf '1; 0 0 TABLE public a x\\n2; 0 0 TABLE DATA public a x\\n3; 0 0 TABLE DATA public b x\\n4; 0 0 TABLE DATA public c x\\n'`,
);

function run(args: Array<string>, env: Record<string, string | undefined> = {}) {
  const home = mkdtempSync(join(work, "home-"));
  const proc = Bun.spawnSync([Bun.which("bash") ?? "bash", SCRIPT, ...args], {
    env: {
      ...process.env,
      HOME: home,
      PGURL,
      OWNER: "",
      PG_DUMP: stubDump,
      PG_RESTORE: stubList,
      ...env,
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    exitCode: proc.exitCode,
    out: proc.stdout.toString() + proc.stderr.toString(),
    stdout: proc.stdout.toString(),
    stderr: proc.stderr.toString(),
    home,
  };
}

function expectNoSecrets(out: string) {
  expect(out).not.toContain("s3cretprodpw");
  expect(out).not.toContain(PGURL);
}

describe("backup-dump.sh refusals (no database)", () => {
  test("refuses without PGURL, creating nothing", () => {
    const r = run([], { PGURL: "" });
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain("PGURL is required");
    expect(existsSync(join(r.home, "flump-backups"))).toBe(false);
  });

  test("refuses a PGURL that is not a postgres URL, without echoing it", () => {
    const r = run([], { PGURL: "mysql://u:s3cretprodpw@h/db" });
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain("must be a postgres:// URL");
    expectNoSecrets(r.out);
    expect(r.out).not.toContain("mysql://");
  });

  test("rejects unknown flags, a bad label and a malformed age recipient", () => {
    expect(run(["--nope"]).exitCode).toBe(2);
    expect(run(["--label", "../etc"]).stderr).toContain("--label");
    const r = run(["--age-recipient", "ssh-rsa AAAA"]);
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain("age public key");
  });

  test("refuses --age-recipient when the age tool is missing instead of writing plaintext only", () => {
    // PATH holds only dirname, so `age` cannot be found.
    const bin = join(work, "bin-no-age");
    mkdirSync(bin, { recursive: true });
    symlinkSync(Bun.which("dirname") ?? "/usr/bin/dirname", join(bin, "dirname"), "file");
    const r = run(
      ["--age-recipient", "age1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq"],
      {
        PATH: bin,
      },
    );
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain("needs the 'age' tool");
    expect(existsSync(join(r.home, "flump-backups"))).toBe(false);
  });

  test("refuses when pg_dump is not installed", () => {
    const r = run([], { PG_DUMP: "definitely-not-a-real-pg-dump" });
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain("required tool not found");
  });
});

const encrypt = (name: string, fake: string, extra: Array<string> = []) => {
  const PATH = isolatedPath(join(work, `bin-${name}`), {
    fakes: { age: `#!/usr/bin/env bash\n${fake}\n` },
  });
  const outDir = join(work, `backups-${name}`);
  const recipient = "age1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
  const r = run(["--out-dir", outDir, "--age-recipient", recipient, ...extra], { PATH });
  const files = readdirSync(outDir);
  const sums = files.find((f) => f.endsWith(".sha256"));
  return {
    ...r,
    dumps: files.filter((f) => /\.dump(\.age)?$/.test(f)).map((f) => f.replace(/^.*Z/, "")),
    sums: sums ? readFileSync(join(outDir, sums), "utf8") : "",
  };
};
const COPY = `cp "\${@: -1}" "\${@: -2:1}"`;

describe("backup-dump.sh output (stub tools)", () => {
  test("writes private files, counts TABLE DATA and never prints PGURL", () => {
    const outDir = join(work, "backups-ok");
    const r = run(["--out-dir", outDir, "--label", "pre-test"]);
    expect(r.exitCode).toBe(0);
    expectNoSecrets(r.out);
    expect(r.stdout).toContain("table_data_entries: 3");
    expect(r.stdout).toMatch(/dump_seconds: \d+/);
    expect(statSync(outDir).mode & 0o777).toBe(0o700);
    const files = readdirSync(outDir).sort();
    expect(files.some((f) => /^flump-pre-test-\d{8}T\d{6}Z\.dump$/.test(f))).toBe(true);
    expect(files.some((f) => f.endsWith(".schema.sql"))).toBe(true);
    expect(files.some((f) => f.endsWith(".sha256"))).toBe(true);
    expect(files.some((f) => f.includes("partial") || f.includes(".tmp"))).toBe(false);
    for (const f of files) {
      expect(statSync(join(outDir, f)).mode & 0o777).toBe(0o600);
    }
    const sums = readFileSync(join(outDir, files.find((f) => f.endsWith(".sha256")) ?? ""), "utf8");
    expect(sums).toMatch(/^[0-9a-f]{64} +flump-pre-test-.*\.dump$/m);
    expect(sums).not.toContain("sha256 ");
  });

  test("gives the tools the password in their environment, never in their arguments", () => {
    const log = join(work, "dump-calls.log");
    const psql = stub("psql-stub", `echo "$*|$PGPASSWORD" >>"$STUB_LOG"; cat >/dev/null`);
    const r = run(["--out-dir", join(work, "backups-argv"), "--owner", "o"], {
      PGURL: "postgres://prod_user:p%40ss%5Cn%2Fw@prod.example.com:5432/flump?sslmode=require",
      PSQL: psql,
      STUB_LOG: log,
    });
    expect(r.exitCode).toBe(0);
    const calls = readFileSync(log, "utf8").trim().split("\n");
    // The counts, the dump and the schema. %40 is @, %5C is a backslash and %2F is /.
    expect(calls).toHaveLength(3);
    for (const call of calls) {
      const [args, password] = call.split("|");
      expect(args).toStartWith("postgres://prod_user@prod.example.com:5432/flump?sslmode=require ");
      expect(password).toBe(String.raw`p@ss\n/w`);
    }
  });

  test("refuses a password in the URL's query, which would stay in the arguments", () => {
    const queryPassword = ["s3cret", "prod", "pw"].join("");
    const r = run([], { PGURL: `postgres://u@h/db?password=${queryPassword}` });
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain("password");
    expectNoSecrets(r.out);
    expect(existsSync(join(r.home, "flump-backups"))).toBe(false);
  });

  test("a failing pg_dump leaves no dump and its error is shown with the URL redacted", () => {
    const outDir = join(work, "backups-fail");
    const r = run(["--out-dir", outDir], { STUB_DUMP_FAIL: "1" });
    expect(r.exitCode).toBe(1);
    expect(r.stderr).toContain("pg_dump failed");
    expect(r.stderr).toContain("[redacted]");
    expectNoSecrets(r.out);
    expect(r.out).not.toContain("prod_user");
    expect(readdirSync(outDir).filter((f) => f.endsWith(".dump"))).toEqual([]);
  });

  test("--age-recipient leaves only the encrypted dump, with both checksums", () => {
    const r = encrypt("age", COPY);
    expect(r.exitCode).toBe(0);
    expect(r.dumps).toEqual([".dump.age"]);
    expect(r.stdout).toContain("encrypted_file:");
    expect(r.stdout).not.toContain("dump_file:");
    // "-- fake dump" and a line break: 13 bytes.
    expect(r.stdout).toContain("dump_bytes: 13");
    expect(r.sums).toMatch(/\.dump$/m);
    expect(r.sums).toMatch(/\.dump\.age$/m);
  });

  test("--keep-plaintext keeps the plain dump beside the encrypted one", () => {
    const r = encrypt("age-keep", COPY, ["--keep-plaintext"]);
    expect(r.exitCode).toBe(0);
    expect(r.dumps.sort()).toEqual([".dump", ".dump.age"]);
    expect(r.stdout).toContain("dump_file:");
  });

  test.each([
    ["fails", "exit 1"],
    ["writes nothing", "exit 0"],
  ])("keeps the plain dump when age %s", (name, fake) => {
    const r = encrypt(`age-${name.replaceAll(" ", "-")}`, fake);
    expect(r.exitCode).toBe(1);
    expect(r.stderr).toContain("age encryption failed");
    expect(r.dumps).toContain(".dump");
  });
});
