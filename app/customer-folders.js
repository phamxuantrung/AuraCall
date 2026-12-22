import { randomUUID } from "node:crypto";

const key = "settings/customer-folders.json";
export async function readFolders(db) {
  const { data, error } = await db.storage.from("training-files").download(key + "?v=" + Date.now());
  if (!error) return JSON.parse(await data.text());
  if (String(error.statusCode || error.status) === "404" || /not found|does not exist/i.test(error.message))
    return { folders: [], members: {} };
  throw Error("CRM: Không đọc được thư mục khách hàng.");
}

export function changeFolders(state, request) {
  const { action, id } = request;
  const folder = state.folders.find(f => f.id === id);
  if (!folder && action !== "create" && !(action === "move" && id === ""))
    throw Error("CRM: Thư mục không còn tồn tại. Hãy tải lại trang.");
  if (action === "create" || action === "rename") {
    const name = String(request.name ?? "").trim().replace(/\s+/g, " ");
    if (!name || name.length > 80) throw Error("CRM: Tên thư mục cần từ 1 đến 80 ký tự.");
    const names = ["Tất cả", "Chưa phân loại", ...state.folders.filter(f => f !== folder).map(f => f.name)];
    if (names.some(n => n.toLowerCase() === name.toLowerCase()))
      throw Error("CRM: Tên thư mục đã được sử dụng.");
    if (action === "rename") folder.name = name;
    else state.folders.push({ id: randomUUID(), name });
    return action === "rename" ? id : state.folders.at(-1).id;
  }
  if (action === "remove") {
    state.folders = state.folders.filter(f => f.id !== id);
    for (const [customer, parent] of Object.entries(state.members))
      if (parent === id) delete state.members[customer];
  } else if (action === "move") {
    if (!Array.isArray(request.ids) || !request.ids.every(k => typeof k === "string" && /^[a-f0-9-]{36}$/i.test(k)))
      throw Error("CRM: Danh sách khách không hợp lệ.");
    for (const customer of request.ids) {
      if (id) state.members[customer] = id;
      else delete state.members[customer];
    }
  } else throw Error("CRM: Thao tác thư mục không hợp lệ.");
  return id;
}

// Serialize read-modify-write operations in the single-user server.
let pending = Promise.resolve();
export function writeFolders(db, request) {
  const work = pending.then(async () => {
    const { data } = await db.storage.getBucket("training-files");
    if (data?.public !== false) throw Error("CRM: Cần kho lưu trữ riêng tư.");
    const state = await readFolders(db);
    const id = changeFolders(state, request);
    const { error } = await db.storage.from("training-files").upload(key,
      Buffer.from(JSON.stringify(state)), { contentType: "application/json", upsert: true, cacheControl: "0" });
    if (error) throw Error("CRM: Không lưu được thư mục.");
    return id;
  });
  pending = work.catch(() => {});
  return work;
}
