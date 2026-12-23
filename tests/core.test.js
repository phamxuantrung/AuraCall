import test from "node:test";
import assert from "node:assert/strict";
import { phone, editedPhone, classify, statuses } from "../app/core.js";
test("Sửa số khách, chuẩn hóa và ngăn ghi đè khi số đã thay đổi", () => {
  const old = "+84901234567";
  assert.equal(editedPhone("0912 345 678",old,old),"+84912345678");
  assert.equal(editedPhone("84912345678",old,old),"+84912345678");
  assert.throws(()=>editedPhone("",old,old),/hợp lệ/);
  assert.throws(()=>editedPhone("0912345678",old,"+84901111111"),/đã thay đổi/);
});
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

test("Phân biệt máy bận với khách bận, từ chối và không có nhu cầu", () => {
  const speech = message => classify({transcript:[{role:"user",message}]}).outcome;
  assert.equal(classify({}, "call_initiation_failure").outcome,statuses[6]);
  assert.equal(classify({status:"BUSY"}).outcome,statuses[6]);
  assert.equal(speech("Chị đang bận, gọi lại nhé"), statuses[4]);
  assert.equal(speech("Anh không có nhu cầu"), statuses[7]);
  assert.equal(speech("Không quan tâm, đừng gọi nữa"), statuses[5]);
  assert.equal(classify({analysis:{data_collection_results:{outcome:{value:"no_need"}}}}).outcome,statuses[7]);
});

import { isFinalConversation } from "../app/core.js";
test("Đối soát đúng cuộc AI, bỏ qua cuộc thử và cuộc chưa phân tích xong",()=>{
  const valid = patch=>isFinalConversation({agent_id:"a",conversation_id:"conv_1",status:"done",...patch},"conv_1","a");
  assert.ok(valid({}));
  assert.ok(valid({status:"failed"}));
  for(const patch of [{status:"processing"},{status:"in-progress"},{agent_id:"b"},{conversation_id:"conv_2"},{conversation_initiation_client_data:{dynamic_variables:{aura_test:"yes"}}}]) assert.equal(valid(patch),false);
});
