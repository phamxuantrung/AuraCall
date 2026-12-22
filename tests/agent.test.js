import test from "node:test";
import assert from "node:assert/strict";
import { buildAgent, editor, needsAgentUpdate } from "../app/agent.js";
import { defaults } from "../app/core.js";
import { brain, deep, gpt } from "../app/brain.js";
import { cases, opening, script } from "../app/daiichi.js";
test("Kịch bản Zalo và mô hình chính, dự phòng", () => {
  assert.equal(cases.length, 50);
  assert.match(script, /không gọi lại/i);
  assert.doesNotMatch(opening, /anh\/chị/i);
  for (const llm of [deep, gpt]) {
    const cfg = { ...defaults, voice_id: "voice01", llm, first_message: opening, system_prompt: script };
    const built = buildAgent(cfg, 60);
    assert.equal(built.conversation_config.agent.prompt.backup_llm_config.order[0], llm === deep ? gpt : deep);
    assert.deepEqual(editor(built), cfg);
  }
  assert.throws(() => brain("unknown"));
});
import { checkVoice, training } from "../app/models.js";
import { sampleBody } from "../app/voices.js";
test("Kiểm tra giọng và đồng nhất model khi nghe, lưu, tải lại", () => {
  const v = { fine_tuning: { state: { eleven_flash_v2_5: "failed", eleven_v4_turbo: "fine_tuned" } } };
  assert.throws(() => checkVoice(v, "eleven_flash_v2_5"));
  assert.equal(training({}).eleven_v4, null);
  const cfg = { ...defaults, voice_id: "voice01", model_id: "eleven_v4_turbo" };
  checkVoice(v, cfg.model_id);
  assert.equal(sampleBody({ ...cfg, text: "Xin chào", confirm: true }).model_id, cfg.model_id);
  assert.equal(editor(buildAgent(cfg, 60)).model_id, cfg.model_id);
  assert.throws(() => buildAgent({ ...cfg, model_id: "eleven_v4_eval" }, 60));
});
const c = { ...defaults, voice_id: "voice01" };
test("Không ghi lại trợ lý khi chỉ thay đổi trạng thái đồng bộ nội bộ", () => {
  const remote = buildAgent(c, 60, false);
  const draft = { ...editor(remote), is_active: false, current: "same" };
  assert.equal(needsAgentUpdate(remote, draft, 60), false);
  assert.equal(needsAgentUpdate(remote, draft, 90), true);
  assert.equal(needsAgentUpdate(remote, { ...draft, first_message: "Chào bạn" }, 60), true);
});
test("Agent riêng tư có bốn trường CRM và kết thúc cuộc gọi", () => {
  const a = buildAgent(c, 55);
  assert.equal(a.platform_settings.auth.enable_auth, true);
  assert.deepEqual(Object.keys(a.platform_settings.data_collection), [
    "outcome",
    "appointment",
    "interest",
    "profile",
  ]);
  assert.equal(a.conversation_config.agent.language, "vi");
  assert.equal(
    a.conversation_config.agent.prompt.built_in_tools.end_call.params
      .system_tool_type,
    "end_call",
  );
  assert.equal(a.conversation_config.tts.model_id, "eleven_flash_v2_5");
  assert.equal(a.conversation_config.conversation.max_duration_seconds, 55);
  assert.deepEqual(editor(a), c);
});
test("chặn giọng trống và giữ thiết lập xác thực khi sửa", () => {
  assert.throws(() => buildAgent(defaults, 60));
  assert.equal(buildAgent(c, 60, false).platform_settings.auth, undefined);
});
import { sipText, callVariables } from "../app/agent.js";
test("SIP và WebRTC có đủ biến cho lời chào và kịch bản", () => {
  const message = sipText("{{customer_name}} {{ note }} {{sip_note}}");
  assert.equal(message, "{{sip_customer_name}} {{sip_note}} {{sip_note}}");
  assert.equal(sipText(message), message);
  const variables = callVariables("Minh", "Test");
  assert.equal(variables.sip_customer_name, "Minh");
  assert.equal(variables.sip_note, "Test");
});
