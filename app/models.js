export const models = {
  eleven_v4_turbo: "Eleven v4 Turbo",
  eleven_v4: "Eleven v4",
  eleven_flash_v2_5: "Flash v2.5",
  eleven_turbo_v2_5: "Turbo v2.5",
};
export const legacy = "eleven_flash_v2_5";
export function supportsSpeed(id = legacy) {
  return id === "eleven_flash_v2_5" || id === "eleven_turbo_v2_5";
}
export function modelId(id = legacy) {
  if (typeof id !== "string" || !Object.hasOwn(models, id))
    throw Error("CRM: hãy chọn model giọng nói được hỗ trợ.");
  return id;
}
export function training(v) {
  const states = v.fine_tuning?.state || {};
  return Object.fromEntries(Object.keys(models).map(id => [id, states[id] ?? null]));
}
export function checkVoice(v, id) {
  if (training(v)[modelId(id)] === "failed")
    throw Error("CRM: giọng này đã lỗi huấn luyện trên " + models[modelId(id)] + ". Hãy chọn model khác.");
}
