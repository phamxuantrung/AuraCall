import test from "node:test";
import assert from "node:assert/strict";
import { unanswered } from "../app/call-result.js";
test("Phân biệt tiến trình SIP và lỗi gọi ra", () => {
  assert.match(unanswered(["INVITE-407","INVITE-183","INVITE-487"]),/SIP 183/);
  assert.match(unanswered(["INVITE-180"]),/đang đổ chuông/);
  assert.match(unanswered(["INVITE-180","INVITE-486"]),/Máy bận/);
  assert.match(unanswered(["INVITE-407","INVITE-100","INVITE-183","INVITE-480"]),/Chưa xác nhận đổ chuông/);
  assert.match(unanswered(["INVITE-180","INVITE-480","Q850-19"]),/Q.850 19.*Có báo chuông/);
});
