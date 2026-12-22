import test from "node:test";
import assert from "node:assert/strict";
import { base, validate } from "../app/options.js";
test("mặc định khóa gọi, bỏ trường ngoài danh sách", () => {
  assert.equal(base.enabled, false);
  assert.deepEqual(validate({ ...base, secret: "x" }), base);
});
test("kiểm tra giới hạn và kiểu dữ liệu", () => {
  for (const x of [
    { pause: -1 },
    { enabled: "true" },
    { refresh: 0 },
    { limit: 999 },
    { agent: "../x" },
    { body: "{}" },
    { duration: 1 },
  ])
    assert.throws(() => validate({ ...base, ...x }));
});
test("mẫu Callio hợp lệ", () =>
  assert.ok(validate({ ...base, body: '{"to":"{{phone}}"}' }).body));
