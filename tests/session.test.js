import test from "node:test";
import assert from "node:assert/strict";
import { issue, verify, ttl } from "../app/session.js";
test("phiên chỉ hợp lệ với đúng chữ ký, mật khẩu và thời hạn", () => {
  const env = {
    APP_PASSWORD: "test-only",
    SESSION_SECRET: "random-test-secret",
  };
  const now = Date.now(),
    token = issue(env, now);
  assert.ok(verify(token, env, now + 1000));
  assert.ok(!verify(token, env, now + ttl * 1000));
  assert.ok(!verify(token, { ...env, APP_PASSWORD: "changed" }));
  assert.ok(!verify("0" + token, env));
  assert.ok(!verify(undefined, env));
});
