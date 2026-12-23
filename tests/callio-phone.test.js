import test from "node:test";
import assert from "node:assert/strict";
import { dialTarget, extensionSettings, earlyAudioRoute } from "../app/callio-phone.js";
import { statuses } from "../app/core.js";

const row = { phone: "+84901234567", consent: true, lead_status: statuses[0] };
test("Gửi sớm khi có đường âm thanh UDP công cộng, chờ nếu mới có địa chỉ nội bộ", () => {
  for (const [type,protocol,expected] of [["host","udp",0],["relay","tcp",0],["srflx","udp",1],["relay","udp",1]]) {
    let calls=0;
    earlyAudioRoute({candidate:{type,protocol,component:"rtp"},ready:()=>calls++});
    assert.equal(calls,expected);
  }
});
test("Máy nhánh chỉ gọi đúng số đã xác nhận và đủ điều kiện", () => {
  for (const index of [0, 2, 3, 4])
    assert.equal(
      dialTarget({ ...row, lead_status: statuses[index] }, row.phone, true),
      "0901234567",
    );
  assert.equal(dialTarget({ ...row, consent: false }, row.phone, true), "0901234567");
  for (const change of [
    { lead_status: statuses[1] },
    { lead_status: statuses[5] },
  ])
    assert.throws(() => dialTarget({ ...row, ...change }, row.phone, true));
  assert.throws(() => dialTarget(row, row.phone, false));
  assert.throws(() => dialTarget(row, "+84901234568", true));
});
test("Chỉ đăng nhập đúng tên miền máy nhánh Callio", () => {
  const env = { PBX_EXTENSION: "101", PBX_HOST: "demo.phonenet.io" };
  assert.equal(extensionSettings(env).ext, "101");
  assert.throws(() =>
    extensionSettings({ ...env, PBX_HOST: "demo.phonenet.io.example.org" }),
  );
});
