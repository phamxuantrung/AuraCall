import test from "node:test";
import assert from "node:assert/strict";
import { libraryQuery, sampleBody, voiceId } from "../app/voices.js";
test("chỉ tìm giọng Việt và chặn bộ lọc không hợp lệ", () => {
  const query = new URLSearchParams(
    libraryQuery({
      language: "en",
      gender: "female",
      age: "bad",
      page: -1,
      search: "An & Vy",
    }),
  );
  assert.equal(query.get("language"), "vi");
  assert.equal(query.get("gender"), "female");
  assert.equal(query.get("page"), "0");
  assert.equal(query.get("search"), "An & Vy");
  assert.ok(!query.has("age"));
  assert.throws(() => voiceId("../invalid"));
});
test("bản đọc cần xác nhận, văn bản mẫu và thông số hợp lệ", () => {
  const b = {
    confirm: true,
    text: "Chào anh Minh",
    speed: 0.95,
    stability: 0.4,
    similarity_boost: 0.8,
  };
  assert.equal(sampleBody(b).model_id, "eleven_flash_v2_5");
  for (const overrides of [
    { confirm: false },
    { text: "{{note}}" },
    { speed: 2 },
    { text: "x".repeat(401) },
  ])
    assert.throws(() => sampleBody({ ...b, ...overrides }));
});
