import { base, validate } from "./options";
const key = "settings/operations-v1.json";
export async function readPrefs(db, env) {
  const storage = db.storage.from("training-files");
  const { data, error } = await storage.download(key + "?v=" + Date.now());
  if (error) {
    if (
      !["404", "400"].includes(String(error.statusCode || error.status)) ||
      !(
        /not found|does not exist/i.test(error.message) ||
        error.statusCode === "404"
      )
    )
      throw Error("CRM: không đọc được cấu hình riêng tư");
    return {
      ...base,
      agent: env.AGENT_ID || "",
      phone: env.PHONE_ID || "",
      enabled: env.ENABLE_CALLS === "true",
      path: env.CALLIO_ID_PATH || "id",
    };
  }
  const values = JSON.parse(await data.text());
  return { ...validate(values) };
}
export async function storePrefs(db, input) {
  const prefs = { ...validate(input) };
  const { data } = await db.storage.getBucket("training-files");
  if (!data || data.public !== false)
    throw Error("CRM: cần bucket training-files riêng tư");
  const { error } = await db.storage
    .from("training-files")
    .upload(key, Buffer.from(JSON.stringify(prefs)), {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    });
  if (error) throw Error("CRM: lưu cấu hình thất bại");
  return prefs;
}
