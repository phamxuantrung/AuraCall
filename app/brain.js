export const gpt = "gpt-4.1-mini";
export const deep = "deepseek-v41-flash";
export const brains = { [gpt]: "GPT-4.1 Mini", [deep]: "DeepSeek V4.1 Flash" };
export function brain(id = deep) {
  if (!Object.hasOwn(brains, id)) throw Error("CRM: chọn GPT hoặc DeepSeek trước khi lưu.");
  return { llm: id, backup_llm_config: { preference: "override", order: [id === gpt ? deep : gpt] } };
}
