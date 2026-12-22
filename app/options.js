import { modelId } from "./models.js";
import { brain } from "./brain.js";
export const base = {
  agent: "",
  phone: "",
  enabled: false,
  duration: 60,
  pause: 3,
  refresh: 15,
  limit: 50,
  body: "",
  path: "id",
};
export function validate(x) {
  const out = {};
  for (const k of Object.keys(base)) {
    if (typeof x[k] !== typeof base[k]) throw Error("CRM: thiếu cấu hình " + k);
    out[k] = typeof x[k] === "string" ? x[k].trim() : x[k];
  }
  for (const [key, min, max] of [
    ["duration", 30, 300],
    ["pause", 0, 300],
    ["refresh", 10, 300],
    ["limit", 1, 500],
  ]) {
    if (!Number.isInteger(out[key]) || out[key] < min || out[key] > max)
      throw Error("CRM: giá trị không hợp lệ " + key);
  }
  if (
    !/^[a-zA-Z0-9_-]{0,150}$/.test(out.agent) ||
    !/^[a-zA-Z0-9_-]{0,150}$/.test(out.phone) ||
    !/^\w+(\.\w+)*$/.test(out.path)
  )
    throw Error("CRM: kiểm tra ID và đường dẫn Callio");
  if (out.body) {
    try {
      if (
        !out.body.includes("{{phone}}") ||
        out.body.length > 8000 ||
        !out.body.startsWith("{")
      )
        throw Error();
      JSON.parse(out.body);
    } catch {
      throw Error("CRM: mẫu JSON Callio cần chứa {{phone}}");
    }
  }
  if (x.model_id !== undefined) out.model_id = modelId(x.model_id);
  if (x.llm !== undefined) out.llm = brain(x.llm).llm;
  return out;
}
