import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { customerTemplate, customerKey, customerNote, customerFields, deletionIds } from "../app/customers.js";
test("Xóa yêu cầu xác nhận, đúng ID và giới hạn từng đợt", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  assert.throws(() => deletionIds({ ids: [id] }));
  for (const ids of [[], ["*"], [id, null], Array(81).fill(id)])
    assert.throws(() => deletionIds({ ids, confirm: true }));
  assert.deepEqual(deletionIds({ ids: [id, id], confirm: true }), [id]);
});

test("Mẫu khách hàng chỉ có ba cột, giữ số 0 đầu và không cấp quyền gọi", async () => {
  const book = new ExcelJS.Workbook();
  const sheet = customerTemplate(book);
  assert.equal(sheet.rowCount, 1);
  sheet.addRow(["An", "0901234567", "Hà Nội"]);
  const copy = new ExcelJS.Workbook();
  await copy.xlsx.load(await book.xlsx.writeBuffer());
  const [, keys, values] = copy.worksheets[0].getSheetValues();
  assert.deepEqual(keys.slice(1), ["Tên", "SĐT", "Địa chỉ"]);
  assert.equal(copy.worksheets[0].getColumn(2).numFmt, "@");
  const row = Object.fromEntries(keys.slice(1).map((k,i) => [customerKey(k),values[i+1]]));
  assert.deepEqual(row, { name: "An", phone: "0901234567", address: "Hà Nội" });
  assert.equal(row.consent, undefined);
});

test("Địa chỉ tách khỏi ghi chú và tương thích mẫu cũ", () => {
  const old = ["name","phone","age_group","family_status","note","consent"];
  assert.deepEqual(old.map(customerKey), old);
  const row = { address: "Hà Nội", note: "Ghi chú\nDòng 2" };
  assert.deepEqual(customerFields({note: customerNote(row)}), row);
  assert.equal(customerNote({note: row.note}), row.note);
});
