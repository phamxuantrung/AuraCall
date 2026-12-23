export function customerTemplate(book) {
  const sheet = book.addWorksheet("Khách hàng", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = [
    { header: "Tên", width: 32 },
    { header: "SĐT", width: 22, style: { numFmt: "@" } },
    { header: "Địa chỉ", width: 65 },
  ];
  const header = sheet.getRow(1);
  header.height = 28;
  header.eachCell(cell => {
    cell.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF155145" } };
    cell.alignment = { vertical: "middle", indent: 1 };
  });
  sheet.getCell("B1").note = "Nhập số di động dạng 09… hoặc +84…";
  sheet.autoFilter = "A1:C1";
  return sheet;
}

const aliases = new Map([
  ["da dong y goi ai", "consent"], ["dong y nhan cuoc goi", "consent"],
  ["da dong y nhan cuoc goi", "consent"], ["trang thai", "lead_status"],
  ["ten", "name"], ["ho ten", "name"], ["ho va ten", "name"],
  ["sdt", "phone"], ["so dien thoai", "phone"], ["dia chi", "address"],
]);
export function importPermission(row, approvedList) {
  if (/không có nhu cầu|từ chối|sai số|không liên hệ|không gọi/i.test(row.lead_status || "")) return false;
  if (!Object.hasOwn(row, "consent")) return approvedList === true;
  return ["true","1","có","đồng ý"].includes(String(row.consent).trim().toLowerCase());
}
export function prepareImport(rows, approved, hasConsent = false) {
  const listConsent = !hasConsent && !rows.some(row => Object.hasOwn(row, "consent"));
  return rows.map(row => ({ ...row, consent: approved === true && importPermission(row, listConsent) }));
}
export function customerKey(key) {
  const raw = String(key ?? "").trim().toLowerCase();
  return aliases.get(raw.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replace(/\s+/g, " ")) || raw;
}

// Existing Supabase tables store the address on the first line of note.
const prefix = "Địa chỉ: ";
export function customerNote({ address, note }) {
  const line = String(address ?? "").replace(/[\r\n]+/g, ", ").trim();
  return line ? prefix + line + (note ? "\n" + note : "") : note;
}
export function customerFields(row) {
  if (row.address || !row.note?.startsWith(prefix)) return row;
  const [line, ...rest] = row.note.split("\n");
  return { ...row, address: line.slice(prefix.length), note: rest.join("\n") };
}
export function deletionIds(body) {
  const ids = body?.ids;
  if (body?.confirm !== true || !Array.isArray(ids) || !ids.length || ids.length > 80 ||
      !ids.every(id => typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)))
    throw Error("CRM: kiểm tra danh sách khách cần xóa và xác nhận lại.");
  return [...new Set(ids)];
}
