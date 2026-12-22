import test from "node:test";
import assert from "node:assert/strict";
import { readResponse } from "../app/response.js";

test("Nghe thử giữ lỗi API và xử lý phản hồi trống", async () => {
  for (const body of [null, "<html>error</html>"])
    await assert.rejects(readResponse(new Response(body, {status: 500}), "voice-sample"), /HTTP 500/);
  await assert.rejects(readResponse(Response.json({error:"ElevenLabs 422"}, {status:400}), "voice-sample"), /ElevenLabs 422/);
  await assert.rejects(readResponse(new Response(null), "voice-sample"), /âm thanh/);
});

test("Nghe thử nhận âm thanh mà không đọc JSON", async () => {
  const url = await readResponse(new Response("ID3", {headers: {"Content-Type":"audio/mpeg"}}), "voice-sample");
  assert.match(url, /^blob:/);
  URL.revokeObjectURL(url);
});
