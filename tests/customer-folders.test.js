import test from "node:test";
import assert from "node:assert/strict";
import { changeFolders } from "../app/customer-folders.js";

test("Chuyển nhiều khách, đổi tên và xóa thư mục giữ nguyên nhóm khác", () => {
  const state = { folders: [], members: {} };
  const change = (action, id, name, ids) => changeFolders(state, { action, id, name, ids });
  const a = change("create", undefined, "Hà Nội");
  const b = change("create", undefined, "Huế");
  const ids = ["a".repeat(36), "b".repeat(36)];
  change("move", a, null, ids);
  change("rename", a, "Hà Nội mới");
  assert.equal(state.members[ids[0]], a);
  change("move", b, null, [ids[1]]);
  change("remove", a);
  assert.deepEqual(state.members, { [ids[1]]: b });
  assert.throws(() => change("move", a, null, ids));
  assert.throws(() => change("create", undefined, " huế "));
  change("move", "", null, ids);
  assert.deepEqual(state.members, {});
});
