import test from "node:test";
import assert from "node:assert/strict";
import { phone, classify, statuses } from "../app/core.js";
test("chuẩn hóa số Việt Nam", () => {
  for (const p of ["090 123 4567", "84901234567", 901234567, "+84901234567"])
    assert.equal(phone(p), "+84901234567");
  assert.equal(phone("123"), null);
});
for (const [outcome, time, index] of [
  ["appointment", "mai 9h", 2],
  ["appointment", "", 4],
  ["zalo", "", 3],
  ["refused", "", 5],
  ["wrong", "", 5],
  ["unknown", "", 4],
]) {
  test(outcome + time, () => {
    const r = classify({
      analysis: {
        data_collection_results: {
          outcome: { value: outcome },
          appointment: { value: time },
        },
      },
    });
    assert.equal(r.outcome, statuses[index]);
    assert.equal(r.summary.split("\n").length, 3);
  });
}
