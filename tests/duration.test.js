import { test } from "node:test";
import assert from "node:assert/strict";
import { syncDuration } from "../app/agent.js";

test("Đồng bộ thời lượng riêng, đọc lại và không ghi lần hai", async () => {
  let duration = 60, patches = 0;
  const request = async (path, body, method) => {
    if (method === "PATCH") {
      patches++;
      assert.deepEqual(body, {conversation_config:{conversation:{max_duration_seconds:300}}});
      duration = body.conversation_config.conversation.max_duration_seconds;
    }
    return {conversation_config:{conversation:{max_duration_seconds:duration}}};
  };
  await syncDuration(request,"test",300);
  await syncDuration(request,"test",300);
  assert.equal(patches,1);
});
test("Không báo đồng bộ nếu ngoài giới hạn hoặc ElevenLabs vẫn giữ 60 giây", async () => {
  const request = async () => ({conversation_config:{conversation:{max_duration_seconds:60}}});
  for (const seconds of [29, 301, 30.5, "60", 300])
    await assert.rejects(syncDuration(request,"test",seconds));
});
