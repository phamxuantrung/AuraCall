export async function readResponse(r, op) {
  if (!r.ok) {
    const body = await r.json().catch(() => null);
    throw Error(body?.error || `Máy chủ trả lỗi HTTP ${r.status} nhưng không có thông tin chi tiết.`);
  }
  if (op === "audio" || op === "voice-sample") {
    const file = await r.blob();
    if (!file.size || !file.type.startsWith("audio/"))
      throw Error("Không nhận được âm thanh hợp lệ từ ElevenLabs.");
    return URL.createObjectURL(file);
  }
  return r.json().catch(() => {
    throw Error("Máy chủ trả về dữ liệu trống hoặc sai định dạng.");
  });
}
