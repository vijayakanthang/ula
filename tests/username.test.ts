import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { accounts, accountKey, identify } from "../app/api/accounts";

test("Case-insensitive usernames are separate from email and display names", async (t) => {
  assert.notEqual(process.env.ULA_STORE, "netlify");
  assert.notEqual(process.env.NETLIFY, "true");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-username-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const request = (cookie = "") =>
    new NextRequest("https://ula.test/api", { headers: { cookie } });
  async function act(action: string, data: object, cookie?: string) {
    const req = request(cookie);
    return accounts(req, action, data, await identify(req));
  }
  const username = "Rain.Day_42";
  const password = "test-password-123";
  const credentials = { username, password, birth_date: "1990-01-01" };
  for (const malformed of [
    "aa",
    "@bad",
    "joe@",
    "path/name",
    "a b",
    "a".repeat(33),
  ]) {
    assert.equal(accountKey(malformed), null);
  }
  assert.equal(
    (await act("register", { username, password, adult: true })).status,
    400,
  );
  assert.equal(
    (await act("register", { username, password, birth_date: "2020-01-01" }))
      .status,
    400,
  );
  const res = await act("register", credentials);
  assert.equal(res.status, 200);
  const cookie = "ula=" + res.cookies.get("ula")!.value;
  const user = (await identify(request(cookie))).user!;
  assert.equal(user.name, username);
  assert.equal("birth_date" in user, false);
  assert.equal(user.emailEnabled, false);
  assert.equal(
    (await act("register", { ...credentials, username: " rain.day_42 " }))
      .status,
    400,
  );
  assert.equal(
    (
      await act("register", {
        ...credentials,
        username: undefined,
        email: username + "@example.org",
        name: username,
      })
    ).status,
    200,
  );
  assert.equal(
    (await act("login", { email: "RAIN.DAY_42", password })).status,
    200,
  );
  assert.equal(
    (await act("login", { username, password: "incorrect" })).status,
    400,
  );
  const key = await act("recoveryKey", { current: password }, cookie);
  const { code } = await key.json();
  const reset = await act("recover", {
    username,
    code,
    password: "other-password",
  });
  assert.equal(reset.status, 200);
  assert.equal((await identify(request(cookie))).user, null);
  assert.equal((await act("login", { username, password })).status, 400);
  assert.equal(
    (await act("login", { username, password: "other-password" })).status,
    200,
  );
});
