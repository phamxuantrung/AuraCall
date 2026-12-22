import { validateBook } from "./playbooks.js";
import { randomUUID } from "node:crypto";

export async function books(db, b) {
  const bucket = "training-files", dir = "settings/playbooks";
  const { data } = await db.storage.getBucket(bucket);
  if (data?.public !== false) throw Error("CRM: cần kho training-files riêng tư.");
  const storage = db.storage.from(bucket);
  async function check(p) {
    const result = await p;
    if (result.error) throw Error("CRM: không thể truy cập bộ kịch bản trên Supabase.");
    return result.data;
  }
  const valid = id => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
  const key = id => dir + "/" + id + ".json";
  const read = async id => JSON.parse(await (await check(storage.download(key(id) + "?v=" + Date.now()))).text());
  if (b.action === "list") {
    const items = [];
    for (let offset = 0; ; offset += 20) {
      const files = await check(storage.list(dir, { limit: 20, offset }));
      const ids = files.map(f => f.name.replace(/\.json$/, "")).filter(valid);
      items.push(...await Promise.all(ids.map(read)));
      if (files.length < 20) return items.sort((a,b) => b.updated - a.updated);
    }
  }
  const id = b.id ?? randomUUID();
  if (!valid(id) || !["save","delete"].includes(b.action)) throw Error("CRM: yêu cầu không hợp lệ.");
  if (b.id && (await read(id)).updated !== b.updated)
    throw Error("CRM: bộ này đã thay đổi ở cửa sổ khác. Hãy tải lại.");
  if (b.action === "delete") {
    if (!b.id || !b.updated) throw Error("CRM: thiếu thông tin bộ cần xóa.");
    await check(storage.remove([key(id)]));
    return true;
  }
  const book = { ...validateBook(b), id, updated: Date.now() };
  await check(storage.upload(key(id), Buffer.from(JSON.stringify(book)), {
    upsert: !!b.id, contentType: "application/json", cacheControl: "0",
  }));
  return book;
}
