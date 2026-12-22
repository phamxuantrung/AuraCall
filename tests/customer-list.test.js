import test from "node:test";
import assert from "node:assert/strict";
import { listCustomers } from "../app/customer-list.js";

const rows = [
  {
    name: "Trung",
    phone: "+84901234567",
    address: "Đà Nẵng",
    lead_status: "Chưa gọi",
    call_count: 0,
  },
  {
    name: "Ánh",
    phone: "+84345678901",
    lead_status: "Khách nóng - Hẹn tư vấn",
    call_count: 2,
  },
];
test("Tìm khách không dấu và theo số điện thoại nội địa", () => {
  for (const term of ["da nang", "0901 234 567", "+84 901"]) {
    assert.deepEqual(listCustomers(rows, "Tất cả", term), [rows[0]]);
  }
  assert.deepEqual(listCustomers(rows, "Khách nóng", "anh"), [rows[1]]);
  assert.deepEqual(listCustomers(rows, "Chưa gọi", "anh"), []);
});
test("Sắp xếp danh sách không thay đổi dữ liệu gốc", () => {
  for (const sort of ["calls", "old", "name"]) {
    assert.equal(listCustomers(rows, "Tất cả", "", sort)[0].name, "Ánh");
    assert.equal(rows[0].name, "Trung");
  }
});
