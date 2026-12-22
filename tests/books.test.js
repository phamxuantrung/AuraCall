import test from "node:test";
import assert from "node:assert/strict";
import { generate, splitScript, joinScript, validateBook } from "../app/playbooks.js";
import { script } from "../app/daiichi.js";
import { gpt } from "../app/brain.js";
test("Tách và ghép lại đúng 50 tình huống, không sửa chỉ dẫn", () => {
  const {rules,rows} = splitScript(script);
  assert.equal(rows.length,50);
  assert.equal(joinScript(rules,rows),script);
  assert.equal(splitScript(joinScript(rules,rows.slice(1))).rows.length,49);
  assert.deepEqual(splitScript("Tự viết → tự sửa"), {rules:"Tự viết → tự sửa",rows:[]});
});
test("Chủ đề mới không mang theo sản phẩm hay tài liệu cũ", () => {
  const b = generate("An","Hưu trí","Gia đình","Hẹn cuối tuần");
  assert.doesNotMatch(b.system_prompt,/cho bé|Dai-ichi|Zalo/);
  assert.deepEqual(b.documents,[]);
  assert.throws(()=>validateBook({...b,name:""}));
  assert.equal(validateBook({...b,name:"Hưu trí",llm:gpt}).name,"Hưu trí");
});
